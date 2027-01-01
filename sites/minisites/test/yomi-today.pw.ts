/**
 * yomi's "Today" hero on each cycle page (docs/minisites/yomi.md "Today on each cycle page"),
 * in a browser with a fixed clock: 11 Dec 2026, noon, America/New_York → 1 Teves 5787
 * (`/yomi/d/04-01/`). Run after `npm run build:mini -- --site yomi`:
 *
 *   npm run check:yomi-today
 *
 * Checks, on /tanya/, /hayom-yom/, /sicha/ and /rambam/: html[data-cal] is 04-01 (site.json
 * `local_date`); the hero holds the cycle's cards (#card-<key>), each in its own data-ms-queue
 * with its own Play all; the day's date line; Yesterday · The whole day · Tomorrow at
 * #card-<key>; the outline entry holding today is aria-current with a badge. Also: Play all
 * plays the hero's card, /tanya/04/ marks today's grid cell, /yomi/ still imports the whole day,
 * and without script the hero is a link to /yomi/today#card-tanya. Also: the hero adds no
 * duplicate id, a card's language group is open, its labels follow the language toggle, and on
 * the Hayom Yom teacher switch works and is remembered, with one class in Play all; on
 * 30 Shevat 5788 (no Adar I) Tomorrow is 1 Adar from today.json, not the day page's next link.
 * Chromium: TLT_CHROMIUM, else Playwright's own, else the newest chromium-* under
 * PLAYWRIGHT_BROWSERS_PATH (as test/collection.ts). Exits 1 on any failure.
 */
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '../../dist/mini');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = createServer((q, r) => {
  const p = decodeURIComponent((q.url ?? '/').split('?')[0]!);
  const c = (p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html']).map((x) => join(root, x)).find((x) => existsSync(x) && statSync(x).isFile());
  if (!c) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[extname(c)] ?? 'application/octet-stream' });
  createReadStream(c).pipe(r);
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', () => ok()));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
let exe: string | undefined = process.env['TLT_CHROMIUM'];
if (!exe && !existsSync(chromium.executablePath())) {
  const dir = process.env['PLAYWRIGHT_BROWSERS_PATH'];
  const sub = dir && existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort().pop() : undefined;
  if (dir && sub && existsSync(join(dir, sub, 'chrome-linux64/chrome'))) exe = join(dir, sub, 'chrome-linux64/chrome');
}
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const ctx = await browser.newContext({ timezoneId: 'America/New_York', viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
await page.clock.setFixedTime(new Date('2026-12-11T12:00:00-05:00'));
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(String(e)));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fail++; };

for (const [path, keys] of [['tanya', ['tanya']], ['hayom-yom', ['hayomyom']], ['sicha', ['sicha']], ['rambam', ['rambam3', 'rambam1']]] as const) {
  await page.goto(`${base}/yomi/${path}/`);
  await page.waitForSelector('.ms-today-hero .ms-today-card, .ms-today-hero .ms-missing', { timeout: 10000 });
  const r = await page.evaluate((keys) => {
    const hero = document.querySelector('.ms-today-hero')!;
    const html = document.documentElement;
    return {
      cal: html.getAttribute('data-cal'), month: html.getAttribute('data-month'),
      cards: keys.map((k) => !!hero.querySelector(`.ms-today-card[data-ms-queue] #card-${k}`)),
      playAll: hero.querySelectorAll('.ms-today-card[data-ms-queue] > .ms-card > .ms-listbar [data-ms-playall]').length,
      date: hero.querySelector('.ms-today-date')?.textContent?.trim().slice(0, 80) ?? null,
      links: Array.from(hero.querySelectorAll('.ms-today-links a')).map((a) => a.getAttribute('href')),
      current: Array.from(document.querySelectorAll('.ms-outline-list a[aria-current]')).map((a) => `${a.getAttribute('href')} ${a.getAttribute('aria-current')} badge=${!!a.querySelector('.ms-today-badge')}`),
      h1: document.querySelectorAll('h1').length,
      h1First: document.querySelector('main h1, main h2') instanceof HTMLHeadingElement && document.querySelector('main h1, main h2')!.tagName === 'H1',
      dupIds: (() => { const seen = new Set<string>(); const d: string[] = []; for (const e of Array.from(document.querySelectorAll('[id]'))) { if (seen.has(e.id)) d.push(e.id); seen.add(e.id); } return d; })(),
      openGroups: keys.map((k) => { const c = hero.querySelector(`#card-${k}`)!; const gs = Array.from(c.querySelectorAll('.ms-sub[data-l-group]')); return gs.length === 0 || gs.some((g) => { const d = g.querySelector(':scope > details'); return !d || (d as HTMLDetailsElement).open; }); }),
    };
  }, [...keys]);
  console.log(path, JSON.stringify(r));
  ok(r.cal === '04-01' && r.month === '04', `${path}: html data-cal 04-01`);
  ok(r.cards.every(Boolean), `${path}: cards ${keys.join(',')} imported in their own queue`);
  ok(r.playAll === keys.length, `${path}: one Play all per card`);
  ok(!!r.date, `${path}: date line`);
  ok(r.links.length === 3 && r.links[1] === `/yomi/d/04-01/#card-${keys[0]}` && r.links.every((h) => h!.endsWith(`#card-${keys[0]}`)), `${path}: yesterday/whole day/tomorrow ${r.links.join(' ')}`);
  ok(r.current.length >= 1, `${path}: outline entry marked`);
  ok(r.h1 === 1 && r.h1First, `${path}: one h1, before the hero's h2`);
  ok(r.dupIds.length === 0, `${path}: no duplicate ids ${r.dupIds.slice(0, 5).join(' ')}`);
  ok(r.openGroups.every(Boolean), `${path}: each card shows a language group open`);
}
// The labels the client builds follow the language toggle.
await page.goto(`${base}/yomi/tanya/`);
await page.waitForSelector('.ms-today-hero .ms-today-card');
const labels = () => page.evaluate(() => ({
  whole: (document.querySelector('.ms-today-hero .ms-whole') as HTMLElement).innerText.trim(),
  play: (document.querySelector('.ms-today-hero [data-ms-playall]') as HTMLElement).innerText.trim(),
  badge: (document.querySelector('.ms-today-badge') as HTMLElement | null)?.innerText.trim() ?? '',
  nav: document.querySelector('.ms-today-links')?.getAttribute('aria-label') ?? '',
}));
const before = await labels();
await page.click('[data-ms-lang]');
const after = await labels();
await page.click('[data-ms-lang]');
const back = await labels();
console.log('labels', JSON.stringify({ before, after, back }));
ok(before.whole !== after.whole && before.play !== after.play && before.badge !== after.badge && before.nav !== after.nav, 'tanya: hero labels switch language with the toggle');
ok(JSON.stringify(back) === JSON.stringify(before), 'tanya: and back');
// 30 Shevat 5788 (a regular year): Tomorrow is 1 Adar (06-01) from today.json, not Adar I (13-01).
const p2 = await (await browser.newContext({ timezoneId: 'America/New_York' })).newPage();
await p2.clock.setFixedTime(new Date('2028-02-27T12:00:00-05:00'));
await p2.goto(`${base}/yomi/tanya/`);
await p2.waitForSelector('.ms-today-hero .ms-today-card');
const pn = await p2.evaluate(() => Array.from(document.querySelectorAll('.ms-today-hero .ms-today-links a')).map((a) => a.getAttribute('href')));
console.log('30 Shevat 5788', pn.join(' '));
ok(pn[1] === '/yomi/d/05-30/#card-tanya' && pn[2] === '/yomi/d/06-01/#card-tanya', '30 Shevat 5788: Tomorrow is 1 Adar');
// Play all inside the Tanya hero queues only Tanya rows.
await page.goto(`${base}/yomi/tanya/`);
await page.waitForSelector('.ms-today-hero .ms-today-card');
await page.click('.ms-today-hero [data-ms-playall]');
await page.waitForTimeout(500);
const q = await page.evaluate(() => {
  const cur = document.querySelector('.ms-row.is-current');
  return { inHero: !!cur?.closest('.ms-today-hero #card-tanya') };
});
ok(q.inHero, "tanya: Play all starts on a row of the hero's Tanya card");
// Hayom Yom: R' Seligson (98) in front until the visitor chooses; the choice stays after a reload, also on the cycle page's
// hero; Play all queues one Hayom Yom, of the teacher in front.
await page.goto(`${base}/yomi/d/04-01/`);
const front = () => page.evaluate(() => (document.querySelector('#card-hayomyom [data-pick-on] [data-pick-sp]') as HTMLElement).dataset['pickSp']);
/** Presses Play all and reads the player's queue: the teachers of its Hayom Yom classes, and how many other classes follow. */
const inQueue = async () => {
  await page.click('[data-ms-today-content] > .ms-listbar [data-ms-playall]');
  return page.evaluate(() => {
    const ids = (document.querySelector('ms-player') as unknown as { queue: { id: string }[] }).queue.map((r) => r.id);
    const mine = Array.from(document.querySelectorAll<HTMLElement>('#card-hayomyom .ms-row')).filter((r) => ids.includes(r.dataset['id'] as string));
    return `${mine.map((r) => r.dataset['sp']).join()} of ${ids.length > 5}`;
  });
};
ok((await front()) === '98' && (await inQueue()) === '98 of true', 'hayom yom: R\' Seligson in front, alone in Play all');
await page.click('#card-hayomyom .hy-others > summary');
await page.click('#card-hayomyom [data-pick-sp="9"] [data-ms-myteacher]');
ok((await front()) === '9' && (await inQueue()) === '9 of true', 'hayom yom: choosing R\' Altein puts him in front, alone in Play all');
await page.reload();
ok((await front()) === '9', 'hayom yom: the choice is remembered');
// 30 Cheshvan has neither R' Seligson nor R' Markowitz: R' Katzman (the next teacher) plays, and the card says why when a chosen teacher is missing.
await page.evaluate(() => localStorage.setItem(Object.keys(localStorage).find((k) => k.endsWith(':teacher')) as string, '10004'));
await page.goto(`${base}/yomi/d/02-30/`);
ok((await front()) === '10002' && await page.isVisible('#card-hayomyom [data-pick-none]'), `hayom yom: 30 Cheshvan falls back to a teacher who has it (${await front()})`);
await page.goto(`${base}/yomi/hayom-yom/`);
await page.waitForSelector('.ms-today-hero [data-pick-on] .ms-row');
await page.evaluate(() => localStorage.clear());
// A row with every link it can have, in the narrow cards of a wide screen: the links go under the title, not over it or squeezing it.
await page.goto(`${base}/yomi/d/04-22/`);
await page.evaluate(() => {
  for (const d of Array.from(document.querySelectorAll('details'))) d.open = true;
  for (const r of Array.from(document.querySelectorAll('.ms-card .ms-row'))) { r.setAttribute('data-n', '9'); r.setAttribute('data-f', '/x/'); }
});
// Crossing the phone width makes the page add the links of the rows marked above.
await page.setViewportSize({ width: 600, height: 900 });
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForFunction(() => document.querySelector('.ms-card .ms-row-links > .ms-row-in'));
for (const ui of ['en', 'he']) {
  const rows = await page.evaluate((ui) => {
    document.documentElement.setAttribute('data-ui', ui);
    document.documentElement.dir = ui === 'he' ? 'rtl' : 'ltr';
    return Array.from(document.querySelectorAll('.ms-card .ms-row')).filter((r) => r.getClientRects().length).map((r) => {
      const t = r.querySelector('.ms-row-main')!.getBoundingClientRect();
      const l = r.querySelector('.ms-row-links')!.getBoundingClientRect();
      return { w: t.width, clear: l.top >= t.bottom - 1 || l.left >= t.right - 1 || l.right <= t.left + 1 };
    });
  }, ui);
  ok(rows.length > 0 && rows.every((r) => r.clear && r.w >= 110), `${ui}: titles keep their width beside AI notes and Follow in the text (${rows.length} rows, narrowest ${Math.round(Math.min(...rows.map((r) => r.w)))} px)`);
}
// Month page marks today's day.
await page.goto(`${base}/yomi/tanya/04/`);
const cell = await page.evaluate(() => document.querySelector('[data-grid] li[aria-current="date"]')?.getAttribute('data-d') ?? null);
ok(cell === '04-01', `tanya/04: grid cell ${cell}`);
// The today page is unchanged.
await page.goto(`${base}/yomi/`);
await page.waitForSelector('.ms-today [data-ms-today-content]', { timeout: 10000 });
ok(await page.evaluate(() => !!document.querySelector('.ms-today #card-tanya')), '/yomi/: today page imports the whole day');
// No script: the fallback link.
const ns = await browser.newContext({ javaScriptEnabled: false });
const np = await ns.newPage();
await np.goto(`${base}/yomi/tanya/`);
ok((await np.getAttribute('.ms-today-hero .ms-today-open a', 'href')) === '/yomi/today#card-tanya', 'no-JS fallback link');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await browser.close();
server.close();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
