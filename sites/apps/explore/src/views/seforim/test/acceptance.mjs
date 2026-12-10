/**
 * X4 acceptance on the real data (build-plan.md, X2–X5): URL round-trip, keyboard-only use,
 * "Show as table" = chart numbers, every "Open page" link resolves to an archive page, and
 * Tanya's parts sum to the work's total. Runs against a running explorer (dev or wrangler):
 *
 *   BASE=http://127.0.0.1:8947 CHROMIUM=/path/to/chrome node src/views/seforim/test/acceptance.mjs
 *
 * Archive pages are checked against dist/archive when it exists, else against the archive's
 * page rule (A2: every rebbe/work/section/piece with recordings, and its ancestors; /r/<id>
 * for every row of the index).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const SITES = resolve(fileURLToPath(import.meta.url), '../../../../../../..');
const require = createRequire(join(SITES, 'package.json'));
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://127.0.0.1:8947';
const DATA = join(SITES, 'dist/data/v1');
const ARCHIVE = join(SITES, 'dist/archive');
const subjects = JSON.parse(readFileSync(join(DATA, 'subjects.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(DATA, 'recordings/index.json'), 'utf8'));

// The archive's pages (A2's rule) when dist/archive is not built.
const pages = new Set(['/seforim']);
for (const s of subjects) {
  if (s.recordings <= 0) continue;
  for (let k = s; k; k = k.parent == null ? null : subjects[k.parent]) if (['rebbe', 'work', 'section', 'piece'].includes(k.facet)) pages.add(k.path);
}
const ids = new Set(index.id);
function archiveOk(url) {
  const u = new URL(url);
  const p = decodeURIComponent(u.pathname);
  if (existsSync(ARCHIVE)) return existsSync(join(ARCHIVE, p, 'index.html')) || existsSync(join(ARCHIVE, p + '.html'));
  if (p.startsWith('/r/')) return ids.has(p.slice(3));
  return pages.has(p);
}

let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  if (!cond) failed++;
};

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const links = new Set();
async function collect() {
  for (const h of await page.$$eval('a[data-archive], a.xp-row-open', (as) => as.map((a) => a.href))) links.add(h);
}
const ready = () => page.waitForSelector('[data-testid=seforim-stats], [data-testid=voices-panel]', { timeout: 30000 });
const fingerprint = () =>
  page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim(),
    stats: document.querySelector('[data-testid=seforim-stats], [data-testid=panel-stats]')?.textContent?.replace(/\s+/g, ' ').trim(),
    panel: document.querySelector('[data-testid=voices-panel]')?.getAttribute('data-slug') ?? null,
    open: document.querySelector('.xv-name[aria-expanded=true]')?.getAttribute('data-sp') ?? null,
    table: !!document.querySelector('[data-testid=seforim-table], [data-testid=voices-table]'),
    parts: document.querySelectorAll('[data-testid=voice-parts] .xp-row').length,
  }));

// 1. Mouse path, then the URL reloaded gives the same screen.
await page.goto(BASE + '/seforim');
await ready();
await collect();
await page.click('g.xi-n[data-slug="tanya"]');
await page.waitForURL(/\/seforim\/tanya$/);
await page.click('g.xi-n[data-slug="tanya/likkutei_amarim"]');
await page.waitForURL(/likkutei_amarim$/);
await page.click('[data-testid=strip] a[data-num="27"]');
await page.waitForSelector('[data-testid=voices-panel][data-slug="tanya/likkutei_amarim/27"]');
await page.click('.xv-name >> nth=0');
await page.waitForSelector('[data-testid=voice-parts]');
await collect();
const url1 = page.url();
const fp1 = await fingerprint();
await page.goto(url1);
await ready();
await page.waitForSelector('[data-testid=voice-parts]');
const fp2 = await fingerprint();
ok(JSON.stringify(fp1) === JSON.stringify(fp2) && fp1.panel && fp1.open && fp1.parts > 0, `deep link round-trips: ${url1.replace(BASE, '')} ${JSON.stringify(fp2)}`);
await page.goBack();
await page.waitForFunction(() => !document.querySelector('[data-testid=voice-parts]'));
ok(true, 'back closes the teacher (history entry per selection)');

// 2. Keyboard only: tab to the map, move, open, Escape back up, strip, teacher, table toggle.
await page.goto(BASE + '/seforim');
await ready();
await page.focus('body');
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab');
  if (await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'icicle')) break;
}
ok(await page.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'icicle'), 'the map is reachable with Tab');
const info = () => page.$eval('[data-testid=icicle-info]', (e) => e.getAttribute('data-key'));
const first = await info();
await page.keyboard.press('ArrowDown');
const second = await info();
await page.keyboard.press('ArrowUp');
ok(first !== second && (await info()) === first, 'arrow keys move between siblings');
await page.keyboard.press('ArrowRight'); // into the Alter Rebbe's works: Tanya first
const tanyaKey = String(subjects.find((s) => s.sid === 'work:tanya').i);
ok((await info()) === tanyaKey, 'ArrowRight goes to the first child (Tanya)');
await page.keyboard.press('Enter');
await page.waitForURL(/\/seforim\/tanya$/);
ok(true, 'Enter zooms (URL /seforim/tanya)');
await page.focus('[data-testid=icicle]');
await page.keyboard.press('Enter'); // first child: Likkutei Amarim
await page.waitForURL(/likkutei_amarim$/);
await page.focus('[data-testid=strip] a[data-num="5"]');
await page.keyboard.press('Enter');
await page.waitForSelector('[data-testid=voices-panel][data-slug="tanya/likkutei_amarim/5"]');
await page.focus('.xv-name >> nth=0');
await page.keyboard.press('Enter');
await page.waitForSelector('[data-testid=voice-parts]');
ok(true, 'strip cell and teacher open with Enter');
await page.focus('[data-testid=table-toggle]');
await page.keyboard.press('Enter');
await page.waitForSelector('[data-testid=seforim-table]');
ok(page.url().includes('table=1'), 'Show as table with the keyboard, kept in the URL');

// 3. Table = chart, and X4's check: Tanya's parts sum to the work's total.
for (const slug of ['tanya', 'tanya/likkutei_amarim', 'admur_hazaken', '']) {
  await page.goto(BASE + '/seforim/' + slug);
  await ready();
  const chart = await page.$$eval('g.xi-n', (gs) => Object.fromEntries(gs.map((g) => [g.getAttribute('data-key'), Number(g.getAttribute('data-tenths'))])));
  await collect();
  await page.goto(BASE + '/seforim/' + slug + '?table=1');
  await page.waitForSelector('[data-testid=seforim-table]');
  await collect();
  const rows = await page.$$eval('[data-testid=seforim-table] tbody tr[data-key]', (trs) => trs.map((tr) => [tr.getAttribute('data-key'), Number(tr.querySelector('td').getAttribute('data-tenths'))]));
  const mism = rows.filter(([k, t]) => k in chart && chart[k] !== t);
  const drawn = rows.filter(([k]) => k in chart).length;
  ok(mism.length === 0 && drawn > 0, `/seforim/${slug}: table hours = chart hours (${drawn} drawn rows compared, ${rows.length} rows)`);
  const all = await page.$$eval('[data-testid=seforim-table] [data-tenths]', (tds) => tds.map((td) => [td.closest('tr').getAttribute('data-row'), Number(td.getAttribute('data-tenths'))]));
  const total = all.find(([r]) => r === 'total')[1];
  const sum = all.filter(([r]) => r !== 'total').reduce((a, [, t]) => a + t, 0);
  ok(sum === total, `/seforim/${slug}: parts + as-a-whole − double-counted = total (${sum / 10} = ${total / 10} h)`);
  if (slug === 'tanya') {
    const parts = await page.$$eval('[data-testid=seforim-table] tbody tr[data-slug]', (trs) => trs.map((tr) => [tr.getAttribute('data-slug'), tr.querySelector('td').textContent]));
    const four = ['tanya/likkutei_amarim', 'tanya/shaar_hayichud', 'tanya/igeres_hateshuva', 'tanya/igeres_hakodesh'];
    ok(four.every((s) => parts.some(([p]) => p === s)), `Tanya table lists the four parts: ${parts.map((p) => p.join(' ')).join('; ')}`);
    ok(!all.some(([r]) => r === 'overlap'), `X4: Tanya's parts sum to the work's total with nothing counted twice (total ${total / 10} h; subjects.json says ${subjects.find((s) => s.sid === 'work:tanya').hours} h for rows tagged with the work itself)`);
    const stats = await page.$eval('[data-testid=seforim-stats]', (e) => Number(e.getAttribute('data-tenths')));
    ok(stats === total, 'the header shows the same total as the table');
  }
}

// Voices bars = Voices table.
await page.goto(BASE + '/voices/tanya/likkutei_amarim/27');
await ready();
await collect();
const bars = await page.$$eval('.xv-list .xv-meta [data-seconds]', (s) => s.map((e) => Number(e.getAttribute('data-seconds'))));
await page.goto(BASE + '/voices/tanya/likkutei_amarim/27?table=1');
await page.waitForSelector('[data-testid=voices-table]');
const cells = await page.$$eval('[data-testid=voices-table] [data-seconds]', (s) => s.map((e) => Number(e.getAttribute('data-seconds'))));
ok(bars.length > 1 && JSON.stringify(bars) === JSON.stringify(cells), `Voices: list and table give the same lengths (${bars.length} teachers)`);

// A piece and a few more sections for links.
const piece = subjects.filter((s) => s.facet === 'piece' && s.canonical > 3)[0];
for (const u of [`/voices/${piece.slug}`, '/seforim/rambam', '/seforim/other-pieces', '/seforim/rebbe']) {
  await page.goto(BASE + u);
  await ready();
  await collect();
  const first = await page.$('.xv-name');
  if (first) {
    await first.click();
    await page.waitForSelector('[data-testid=voice-parts]');
    await collect();
  }
}

// 4. Open page links.
const bad = [...links].filter((h) => !archiveOk(h));
ok(links.size > 0 && bad.length === 0, `${links.size} "Open page" links resolve (${existsSync(ARCHIVE) ? 'dist/archive' : 'archive page rule; dist/archive not built'})${bad.length ? ': ' + bad.slice(0, 5).join(' ') : ''}`);
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
