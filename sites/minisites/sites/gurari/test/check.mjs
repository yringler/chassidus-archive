// Checks for the teacher-archive sites (gurari, baras) on a built dist/mini.
// Run from sites/: `node minisites/sites/gurari/test/check.mjs [--site baras] [--shots]`.
// 1. internal links: every href under /<slug>/ resolves to a built file (anchors checked on the target
//    page); links leaving the site are written to sites/<slug>/test/outbound.json.
// 2. the podcast feeds: feeds.py (RSS 2.0 + iTunes tags, R2 enclosures).
// 3. with --shots: a static server on a random port 9000–9999 and screenshots of the pages in
//    SHOTS (name=path,…) in light/dark × en/he into sites/<slug>/test/shots/ (Chrome via playwright-core).
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const si = process.argv.indexOf('--site');
const slug = si >= 0 ? process.argv[si + 1] : 'gurari';
const testDir = resolve(here, '../../', slug, 'test');
const dist = resolve(here, '../../../../dist/mini');
const site = join(dist, slug);
const files = [];
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.html') && files.push(join(d, e.name)); };
walk(site);

const ids = new Map();
const idsOf = (f) => { if (!ids.has(f)) ids.set(f, new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))); return ids.get(f); };
let n = 0; const broken = []; const out = new Map(); const archive = new Set(); const audio = new Set();
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const from = '/' + f.slice(dist.length + 1).replace(/index\.html$/, '');
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    if (/^https:\/\/archive\.[^/]+\/r\//.test(href)) { archive.add(href); continue; }
    if (href.startsWith('https://chassidus.torahlearningtools.com/')) { audio.add(href); continue; }
    if (/^https:\/\/drive\.google\.com\//.test(href)) continue;
    if (!href.startsWith(`/${slug}/`)) {
      if (/^(https?:|\/)/.test(href) && !/^\/_shared\//.test(href)) {
        const e = out.get(href) ?? { href, from: new Set(), all: new Set() }; e.all.add(from); if (e.from.size < 3) e.from.add(from); out.set(href, e);
      }
      continue;
    }
    n++;
    const [path, anchor] = href.split('#');
    let target = join(dist, decodeURIComponent(path));
    if (!extname(target)) target = join(target, 'index.html');
    if (!existsSync(target)) { broken.push(`${from} → ${href}`); continue; }
    if (anchor && target.endsWith('.html') && !idsOf(target).has(anchor)) broken.push(`${from} → ${href} (no #${anchor})`);
  }
}
console.log(`${slug}: ${files.length} pages, ${n} internal hrefs, ${broken.length} broken; ${audio.size} download links on the R2 host`);
for (const b of broken.slice(0, 20)) console.log('  broken:', b);
mkdirSync(testDir, { recursive: true });
writeFileSync(join(testDir, 'outbound.json'), JSON.stringify({
  site: slug,
  note: `Links leaving /${slug}/ (sibling mini-sites, the collection index, the archive), from a build on real data. Every recording row also has a Details link to the archive's /r/<id> page (summarised under archive_rows), a Download link to its R2 file and a Source link to the file on Google Drive.`,
  links: [...out.values()].map((e) => ({ href: e.href, from: [...e.from], pages: e.all.size })).sort((a, b) => a.href.localeCompare(b.href)),
  archive_rows: { pattern: 'https://archive.shiurim.torahlearningtools.com/r/<recording id>', distinct: archive.size, sample: [...archive].slice(0, 5) },
}, null, 1) + '\n');
try {
  console.log(execFileSync('python3', ['-I', join(here, 'feeds.py'), site, 'chassidus.torahlearningtools.com'], { encoding: 'utf8' }).trim());
} catch (e) { console.log(String(e.stdout ?? e)); process.exitCode = 1; }
if (broken.length) process.exitCode = 1;

if (process.argv.includes('--shots')) {
  const { chromium } = await import('playwright-core');
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/rss+xml' };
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
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const shots = join(testDir, 'shots'); mkdirSync(shots, { recursive: true });
  const pages = (process.env.SHOTS ?? `home=/${slug}/`).split(',').map((x) => x.split('='));
  const width = Number(process.env.SHOT_W ?? 1280);
  for (const [name, path] of pages) for (const lang of ['en', 'he']) for (const scheme of ['light', 'dark']) {
    const pg = await browser.newPage({ viewport: { width, height: 900 } });
    const errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text())); pg.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
    await pg.goto(`http://localhost:${port}${path}?lang=${lang}&scheme=${scheme}`, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: join(shots, `${name}-${lang}-${scheme}.png`), fullPage: process.env.FULL === '1' });
    if (errs.length) console.log(name, lang, scheme, errs.slice(0, 3));
    await pg.close();
  }
  await browser.close(); srv.close();
  console.log(`shots in ${shots}`);
}
