import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { supportable } from '@tlt/data/sources';
import type { Manifest, Registry } from '@tlt/data/types';
import { buildHome, PAGE_BUDGET_GZIP, SITES_ROOT } from '../src/build';
import { checkRegistry, tanyaChapters, todayMonths } from '../src/model';
import { cardAttrs, isSafeCssValue, renderIndex, SUPPORT, type Assets } from '../src/render';
import { cspHash } from '../src/ui';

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
    expect(html).not.toMatch(/https?:\/\/(?!(?:[\w.-]*torahlearningtools\.com|chassidus\.com|zichronos\.app|video\.chasidut\.net|www\.youtube\.com\/@chassidus|play\.google\.com\/store\/apps\/details\?id=com\.torahlearningtools\.archive|schema\.org|www\.w3\.org|fontawesome\.com)\b)/);
  });

  it('carries its content without JavaScript', async () => {
    const { html } = await build('sites.json');
    const noScript = html.replace(/<script\b[^>]*>[^]*?<\/script>/g, '');
    for (const s of ['<h1', 'name="q"', 'class="way way-archive', 'class="way way-explore', 'id="today"', 'id="h-teachers"', 'id="about"']) {
      expect(noScript).toContain(s);
    }
    expect(noScript).toMatch(/data-k="date" href="https:\/\/archive\.shiurim\.torahlearningtools\.com\/calendar"/);
  });

  it('offers the phone app in the hero, where our own apps can hide it', async () => {
    const { html, out } = await build('sites.json');
    const card = /<aside class="app app-promo"[^]*?<\/aside>/.exec(html)![0];
    expect(card).toContain('href="https://play.google.com/store/apps/details?id=com.torahlearningtools.archive"');
    expect(card).toContain('href="https://app.shiurim.torahlearningtools.com/"');
    expect(readFileSync(join(out, /src="\/([^"]+)"/.exec(card)![1]!)).length).toBeGreaterThan(0);
    expect(html.indexOf(card)).toBeGreaterThan(html.indexOf('<h1'));
    expect(html.indexOf(card)).toBeLessThan(html.indexOf('role="search"'));
  });

  it('has one way to ask the classes, under the search box, whose questions are filled in on explore', async () => {
    const { html } = await build('sites.json');
    const band = /<section class="ask [^]*?<\/section>/.exec(html)![0];
    expect(html.indexOf(band)).toBeGreaterThan(html.indexOf('role="search"'));
    expect(html.indexOf(band)).toBeLessThan(html.indexOf('id="today"'));
    expect(band).not.toContain('<input');
    expect(band).toContain('written by AI');
    const to = [...band.matchAll(/href="([^"]+)"/g)].map((x) => new URL(x[1]!));
    expect(to).toHaveLength(5);
    for (const u of to) expect(u.origin + u.pathname).toBe('https://explore.shiurim.torahlearningtools.com/ask');
    expect(to.filter((u) => u.searchParams.get('q'))).toHaveLength(4);
  });

  it('offers the connector for one’s own AI after the app, with a page that says how, and hides it inside our own apps', async () => {
    const { html, out } = await build('sites.json');
    const band = /<section class="aids own-ai app-promo[^]*?<\/section>/.exec(html)![0];
    expect(html.indexOf(band)).toBeGreaterThan(html.indexOf('class="app app-promo"'));
    const page = readFileSync(join(out, 'ai.html'), 'utf8');
    for (const [, id] of band.matchAll(/href="\/ai#([a-z]+)"/g)) expect(page).toContain(`id="${id}"`);
    const search = readFileSync(join(SITES_ROOT, 'apps/search/wrangler.jsonc'), 'utf8');
    const [, host] = /<code class="ai-url" dir="ltr">https:\/\/([^/]+)\/mcp<\/code>/.exec(page)!;
    expect(search).toContain(`"pattern": "${host}"`);
    expect(search).toContain('"MCP_GUIDE": "https://shiurim.torahlearningtools.com/ai"');
    expect(readFileSync(join(out, 'sitemap.xml'), 'utf8')).toContain('/ai</loc>');
  });

  it('has a support page that promises no tax deduction, and hides giving and every link to it inside our own apps', async () => {
    const { html, out, model } = await build('sites.json');
    const page = readFileSync(join(out, 'support.html'), 'utf8');
    const ways = /<section class="app-promo" aria-labelledby="ways">[^]*?<\/section>/.exec(page)![0];
    const outside = page.replace(ways, '');
    for (const v of [SUPPORT.paypal, SUPPORT.cashapp, SUPPORT.zelle]) {
      expect(ways).toContain(v);
      expect(outside).not.toContain(v);
    }
    expect(page).toContain('Not tax-deductible');
    // What goes to the owner is never called a donation; the sources' own pages, in a section apart, take them.
    const theirs = /<section class="give-theirs app-promo"[^]*?<\/section>/.exec(page)![0];
    expect(page.replace(theirs, '')).not.toMatch(/donat/i);
    for (const v of [SUPPORT.paypal, SUPPORT.cashapp, SUPPORT.zelle]) expect(theirs).not.toContain(v);
    for (const s of supportable(model.manifest.counts.by_src)) {
      expect(theirs).toContain(`href="${s.support.url}"`);
      if (s.support.official) expect(theirs).toContain(`href="${s.support.official.url}"`);
    }
    for (const p of [html, readFileSync(join(out, 'about.html'), 'utf8'), page]) {
      const inApp = p.replace(/<(a|div)\b[^>]*class="app-promo"[^]*?<\/\1>/g, '');
      expect(p).toContain('href="/support"');
      expect(inApp).not.toContain('href="/support"');
    }
    expect(readFileSync(join(out, 'sitemap.xml'), 'utf8')).toContain('/support</loc>');
    expect(model.config.support_url).toBe(`https://${model.config.sites.home.host}/support`); // where explore links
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
    const csp = /Content-Security-Policy: (.+)/.exec(headers)![1]!;
    const inline = (page: string) => [...page.matchAll(/<script>([^]*?)<\/script>/g)].map((m) => cspHash(m[1]!));
    // Every inline script of every page is allowed by hash, and nothing else is.
    const hashes = new Set(['index.html', 'about.html', 'ai.html', 'download.html', 'support.html', '404.html'].flatMap((p) => inline(readFileSync(join(out, p), 'utf8'))));
    expect(inline(html).length).toBe(5); // language, colour scheme, inside our apps, page views, today
    for (const h of hashes) expect(csp).toContain(h);
    expect((csp.match(/'sha256-/g) ?? []).length).toBe(hashes.size);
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

describe('today’s Tanya: the portion and the whole chapters it is part of', () => {
  // Synthetic: the fixture's luach has no `portion` (pipeline d1-10).
  const subj = (i: number, sid: string, en: string, he: string, path: string, parent: number | null, facet: string, total?: number) =>
    ({ i, sid, label_en: en, label_he: he, path, parent, facet, canonical: 5, total: total === undefined ? undefined : { recordings: total, hours: 1, speakers: 1 } }) as never;
  const subjects = [
    subj(0, 'work:tanya/likkutei_amarim', 'Likkutei Amarim', 'לקוטי אמרים', '/seforim/w/la', null, 'work'),
    subj(1, 'sec:tanya/likkutei_amarim:4', 'Chapter 4', 'פרק ד', '/seforim/s/la/4', 0, 'section', 97),
    subj(2, 'sec:tanya/likkutei_amarim:5', 'Chapter 5', 'פרק ה', '/seforim/s/la/5', 0, 'section'),
  ];
  const bySid = new Map(subjects.map((s: { sid: string }) => [s.sid, s as never]));
  const byIndex = new Map(subjects.map((s: { i: number }) => [s.i, s as never]));
  const reading = {
    label: { en: 'Tanya: Likkutei Amarim 4', he: 'תניא: לקוטי אמרים ד' },
    brief: { en: 'Likkutei Amarim 4', he: 'לקוטי אמרים ד' },
    sids: ['sec:tanya/likkutei_amarim:4', 'sec:tanya/likkutei_amarim:5'],
    portion: {
      cycle: 'leap' as const,
      cycle_year: 5787,
      tyid: 2013,
      cal: ['cal:04-01'],
      chapters: [
        { sid: 'sec:tanya/likkutei_amarim:4', unit: 'LA 4', part: 'end' as const },
        { sid: 'sec:tanya/likkutei_amarim:5', unit: 'LA 5', part: 'start' as const },
        { sid: null, unit: 'LA, Approbation', part: 'whole' as const },
      ],
      r: [12710, 14711],
    },
  };

  it('lists every chapter with a page, its part and the count its page heads with', () => {
    expect(tanyaChapters(reading, bySid, byIndex)).toEqual([
      ['Chapter 4', 'פרק ד', '/seforim/s/la/4', 'end', 97],
      ['Chapter 5', 'פרק ה', '/seforim/s/la/5', 'start', 5],
    ]);
    expect(tanyaChapters({ ...reading, portion: undefined } as never, bySid, byIndex)).toEqual([]);
  });

  it('links the portion cell to the portion’s entry on its first chapter and leaves `tc` out without a portion', () => {
    const day = { d: '2026-12-11', hd: { en: '1 Teves 5787', he: 'א טבת' }, cal: 'cal:04-01', parsha: [], events: [], learning: { tanya: reading, rambam1: null, rambam3: null } };
    const links = { calendar: '/calendar', parsha: '/parsha', tanya: '/seforim/w/tanya', rambam: null };
    const [m] = todayMonths({ days: [day] } as never, bySid, links);
    const d = m!.days[10]!;
    expect(d.t).toEqual(['Likkutei Amarim 4', 'לקוטי אמרים ד', '/seforim/s/la/4#ty-2013']);
    expect(d.tc?.map((c) => c[3])).toEqual(['end', 'start']);
    const [m2] = todayMonths({ days: [{ ...day, learning: { ...day.learning, tanya: { ...reading, portion: undefined } } }] } as never, bySid, links);
    expect(m2!.days[10]!.tc).toBeUndefined();
    expect(m2!.days[10]!.t![2]).toBe('/seforim/s/la/4');
  });

  it('renders the Tanya cell with a hidden second line for the whole chapters', async () => {
    const { html } = await build('sites.json');
    expect(html).toMatch(/<div class="cell cell-two"><a class="cell-a" data-k="tanya" href="[^"]+\/yomi\/today" data-mini="">[^]*?<\/a><span class="tc" hidden>/);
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

describe('the study aids strip', () => {
  const assets: Assets = { css: '', headScripts: [], todayScript: '', downloadScript: '', langSwitch: '', appIcon: '/app-icon.webp', ogImage: '/og.png' };
  it('stands between today and the two sites, with a link to each part there is', async () => {
    const { model } = await build('sites.json');
    const html = renderIndex({ ...model, study: { notes: 1234, parts: ['guides', 'text'] } }, assets);
    expect([...html.matchAll(/href="https:\/\/collections[^"]*(\/study-aids\/[^"]*)"/g)].map((m) => m[1])).toEqual(['/study-aids/', '/study-aids/#guides', '/study-aids/#text']);
    const at = ['id="today"', 'id="h-aids"', 'id="h-ways"'].map((x) => html.indexOf(x));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html).toContain('AI notes are ready for 1,234 recordings');
  });
  it('is not there when there are none, and nothing is said of notes', async () => {
    const { model } = await build('sites.json');
    const html = renderIndex({ ...model, study: { notes: 0, parts: [] } }, assets);
    expect(html).not.toMatch(/study-aids|AI notes|no transcripts/);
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
