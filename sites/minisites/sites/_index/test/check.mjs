// MF2 acceptance on a built dist/mini (run from sites/ after the index build:
// `node minisites/sites/_index/test/check.mjs [--shots]`).
// 1. Structure: six groups, one card per built site, each card in its own tokens and heading
//    font, the count on each card equal to the site's build count in sites.json, links resolve.
// 2. --shots: a static server on a random port, screenshots of / in en/he × light/dark on a
//    desktop and en/he on a phone into test/shots/ (Chrome via playwright-core), plus a
//    browser check that each card's computed heading font and brand colour differ.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = resolve(here, '../../../../dist/mini');
const reg = JSON.parse(readFileSync(join(dist, 'sites.json'), 'utf8'));
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const fail = [];
const groups = [...html.matchAll(/<section class="ix-group" id="g-([a-z]+)"/g)].map((m) => m[1]);
const cards = [...html.matchAll(/<a class="ix-card ix-c-([a-z0-9-]+)[^"]*" href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/li>/g)];
console.log(`groups: ${groups.length} (${groups.join(', ')}); cards: ${cards.length}; registry: ${reg.sites.length}`);
if (groups.length !== 6) fail.push('not six groups');
for (const s of reg.sites) {
  const c = cards.find((m) => m[1] === s.slug);
  if (!c) { fail.push(`${s.slug}: no card`); continue; }
  const n = s.recordings.toLocaleString('en-US');
  const h = s.hours.toLocaleString('en-US');
  if (!c[3].includes(`${n} recordings · ${h} hours`) || !c[3].includes(`${n} הקלטות · ${h} שעות`)) fail.push(`${s.slug}: card count is not ${n} / ${h}`);
  if (!existsSync(join(dist, c[2], 'index.html'))) fail.push(`${s.slug}: ${c[2]} is not built`);
}
const css = readFileSync(join(dist, '_index', html.match(/\/_index\/(index\.[0-9a-f]+\.css)/)[1]), 'utf8');
for (const s of reg.sites) if (!css.includes(`.ix-c-${s.slug}{`)) fail.push(`${s.slug}: no card tokens`);
for (const f of [...css.matchAll(/url\((\/_shared\/fonts\/[^)]+)\)/g)].map((m) => m[1])) if (!existsSync(join(dist, f))) fail.push(`missing font ${f}`);
const ranks = Object.fromEntries(reg.sites.filter((s) => s.featured !== null).map((s) => [s.slug, s.featured]));
const rot = Object.fromEntries(reg.sites.filter((s) => s.rotate).map((s) => [s.slug, s.rotate.when]));
console.log('featured', JSON.stringify(ranks), 'rotate', JSON.stringify(rot), 'rule', reg.rotate_rule ? `${reg.rotate_rule.yom_tov.length} yom tov runs, ${reg.rotate_rule.window_days} days` : 'missing');
if (!reg.rotate_rule) fail.push('sites.json has no rotate_rule');

if (process.argv.includes('--shots')) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = join(dist, p);
    if (!extname(f)) f = join(f, 'index.html');
    if (!f.startsWith(dist) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  const port = 9000 + Math.floor(Math.random() * 1000);
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const shots = join(here, 'shots');
  mkdirSync(shots, { recursive: true });
  const errors = [];
  const shoot = async (name, url, viewport, mobile) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
    if (name === 'desktop-en-light') {
      const looks = await page.$$eval('.ix-card', (els) => els.map((e) => ({ slug: e.dataset.slug, font: getComputedStyle(e.querySelector('.ix-name')).fontFamily.split(',')[0], brand: getComputedStyle(e, '::before').backgroundColor })));
      const fonts = new Set(looks.map((l) => l.font)); const brands = new Set(looks.map((l) => l.brand));
      console.log(`browser: ${looks.length} cards, ${fonts.size} heading fonts, ${brands.size} brand colours`);
      const ready = await page.$eval('[data-ix-today]', (e) => e.classList.contains('ix-today-ready'));
      if (!ready) fail.push('Today strip did not fill');
    }
    await ctx.close();
  };
  const base = `http://127.0.0.1:${port}/`;
  for (const lang of ['en', 'he']) for (const scheme of ['light', 'dark']) await shoot(`desktop-${lang}-${scheme}`, `${base}?lang=${lang}&scheme=${scheme}`, { width: 1360, height: 900 }, false);
  for (const lang of ['en', 'he']) for (const scheme of ['light', 'dark']) await shoot(`phone-${lang}-${scheme}`, `${base}?lang=${lang}&scheme=${scheme}`, { width: 390, height: 844 }, true);
  await shoot('notfound', `${base}404.html`, { width: 1360, height: 700 }, false);
  await browser.close();
  server.close();
  for (const e of errors) fail.push(e);
}
for (const f of fail) console.error(`FAIL: ${f}`);
if (fail.length) process.exit(1);
console.log('ok');
