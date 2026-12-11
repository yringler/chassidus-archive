import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import type { Manifest, Registry } from '@tlt/data/types';
import { buildHome, PAGE_BUDGET_GZIP, SITES_ROOT } from '../src/build';
import { checkRegistry, todayMonths } from '../src/model';
import { cardAttrs, isSafeCssValue } from '../src/render';

const FIX = join(SITES_ROOT, 'packages/data/fixtures');
const DATA = join(FIX, 'v1');
const tmp = mkdtempSync(join(tmpdir(), 'tlt-home-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

async function build(registry: string) {
  const out = join(tmp, registry.replace(/\W/g, '_'));
  const r = await buildHome({ data: DATA, registry: join(FIX, 'mini', registry), out, config: join(SITES_ROOT, 'config/site.json'), wrangler: null });
  return { ...r, html: readFileSync(join(out, 'index.html'), 'utf8'), out };
}

/** Featured cards: `.mini` links outside a `data-rotate` slot. */
function featuredCount(html: string): number {
  return (html.match(/<li><a class="mini /g) ?? []).length;
}

describe('landing page on the fixture', () => {
  it.each([
    ['sites.json', 4],
    ['sites.two-featured.json', 2],
    ['sites.none-featured.json', 0],
  ])('%s shows %i featured cards plus the calendar card', async (reg, n) => {
    const { html, model } = await build(reg);
    expect(featuredCount(html)).toBe(n);
    expect(model.featured.map((e) => e.featured)).toEqual([...model.featured.map((e) => e.featured)].sort((a, b) => a! - b!));
    // the calendar slot: both prerendered, `otherwise` visible without JavaScript
    expect(html).toMatch(/<li data-rotate="otherwise"><a class="mini/);
    expect(html).toMatch(/<li data-rotate="before_yom_tov" hidden><a class="mini/);
    expect(html).toContain(`All collections (${model.miniCount})`);
  });

  it('shows the manifest counts', async () => {
    const { html } = await build('sites.json');
    const c = (JSON.parse(readFileSync(join(DATA, 'manifest.json'), 'utf8')) as Manifest).counts;
    const stats = [...html.matchAll(/<dd>([\d,]+)<\/dd>/g)].map((m) => Number(m[1]!.replace(/,/g, '')));
    expect(stats).toEqual([c.headline?.recordings ?? c.recordings, Math.round(c.headline?.hours ?? c.hours), c.speakers, Object.values(c.by_src).filter((x) => x > 0).length]);
  });

  it('stays under 60 KB gzip with its CSS and scripts inlined, and needs no other request to render', async () => {
    const { html, indexGzip } = await build('sites.json');
    expect(indexGzip).toBe(gzipSync(html, { level: 9 }).length);
    expect(indexGzip).toBeLessThan(PAGE_BUDGET_GZIP);
    expect(html).not.toMatch(/<link rel="stylesheet"|<script src=/);
    // fontawesome.com appears only in the licence comment inside Web Awesome's inline data: SVGs
    expect(html).not.toMatch(/https?:\/\/(?!(?:[\w.-]*torahlearningtools\.com|chassidus\.com|otzerhachassidus\.com|schema\.org|www\.w3\.org|fontawesome\.com)\b)/);
  });

  it('carries its content without JavaScript', async () => {
    const { html } = await build('sites.json');
    const noScript = html.replace(/<script\b[^>]*>[^]*?<\/script>/g, '');
    for (const s of ['<h1', 'name="q"', 'class="way way-archive', 'class="way way-explore', 'id="today"', 'id="h-teachers"', 'id="about"']) {
      expect(noScript).toContain(s);
    }
    expect(noScript).toMatch(/data-k="date" href="https:\/\/archive\.shiurim\.torahlearningtools\.com\/calendar"/);
  });

  it('links the Today strip to the mini-sites that fit, and the archive otherwise', async () => {
    const { html } = await build('sites.json');
    const mini = 'https://collections.shiurim.torahlearningtools.com';
    // The fixture registry has parsha, yomi and moadim but no rambam.
    expect(html).toContain(`data-k="parsha" href="${mini}/parsha/today" data-mini`);
    expect(html).toContain(`data-k="tanya" href="${mini}/yomi/today" data-mini`);
    expect(html).toContain(`class="nd" data-k="occasion" href="${mini}/moadim/today" data-mini`);
    expect(html).toMatch(/data-k="rambam" href="https:\/\/archive\.shiurim\.torahlearningtools\.com\/[^"]+">/);
  });

  it('writes CSP hashes for every inline script, and the month files', async () => {
    const { html, out, model } = await build('sites.json');
    const headers = readFileSync(join(out, '_headers'), 'utf8');
    const n = (html.match(/<script>/g) ?? []).length;
    expect((headers.match(/'sha256-/g) ?? []).length).toBe(n);
    const dec = JSON.parse(readFileSync(join(out, 'data/today/2026-12.json'), 'utf8'));
    expect(dec.days).toHaveLength(31);
    expect(dec.days[0].hd[0]).toBe('21 Kislev 5787');
    expect(model.months.length).toBeGreaterThan(1);
  });
});

describe('today months', () => {
  it('flags the days before a yom tov and joins a double parsha', () => {
    const luach = JSON.parse(readFileSync(join(DATA, 'calendar/luach.json'), 'utf8'));
    const subjects = JSON.parse(readFileSync(join(DATA, 'subjects.json'), 'utf8')) as { sid: string; path: string }[];
    const months = todayMonths(luach, new Map(subjects.map((s) => [s.sid, s as never])), { calendar: '/calendar', parsha: '/parsha', tanya: null, rambam: null });
    const day = (d: string) => months.find((m) => m.m === d.slice(0, 7))!.days[Number(d.slice(8)) - 1]!;
    expect(day('2026-12-04').y).toBe(1); // Chanuka (25 Kislev) is on 2026-12-05
    expect(day('2027-01-20').y).toBe(0);
    const doubles = months.flatMap((m) => m.days).filter((d) => d?.p && d.p[0].includes('–'));
    expect(doubles.length).toBeGreaterThan(0);
  });

  it('names every holiday of the day from hebcal (Chanukah on 30 Kislev) and the Rambam in Hebrew', () => {
    const luach = JSON.parse(readFileSync(join(DATA, 'calendar/luach.json'), 'utf8'));
    const subjects = JSON.parse(readFileSync(join(DATA, 'subjects.json'), 'utf8')) as { sid: string; path: string }[];
    const months = todayMonths(luach, new Map(subjects.map((s) => [s.sid, s as never])), { calendar: '/calendar', parsha: '/parsha', tanya: null, rambam: '/rambam' });
    const day = (d: string) => months.find((m) => m.m === d.slice(0, 7))!.days[Number(d.slice(8)) - 1]!;
    const named = day('2026-12-10').n!.map((x) => x[0]);
    expect(named).toContain('Rosh Chodesh Tevet');
    expect(named).toContain('Chanukah, day 6');
    expect(day('2026-12-10').n!.map((x) => x[1])).toContain('חנוכה, יום ו׳');
    expect(day('2026-12-20').n!.map((x) => x[0])).toEqual(["Asara B'Tevet"]);
    expect(day('2026-12-24').n).toBeUndefined();
    const r = day('2026-12-10').r!;
    expect(r[0]).toBe(r[1]);
    expect(r[0]).toMatch(/^הלכות /);
  });
});

describe('registry checks', () => {
  const reg = (): Registry => JSON.parse(readFileSync(join(FIX, 'mini/sites.json'), 'utf8'));
  it('fails a tagline over 90 characters and a missing name', () => {
    const a = reg();
    a.sites[0]!.tagline.en = 'x'.repeat(91);
    expect(() => checkRegistry(a)).toThrow(/tagline\.en is 91/);
    const b = reg();
    (b.sites[1]!.name as { he: string }).he = '';
    expect(() => checkRegistry(b)).toThrow(/name\.he is missing/);
  });
  it('drops unsafe card tokens', () => {
    expect(isSafeCssValue('#0e9f6e')).toBe(true);
    expect(isSafeCssValue('"Frank Ruhl Libre", serif')).toBe(true);
    expect(isSafeCssValue('url(https://x)')).toBe(false);
    expect(isSafeCssValue('red;}body{display:none')).toBe(false);
    const e = reg().sites[0]!;
    e.card.vars['--x'] = 'url(https://evil)';
    expect(cardAttrs(e).style).not.toContain('evil');
  });
});

describe('named days from the luach events', () => {
  it('prefers the data layer events and reads Chanukah days as days', async () => {
    const { namedDays, isYomTov } = await import('../src/holidays');
    const ev = (desc: string, he: string, day: number | null = null, extra = {}) => ({ desc, he, cat: 'holiday/minor', chag: false, erev: false, day, only: null, sid: null, ...extra });
    expect(namedDays('2026-12-10', [ev('Chag HaBanot', 'חג הבנות'), ev('Rosh Chodesh Tevet', 'ראש חודש טבת'), ev('Chanukah: 7 Candles', 'חנוכה: ז׳ נרות', 6)])).toEqual([
      ['Rosh Chodesh Tevet', 'ראש חודש טבת'],
      ['Chanukah, day 6', 'חנוכה, יום ו׳'],
    ]);
    expect(namedDays('2027-05-01', [ev('Yom HaAtzma’ut', 'יום העצמאות', null, { cat: 'holiday/modern', kinds: ['MODERN_HOLIDAY'] })])).toEqual([]);
    // The first candle, lit on the eve, has no day: hebcal's CHANUKAH_CANDLES flag says what it is.
    expect(namedDays('2026-12-04', [ev('Chanukah: 1 Candle', 'חנוכה: א׳ נר', null, { erev: true, kinds: ['EREV', 'CHANUKAH_CANDLES'] })])).toEqual([['Erev Chanukah', 'ערב חנוכה']]);
    expect(isYomTov('2026-12-05', 'cal:03-25', [ev('Chanukah: 2 Candles', 'חנוכה: ב׳ נרות', 1)])).toBe(true);
    // Rosh Hashana by its year-free name; days that only begin with a yom tov's name are not one.
    expect(isYomTov('2027-10-02', 'cal:01-01', [ev('Rosh Hashana 5788', 'ראש השנה 5788', null, { name: { en: 'Rosh Hashana', he: 'ראש השנה' } })])).toBe(true);
    expect(isYomTov('2027-01-07', 'cal:04-29', [ev("Yom Kippur Katan Sh'vat", 'יום כיפור קטן שבט', null, { kinds: ['MINOR_FAST', 'YOM_KIPPUR_KATAN'] })])).toBe(false);
    expect(isYomTov('2027-02-21', 'cal:13-14', [ev('Purim Katan', 'פורים קטן')])).toBe(false);
  });
});
