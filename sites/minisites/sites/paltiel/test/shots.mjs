// Screenshots of paltiel pages (light/dark × en/he) into test/shots/ (gitignored).
// Run from sites/ after `npm run build:mini -- --site paltiel`:
//   SHOTS="home=/paltiel/,year=/paltiel/year/" node minisites/sites/paltiel/test/shots.mjs
// FULL=1 for full-page shots, SHOT_W for the width (default 1280), SHOT_EL=<selector> to shoot one element
// (SHOT_EL=footer: the footer with the Inside Chassidus link). deviceScaleFactor 1.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const dist = join(testDir, '../../../../dist/mini');
const { chromium } = await import('playwright-core');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = join(dist, decodeURIComponent(u.pathname));
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
});
const port = 9000 + Math.floor(Math.random() * 1000);
await new Promise((r) => srv.listen(port, r));
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-sandbox'] });
const shots = join(testDir, 'shots'); mkdirSync(shots, { recursive: true });
const pages = (process.env.SHOTS ?? 'home=/paltiel/,year=/paltiel/year/').split(',').map((x) => x.split('='));
const width = Number(process.env.SHOT_W ?? 1280);
const langs = (process.env.LANGS ?? 'en,he').split(',');
const schemes = (process.env.SCHEMES ?? 'light,dark').split(',');
for (const [name, path] of pages) for (const lang of langs) for (const scheme of schemes) {
  const pg = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text())); pg.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
  await pg.goto(`http://localhost:${port}${path}?lang=${lang}&scheme=${scheme}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(300);
  if (process.env.SHOT_EL) await pg.locator(process.env.SHOT_EL).first().screenshot({ path: join(shots, `${name}-${lang}-${scheme}.png`) });
  else await pg.screenshot({ path: join(shots, `${name}-${lang}-${scheme}.png`), fullPage: process.env.FULL === '1' });
  if (errs.length) console.log(name, lang, scheme, errs.slice(0, 6));
  await pg.close();
}
await browser.close(); srv.close();
console.log(`shots in ${shots}`);
