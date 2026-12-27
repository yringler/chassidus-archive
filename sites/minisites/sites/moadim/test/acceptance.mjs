// moadim.md "Acceptance", on a built dist/mini (run from sites/: `node minisites/sites/moadim/test/acceptance.mjs`).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HDate } from '@hebcal/core';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = resolve(here, '../../../../dist/mini');
const site = join(dist, 'moadim');
const ok = (c, m) => console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`);
const iso = (hd) => { const d = hd.greg(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// 1. /moadim/today (the Worker reads today.json) and the home page's own map (next.json).
for (const file of ['today.json', 'next.json']) {
  const t = JSON.parse(readFileSync(join(site, '_/data', file), 'utf8'));
  const at = (d) => t.p[Math.round((Date.parse(d) - Date.parse(t.from)) / 864e5)];
  const y = 5788;
  const chanuka = new HDate(25, 9, y);
  const cases = [
    // 14 Kislev has had its own page since the @chassidus channel (2026-12-22), so it comes before 19 Kislev.
    ['two weeks before Chanuka', iso(chanuka.add(-14, 'd')), '/moadim/03-14/'],
    ['ten days before Chanuka', iso(chanuka.add(-10, 'd')), '/moadim/03-19/'],
    // 5 Teves has had its own page since chasidut.net (35 recordings), so it is next after Chanuka, before Asara BeTeves.
    ['the day after Chanuka', iso(chanuka.add(8, 'd')), '/moadim/04-05/'],
  ];
  if (file === 'next.json') cases.push(['during Chanuka (3rd day)', iso(new HDate(27, 9, y)), '/moadim/03-25/'], ['Chol HaMoed Pesach', iso(new HDate(18, 1, y)), '/moadim/07-15/']);
  for (const [l, d, want] of cases) ok(at(d) === want, `${file}: ${l} (${d}) → ${at(d)} (want ${want})`);
}

// 2. Yud-Tes Kislev: > 900 recordings in bands, no daily Tanya of the month.
const pagesOf = (dir) => [join(dir, 'index.html'), ...(existsSync(join(dir, 'page')) ? readdirSync(join(dir, 'page'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, 'page', e.name, 'index.html')) : [])];
// 19 Kislev is over 200 recordings: its bands are closed groups, each band of 10+ with a page under
// /03-19/ (and sefer, maamar or year pages below that); every page holds its rows in groups, or a
// farbrengen year of mostly one-recording farbrengens in one list (groups.ts eventFlat).
const allPages = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? allPages(join(dir, e.name)) : e.name === 'index.html' ? [join(dir, e.name)] : []));
const ids = new Set();
let bandsOk = true;
const kislevPages = allPages(join(site, '03-19'));
for (const f of kislevPages) {
  const h = readFileSync(f, 'utf8');
  const at = h.indexOf('class="mo-bands"') >= 0 ? h.indexOf('class="mo-bands"') : h.indexOf('<main');
  if (at < 0) { bandsOk = false; continue; }
  for (const m of h.slice(at).matchAll(/class="ms-row[^"]*"[^>]*data-id="([^"]+)"/g)) ids.add(m[1]);
  if (h.includes('class="mo-bands"') && !/class="(mo-band|ms-group|ms-sec-out)[" ]/.test(h) && !(/\/farbrengen\/\d+\//.test(f.replace(/\\/g, '/')) && h.includes('class="ms-list'))) bandsOk = false;
}
ok(ids.size > 900 && bandsOk, `19 Kislev: ${ids.size} recordings in bands over ${kislevPages.length} pages`);
const det = new Map();
for (const f of readdirSync(resolve(dist, '../data/v1/recordings/detail'))) for (const r of JSON.parse(readFileSync(resolve(dist, '../data/v1/recordings/detail', f), 'utf8')).rows) det.set(r.id, r);
// Replan 2026-12: daily-cycle rows are out of the selection; the day's page links to yomi's day.
const daily = [...ids].filter((id) => det.get(id).genre.includes('genre:daily'));
ok(daily.length === 0, `19 Kislev: ${daily.length} daily-cycle rows`);
const k19 = readFileSync(join(site, '03-19', 'index.html'), 'utf8');
ok(k19.includes('href="/yomi/d/03-19/"'), '19 Kislev links to /yomi/d/03-19/ (the day\'s Tanya and Hayom Yom)');

// 3. Every occasion with 20 or more recordings has a page; the rest are on their month.
const occ = new Map();
// The selection (site.json): default sources plus the extra ones, canonical, no daily rows, no copies or stubs.
const SRC = ['hm', 'otzer', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'baras', 'gurari', 'mgourarie', 'zichronos'];
const OUT = ['teacher_duplicate', 'zichronos_copy', 'chasidut_stub', 'chasidut_deleted', 'ytchassidus_stub', 'yoelchazara_stub', 'drive_stub'];
const selected = (r) => r.canonical && SRC.includes(r.src) && !r.genre.includes('genre:daily') && !OUT.some((f) => r.flags.includes(f));
for (const r of det.values()) {
  if (!selected(r)) continue;
  for (const s of r.cal) if (/^(occasion|both)$/.test(r.cal_role[s]) && !/^cal:\d\d$/.test(s)) occ.set(s, (occ.get(s) ?? 0) + 1);
}
const key = (s) => s.slice(4).toLowerCase().replace(/_/g, '-');
const big = [...occ].filter(([, n]) => n >= 20);
const missing = big.filter(([s]) => !existsSync(join(site, key(s), 'index.html')));
ok(missing.length === 0, `${big.length} occasions with ≥ 20 recordings, ${big.length - missing.length} have a page ${missing.map((x) => x[0]).join(' ')}`);
const monthHtml = readdirSync(join(site, 'month'), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => pagesOf(join(site, 'month', e.name))).map((f) => readFileSync(f, 'utf8')).join('') + readFileSync(join(site, 'months', 'index.html'), 'utf8');
const small = [...occ].filter(([, n]) => n < 20);
const onMonth = small.filter(([s]) => monthHtml.includes(`id="d-${s.slice(4).replace(/_/g, '-')}"`));
ok(onMonth.length === small.length, `${small.length} smaller occasions: ${onMonth.length} listed on their month page (or, with no single month, on /months/) ${small.filter((x) => !onMonth.includes(x)).map((x) => x[0]).join(' ')}`);

// Replan 2026-12: every selected row is on some page, except zichronos pieces whose full recording is listed.
const shown = new Set();
for (const f of allPages(site)) for (const m of readFileSync(f, 'utf8').matchAll(/data-id="([^"]+)"/g)) shown.add(m[1]);
const sel = [...det.values()].filter((r) => selected(r) && (r.cal.some((s) => /^(occasion|both)$/.test(r.cal_role[s])) || r.work.includes('work:pirkei_avos')));
const lost = sel.filter((r) => !shown.has(r.id) && !r.zichronos?.piece_of);
ok(lost.length === 0, `${sel.length} selected rows, ${sel.length - lost.length} on a page (${sel.filter((r) => !shown.has(r.id)).length - lost.length} zichronos pieces left out on purpose) ${lost.slice(0, 5).map((r) => r.id).join(' ')}`);
for (const p of ['/', '/months/', '/halacha/']) ok(existsSync(join(site, p, 'index.html')), `${p} built`);

// 4. The accent colour differs between the Kislev and Nissan pages (computed in Chrome).
const { chromium } = await import('playwright-core');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(p) && !extname(p)) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }); res.end(readFileSync(p));
});
const port = 9000 + Math.floor(Math.random() * 1000);
await new Promise((r) => srv.listen(port, r));
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const pg = await browser.newPage();
const accent = async (path) => { await pg.goto(`http://localhost:${port}${path}`); return pg.evaluate(() => getComputedStyle(document.querySelector('.ms-header')).borderBottomColor); };
const kislev = await accent('/moadim/03-19/');
const nissan = await accent('/moadim/07-15/');
ok(kislev !== nissan, `accent: Kislev ${kislev}, Nissan ${nissan}`);

