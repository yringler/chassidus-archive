// Playback check on a built dist/mini (run from sites/: `node minisites/sites/gurari/test/play.mjs /gurari/s/g-3fnuoppk/ …`).
// For each page: click the first row's play button, wait for the R2 audio to play, seek to 0:30,
// reload, play the same row again and check it resumes near 0:30. Needs the R2 host reachable.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const dist = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../../dist/mini');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
});
const port = 9000 + Math.floor(Math.random() * 1000);
await new Promise((r) => srv.listen(port, r));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const audio = (pg) => pg.evaluate(() => { const a = document.querySelector('ms-player')?.shadowRoot?.querySelector('audio'); return a ? { src: a.currentSrc, t: a.currentTime, paused: a.paused } : null; });
let fail = 0;
for (const path of process.argv.slice(2)) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`http://localhost:${port}${path}`, { waitUntil: 'networkidle' });
  const id = await pg.locator('.ms-row:not(.ms-row-linkonly)').first().getAttribute('data-id');
  await pg.locator('.ms-row:not(.ms-row-linkonly) button.ms-play').first().click();
  await pg.waitForFunction(() => { const a = document.querySelector('ms-player')?.shadowRoot?.querySelector('audio'); return a && !a.paused && a.currentTime > 1; }, null, { timeout: 30000 }).catch(() => {});
  const a1 = await audio(pg);
  await pg.evaluate(() => { const a = document.querySelector('ms-player').shadowRoot.querySelector('audio'); a.currentTime = 30; });
  await pg.waitForTimeout(3000);
  const a2 = await audio(pg);
  await pg.reload({ waitUntil: 'networkidle' });
  await pg.locator(`.ms-row[data-id="${id}"] button.ms-play`).first().click();
  await pg.waitForFunction(() => { const a = document.querySelector('ms-player')?.shadowRoot?.querySelector('audio'); return a && !a.paused && a.currentTime > 1; }, null, { timeout: 30000 }).catch(() => {});
  const a3 = await audio(pg);
  const ok = a1 && !a1.paused && a1.src.startsWith('https://chassidus.torahlearningtools.com/') && a2 && a2.t >= 30 && a3 && a3.t >= 29;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path} ${id}: plays ${a1?.src.slice(0, 60)}… t=${a1?.t.toFixed(1)}; after seek t=${a2?.t.toFixed(1)}; after reload t=${a3?.t.toFixed(1)}`);
  await ctx.close();
}
await browser.close(); srv.close();
process.exitCode = fail ? 1 : 0;
