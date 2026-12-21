// series checks on a built dist/mini (run from sites/: `node minisites/sites/series/test/check.mjs [--shots] [--progress]`).
// 1. Internal links: every href under /series/ resolves to a built file (anchors checked on the
//    target page); links leaving the site are listed in outbound.json by `npm run outbound:mini`. Spec counts (replan 2026-12):
//    100 catalogue entries, 23 on the Likkutei Amarim page's 20 h table, and each course's hours = the sum of its listed
//    classes; a cycle's (`y-…`) = the sum of its passes on its page.
// 2. --shots: a static server on a random port 9000–9999, screenshots of the home page and one
//    course page in light/dark × en/he into test/shots/ (Chrome via playwright-core).
// 3. --progress: in the browser, mark a class heard, reload, check it stays; export the progress
//    file, import it into a fresh browser profile, check the counters and next-up there.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const dist = resolve(here, '../../../../dist/mini');
const SLUG = 'series';
const site = join(dist, SLUG);
const files = [];
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.html') && files.push(join(d, e.name)); };
walk(site);

const ids = new Map();
const idsOf = (f) => { if (!ids.has(f)) ids.set(f, new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))); return ids.get(f); };
let n = 0; const broken = []; const out = new Map(); const archive = new Set(); let sources = 0;
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const from = '/' + f.slice(dist.length + 1).replace(/index\.html$/, '');
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    if (/^https:\/\/archive\.[^/]+\/r\//.test(href)) { archive.add(href); continue; }
    if (/^https?:\/\/(?!archive\.)/.test(href)) { sources++; continue; }
    if (href.startsWith('#') || href.startsWith('/_shared/') || href.startsWith(`/${SLUG}/_/`)) continue;
    if (!href.startsWith(`/${SLUG}/`)) {
      const e = out.get(href) ?? { href, from: new Set(), all: new Set() }; e.all.add(from); if (e.from.size < 3) e.from.add(from); out.set(href, e);
      continue;
    }
    n++;
    const [path, anchor] = href.split('#');
    let target = join(dist, decodeURIComponent(path));
    if (!extname(target)) target = join(target, 'index.html');
    if (!existsSync(target)) { broken.push(`${from} → ${href}`); continue; }
    if (anchor && !idsOf(target).has(decodeURIComponent(anchor))) broken.push(`${from} → ${href} (no #${anchor})`);
  }
}
console.log(`${files.length} pages, ${n} internal hrefs, ${broken.length} broken; ${archive.size} archive rows, ${sources} source links`);
for (const b of broken.slice(0, 20)) console.log('  broken:', b);
// outbound.json is written for every mini-site by `npm run outbound:mini` (minisites/test/outbound.ts).

// Spec counts.
const home = readFileSync(join(site, 'index.html'), 'utf8');
const cat = home.split('class="sr-cat"')[1]?.split('</section>')[0] ?? '';
const la = readFileSync(join(site, 'sefer/tanya-likkutei-amarim/index.html'), 'utf8').split('<table')[1]?.split('</table>')[0] ?? '';
console.log(`catalogue: ${(cat.match(/<tr data-id/g) ?? []).length} entries (spec 100); Likkutei Amarim page: ${(la.match(/<tr data-id/g) ?? []).length} (spec 23)`);
let bad = 0, libs = 0, checked = 0, cycles = 0;
for (const m of home.matchAll(/<tr data-id="([^"]+)"[^>]*data-n="(\d+)" data-h="(\d+)"/g)) {
  const [, id, nn, h] = m;
  if (id.startsWith('y-')) {
    // A cycle: its page lists every pass with its classes; the passes' classes add up to the row's.
    const s = readFileSync(join(site, 'cycle', id.slice(2), 'index.html'), 'utf8');
    const n = [...s.matchAll(/<progress max="(\d+)" value="0"><\/progress><span class="ms-progress-t"><span data-ms-heard>0<\/span>/g)].reduce((a, x) => a + Number(x[1]), 0);
    cycles++;
    if (n !== Number(nn)) { bad++; console.log(`  cycle ${id}: passes list ${n} classes, table says ${nn}`); }
    continue;
  }
  const dir = join(site, 'c', id);
  const pages = [join(dir, 'index.html')];
  if (existsSync(join(dir, 'page'))) for (const p of readdirSync(join(dir, 'page'))) if (/^\d+$/.test(p)) pages.push(join(dir, 'page', p, 'index.html'));
  const seen = new Set(); let sum = 0;
  for (const p of pages) {
    const s = readFileSync(p, 'utf8');
    if (p === pages[0] && s.includes('sr-lib')) libs++;
    for (const r of s.matchAll(/<li class="sr-st ms-row[^"]*" id="r([^"]+)" data-id="[^"]*" data-l="[^"]*" data-sp="[^"]*"(?: data-d="([\d.]+)")?/g)) { if (!seen.has(r[1])) { seen.add(r[1]); sum += Number(r[2] ?? 0); } }
  }
  checked++;
  if (seen.size !== Number(nn) || Math.abs(sum - Number(h)) > 1) { bad++; console.log(`  course ${id}: ${seen.size} rows / ${Math.round(sum)} s listed, table says ${nn} / ${h}`); }
}
console.log(`courses: ${checked} checked, ${cycles} cycles, ${bad} whose hours differ from their listed classes, ${libs} libraries`);

async function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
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
  return { srv, port };
}

