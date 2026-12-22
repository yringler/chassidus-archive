/**
 * The today box on a cycle's page (util.todayBoxHtml) and, when yomi is built, its markup in
 * dist/mini/yomi: the hero on each cycle's root page, the cards it imports on every day page, and
 * the cards' "In the list" links (data-ms-at) landing on anchors that exist.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { afterPageHead, SiteCtx } from '../context';
import { loadModel } from '../data';
import { FIXTURE_DATA } from '../paths';
import { todayBoxHtml } from '../../framework/modules/util';
import { heroId } from '../../framework/shared/today';

const model = loadModel(FIXTURE_DATA);
const ctx = new SiteCtx({ slug: 't', name: { he: 'ט', en: 'T' } } as never, model, [], {}, [], [], { contentDir: '.' });

describe('todayBoxHtml', () => {
  it('without cards: the whole-day shell with a link to /today', () => {
    const html = todayBoxHtml(ctx);
    expect(html).toContain('data-ms-today="/t/_/data/today.json"');
    expect(html).not.toContain('data-ms-today-card');
    expect(html).toContain('href="/t/today"');
    expect(html).not.toContain('ms-today-hero');
  });
  it('with cards and a title: a hero naming its cards, falling back to the first card on /today', () => {
    const html = todayBoxHtml(ctx, { cards: ['rambam3', 'rambam1'], title: 'Today', fallback: 'Today’s Rambam', color: '#8c1c2c' });
    expect(html).toMatch(/^<section class="ms-today-hero" aria-labelledby="today-h-rambam3" style="--cycle-color:#8c1c2c"><h2 id="today-h-rambam3">Today<\/h2>/);
    expect(html).toContain('data-ms-today-card="rambam3 rambam1"');
    expect(html).toContain('href="/t/today#card-rambam3">Today’s Rambam</a>');
  });
  it('drops card keys that are not plain keys and colours that are not #rrggbb', () => {
    const html = todayBoxHtml(ctx, { cards: ['a"b', 'tanya'], title: 'x', color: 'red' });
    expect(html).toContain('data-ms-today-card="tanya"');
    expect(html).not.toContain('style=');
  });
  it('without script the box shows only its link (the "Finding today" line is hidden)', () => {
    expect(todayBoxHtml(ctx, { cards: ['tanya'] })).toContain('<p class="ms-today-wait" hidden>');
  });
});

describe('heroId', () => {
  it("keeps the card's own ids, prefixes the rest", () => {
    expect(heroId('card-rambam3')).toBe('card-rambam3');
    expect(heroId('card-rambam3-yi')).toBe('card-rambam3-yi');
    expect(heroId('r16857')).toBe('today-r16857');
    expect(heroId('16857')).toBe('today-16857');
  });
});

describe('afterPageHead (site:shelf note)', () => {
  it('goes after the page head, not after an earlier header', () => {
    const html = '<header class="x"><p>a</p></header><nav>crumbs</nav><header class="ms-pagehead"><h1>T</h1></header><ul></ul>';
    expect(afterPageHead(html, '<p>n</p>')).toBe('<header class="x"><p>a</p></header><nav>crumbs</nav><header class="ms-pagehead"><h1>T</h1></header><p>n</p><ul></ul>');
  });
  it('goes first when there is no page head', () => {
    expect(afterPageHead('<ul></ul>', '<p>n</p>')).toBe('<p>n</p><ul></ul>');
  });
});

const YOMI = resolve(import.meta.dirname, '../../../dist/mini/yomi');
const read = (p: string) => readFileSync(join(YOMI, p), 'utf8');

describe.skipIf(!existsSync(join(YOMI, 'tanya/index.html')))('yomi build (dist/mini/yomi)', () => {
  const cycles: [string, string][] = [['tanya', 'tanya'], ['hayom-yom', 'hayomyom'], ['sicha', 'sicha'], ['rambam', 'rambam3 rambam1']];
  it('each cycle page opens with a Today hero for its cards, falling back to /yomi/today#card-<key>', () => {
    for (const [path, keys] of cycles) {
      const html = read(`${path}/index.html`);
      const main = html.slice(html.indexOf('<main'));
      expect(main.indexOf('ms-today-hero')).toBeGreaterThan(-1);
      expect(main.indexOf('ms-today-hero')).toBeLessThan(main.indexOf('ms-outline-list'));
      expect(html).toContain(`data-ms-today-card="${keys}"`);
      expect(html).toContain(`href="/yomi/today#card-${keys.split(' ')[0]}"`);
    }
  });
  it('outlines carry their level and keys (months MM, books by sid)', () => {
    expect(read('tanya/index.html')).toMatch(/data-level="month"[^>]*><li data-k="\d\d">/);
    expect(read('rambam/index.html')).toContain('<li data-k="work:rambam/mada">');
  });
  it('the site sets the local date before paint (html[data-cal])', () => {
    expect(read('tanya/index.html')).toContain("setAttribute('data-cal'");
  });
  it('Sefer HaMitzvos has no hero, a note and a link to today', () => {
    const html = read('sefer-hamitzvos/index.html');
    expect(html).not.toContain('ms-today-hero');
    expect(html).toContain('data-not-scheduled');
  });
  it('every day page has a Tanya card, and every "In the list" link lands on an anchor', () => {
    const days = readdirSync(join(YOMI, 'd')).filter((d) => /^\d\d-\d\d$/.test(d));
    expect(days.length).toBeGreaterThan(380);
    let links = 0;
    for (const d of days) {
      const html = read(`d/${d}/index.html`);
      expect(html, d).toContain('id="card-tanya"');
      for (const m of html.matchAll(/<a data-ms-at href="\/yomi(\/[^"#]*)#([^"]+)"/g)) {
        links++;
        const target = read(`${m[1]}index.html`);
        expect(target, `${d} → ${m[1]}#${m[2]}`).toContain(`id="${m[2]}"`);
      }
    }
    expect(links).toBeGreaterThan(days.length * 4);
  });
  it('every day with a Hayom Yom puts exactly one class in front (Play all takes no row of a data-ms-aside)', () => {
    let first = 0;
    const days = readdirSync(join(YOMI, 'd')).filter((d) => /^\d\d-\d\d$/.test(d));
    for (const d of days) {
      const html = read(`d/${d}/index.html`);
      const at = html.indexOf('id="card-hayomyom"');
      if (at < 0) continue;
      const card = html.slice(at, html.indexOf('</section>', at));
      const front = card.slice(0, (card.indexOf(' data-ms-aside') + 1 || card.length + 1) - 1);
      const rows = [...front.matchAll(/<li class="ms-row[ "][^>]*data-sp="(\d*)"/g)].map((m) => m[1]);
      expect(rows.length, d).toBe(1);
      if (rows[0] === '98') first++;
    }
    expect(first).toBe(384);
  });
  it("the hero's cards add no id the cycle page already has (ids renamed by heroId)", () => {
    const days = readdirSync(join(YOMI, 'd')).filter((d) => /^\d\d-\d\d$/.test(d));
    for (const [path, keys] of cycles) {
      const own = new Set(Array.from(read(`${path}/index.html`).matchAll(/ id="([^"]+)"/g), (m) => m[1]));
      for (const d of days) {
        const html = read(`d/${d}/index.html`);
        for (const k of keys.split(' ')) {
          const at = html.indexOf(`id="card-${k}"`);
          if (at < 0) continue;
          const card = html.slice(at, html.indexOf('</section>', at));
          for (const m of card.matchAll(/ id="([^"]+)"/g)) expect(own.has(heroId(m[1] as string)), `${path} ← ${d} #${m[1]}`).toBe(false);
        }
      }
    }
  });
  it('the hero comes after the page\'s h1 (one h1, first)', () => {
    for (const [path] of cycles) {
      const html = read(`${path}/index.html`);
      expect(html.indexOf('<h1')).toBeGreaterThan(-1);
      expect(html.indexOf('<h1')).toBeLessThan(html.indexOf('ms-today-hero'));
    }
  });
  it('/d/04-01/ (1 Teves) links its Tanya to the Teves list', () => {
    expect(read('d/04-01/index.html')).toContain('<a data-ms-at href="/yomi/tanya/04/#d-04-01">');
  });
});