// 5. Playback: the first row of each page type has a play button and a Source link, and plays
//    (audio requests answered with a short local WAV).
const wav = (() => { const n = 8000; const b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); b.fill(128, 44); return b; })();
await pg.route(/\.(mp3|m4a|wav|ogg)(\?|$)/i, (r) => r.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));
for (const path of ['/moadim/', '/moadim/03-19/', '/moadim/03-19/maamar/sefer-hamaamarim/', '/moadim/month/03/', '/moadim/pirkei-avos/']) {
  await pg.goto(`http://localhost:${port}${path}`, { waitUntil: 'networkidle' });
  // Lists sit in closed groups: open the ones around the first row, as a reader would.
  await pg.evaluate(() => { let d = document.querySelector('.ms-row')?.closest('details'); while (d) { d.open = true; d = d.parentElement?.closest('details'); } });
  const row = pg.locator('.ms-row').first();
  const hasSrc = await row.locator('a', { hasText: 'Source' }).count();
  const btn = row.locator('button.ms-play');
  const hasBtn = await btn.count();
  let state = 'no button';
  if (hasBtn) {
    await btn.click();
    await pg.waitForTimeout(700);
    state = await pg.evaluate(() => { const p = document.querySelector('ms-player'); const a = p?.querySelector('audio') ?? p?.shadowRoot?.querySelector('audio') ?? document.querySelector('audio'); return p && !p.hidden ? `player shown, ${a ? (a.paused ? 'paused' : 'playing') : 'no audio element'}` : 'player hidden'; });
  }
  ok(hasSrc > 0 && hasBtn > 0 && /shown/.test(state), `${path}: first row has Source link ${hasSrc > 0}, play button ${hasBtn > 0}; ${state}`);
}
await browser.close(); srv.close();