if (process.argv.includes('--shots') || process.argv.includes('--progress')) {
  const { chromium } = await import('playwright-core');
  const { srv, port } = await serve();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const base = `http://localhost:${port}`;
  if (process.argv.includes('--shots')) {
    const shots = join(here, 'shots'); mkdirSync(shots, { recursive: true });
    const pages = (process.env.SHOTS ?? 'home=/series/,course=/series/c/717/,sefer=/series/sefer/tanya-likkutei-amarim/,library=/series/c/1001575/').split(',').map((x) => x.split('='));
    const width = Number(process.env.SHOT_W ?? 1280);
    for (const [name, path] of pages) for (const lang of ['en', 'he']) for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width, height: 1000 } });
      const pg = await ctx.newPage();
      const errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text())); pg.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
      // A little progress so the rails, the continue row and the pace line show their filled state.
      await pg.goto(`${base}/series/how/`);
      await pg.evaluate(async () => {
        const c = await (await fetch('/series/_/data/c-717.json')).json();
        for (const id of c.p.flat().slice(0, 9)) localStorage.setItem(`tlt:ms:series:done:${id}`, '1');
      });
      await pg.goto(`${base}${path}?lang=${lang}&scheme=${scheme}`, { waitUntil: 'networkidle' });
      await pg.waitForTimeout(500);
      await pg.screenshot({ path: join(shots, `${name}-${lang}-${scheme}.png`), fullPage: process.env.FULL === '1' });
      if (errs.length) console.log(name, lang, scheme, errs.slice(0, 3));
      await ctx.close();
    }
    console.log(`shots in ${shots}`);
  }
  if (process.argv.includes('--progress')) {
    const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) process.exitCode = 1; };
    const a = await browser.newContext({ acceptDownloads: true });
    const pg = await a.newPage();
    await pg.goto(`${base}/series/c/630/`, { waitUntil: 'networkidle' });
    const marks = pg.locator('.sr-rail .ms-row .sr-mark');
    await marks.nth(0).click(); await marks.nth(1).click(); await marks.nth(2).click();
    await pg.waitForTimeout(200);
    await pg.reload({ waitUntil: 'networkidle' }); await pg.waitForTimeout(400);
    ok((await pg.locator('.sr-rail .ms-row.is-heard').count()) === 3, 'three classes marked heard survive a reload');
    ok((await pg.locator('.sr-progress [data-ms-heard]').textContent()) === '3', 'the course counter says 3');
    ok(/class 4 of/.test((await pg.locator('[data-sr-next] .ui-en').first().textContent()) ?? ''), 'next up is class 4');
    ok(!(await pg.locator('[data-sr-pace-left]').isHidden()), 'pace counts what is left');
    await pg.goto(`${base}/series/`, { waitUntil: 'networkidle' }); await pg.waitForTimeout(400);
    ok(!(await pg.locator('[data-sr-continue]').isHidden()) && (await pg.locator('.sr-cont-list li').count()) === 1, 'home shows the started course under "continue"');
    await pg.goto(`${base}/series/how/`, { waitUntil: 'networkidle' });
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.locator('[data-sr-export]').click()]);
    const file = join(here, 'shots', 'progress-export.json'); mkdirSync(join(here, 'shots'), { recursive: true });
    await dl.saveAs(file);
    const data = JSON.parse(readFileSync(file, 'utf8'));
    ok(data.format === 'tlt-minisite-progress' && data.done.length === 3, 'export holds the three heard classes');
    const b = await browser.newContext();
    const pg2 = await b.newPage();
    await pg2.goto(`${base}/series/how/`, { waitUntil: 'networkidle' });
    await pg2.locator('[data-sr-import]').setInputFiles(file);
    await pg2.waitForLoadState('networkidle'); await pg2.waitForTimeout(400);
    ok(/3/.test((await pg2.locator('[data-sr-io-msg]').textContent()) ?? ''), 'import in a fresh profile reports 3 classes');
    await pg2.goto(`${base}/series/c/630/`, { waitUntil: 'networkidle' }); await pg2.waitForTimeout(400);
    ok((await pg2.locator('.sr-progress [data-ms-heard]').textContent()) === '3', 'the imported progress shows on the course');
    // Paged course: the counter covers every page.
    await pg2.goto(`${base}/series/c/1001575/page/2/`, { waitUntil: 'networkidle' }); await pg2.waitForTimeout(300);
    ok(!(await pg2.locator('[data-sr-next]').isHidden()), 'a later page of a library shows next-up');
    await a.close(); await b.close();
  }
  await browser.close(); srv.close();
}
