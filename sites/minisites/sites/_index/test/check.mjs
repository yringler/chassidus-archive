// MF2 acceptance on a built dist/mini (run from sites/ after the index build):
//   node minisites/sites/_index/test/check.mjs [--shots] [--dist <dir>]
// `--dist` points at another build, such as the 35-site one from test/synthetic.ts.
//
// 1. Structure: one section per group that has sites, one card per built site with its count
//    from sites.json, the directory ("All collections") with exactly one pill per site linking
//    to /<slug>/, each group's count equal to its cards, teachers in descending hours, no colour
//    bar, no counts written into config.json copy.
// 2. --shots: a static server on a random port and Chrome (playwright-core). At 1280×800 and
//    390×664, in English and Hebrew: the first pill above the fold, every link with visible text,
//    tap sizes on the phone, card heights, the size budgets of the landing page's plan
//    (docs/concept-minisites.md, "The root index"), the filter, and the page with JS off.
//    Screenshots go to test/shots/ (gitignored).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const argv = process.argv;
const at = argv.indexOf('--dist');
const dist = resolve(at >= 0 ? argv[at + 1] : resolve(here, '../../../../dist/mini'));
const reg = JSON.parse(readFileSync(join(dist, 'sites.json'), 'utf8'));
const cfg = JSON.parse(readFileSync(join(here, '../config.json'), 'utf8'));
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const fail = [];
const built = reg.sites.filter((s) => existsSync(join(dist, s.slug, 'index.html')));
const n = built.length;

// --- structure -----------------------------------------------------------------
const sections = [...html.matchAll(/<section class="ix-group[^"]*" id="g-([a-z]+)"[\s\S]*?<span class="ix-gcount">(\d+)<\/span>[\s\S]*?<\/section>/g)];
const cards = [...html.matchAll(/<a class="ix-card[^"]* ix-c-([a-z0-9-]+)[^"]*" href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/li>/g)];
const pills = [...html.matchAll(/<a class="ix-pill ix-c-([a-z0-9-]+)" href="([^"]+)"/g)];
const wantGroups = cfg.groups.filter((g) => built.some((s) => s.group === g.key)).map((g) => g.key);
console.log(`dist ${dist}\ngroups: ${sections.length} (${sections.map((m) => m[1]).join(', ')}); cards: ${cards.length}; pills: ${pills.length}; built sites: ${n}`);
if (sections.map((m) => m[1]).join() !== wantGroups.join()) fail.push(`groups are ${sections.map((m) => m[1])}, expected ${wantGroups}`);
for (const m of sections) {
  const k = (m[0].match(/class="ix-card[ "]/g) ?? []).length;
  if (Number(m[2]) !== k) fail.push(`group ${m[1]}: count ${m[2]} but ${k} cards`);
}
if (cards.length !== n) fail.push(`${cards.length} cards for ${n} sites`);
if (pills.length !== n) fail.push(`${pills.length} pills for ${n} sites`);
for (const p of pills) if (p[2] !== `/${p[1]}/`) fail.push(`pill ${p[1]} links to ${p[2]}`);
if (/ix-spectrum|href="#c-/.test(html)) fail.push('the colour bar (ix-spectrum, #c- links) is still on the page');
if (!html.includes(`${n} collections`)) fail.push(`kicker does not say ${n} collections`);
const copy = JSON.stringify({ ...cfg, rotate: undefined, today: undefined });
if (/three|שלושה|Eighteen|שמונה עשר/.test(copy)) fail.push('config.json copy carries a written count');
for (const s of built) {
  const c = cards.find((m) => m[1] === s.slug);
  if (!c) { fail.push(`${s.slug}: no card`); continue; }
  const h = s.hours.toLocaleString('en-US');
  const [he, hh] = s.group === 'voices' ? [`${h} hours`, `${h} שעות`] : [`${h} h<`, `${h} שע׳`];
  if (!c[3].includes(he) || !c[3].includes(hh)) fail.push(`${s.slug}: card hours are not ${h}`);
  if (s.group !== 'voices') {
    const r = s.recordings.toLocaleString('en-US');
    if (!c[3].includes(`${r} recordings`) || !c[3].includes(`${r} הקלטות`)) fail.push(`${s.slug}: card recordings are not ${r}`);
  }
}
const teachers = cards.filter((m) => built.find((s) => s.slug === m[1])?.group === 'voices').map((m) => built.find((s) => s.slug === m[1]).hours);
if (teachers.some((h, i) => i && h > teachers[i - 1])) fail.push(`teachers are not in descending hours: ${teachers}`);
const css = readFileSync(join(dist, '_index', html.match(/\/_index\/(index\.[0-9a-f]+\.css)/)[1]), 'utf8');
for (const s of built) if (!css.includes(`.ix-c-${s.slug}{`)) fail.push(`${s.slug}: no card tokens`);
for (const f of [...css.matchAll(/url\((\/_shared\/fonts\/[^)]+)\)/g)].map((m) => m[1])) if (!existsSync(join(dist, f))) fail.push(`missing font ${f}`);
if (!reg.rotate_rule) fail.push('sites.json has no rotate_rule');
console.log(`teachers by hours: ${teachers.join(' ≥ ')}`);

// --- browser -------------------------------------------------------------------
// Section 7 of the plan: budgets for 35 sites (a smaller collection is held to the same numbers).
const BUDGET = {
  desktop: { hero: 240, dir: 380, today: 220, pill: 500, teachers: 700, page: 1600, full: 230, compact: 110 },
  phone: { hero: 220, dir: 560, today: 260, pill: 560, teachers: 1350, page: 3000, full: 190, compact: 120 },
};

if (argv.includes('--shots')) {
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    let f = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!f.startsWith(dist) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const shots = join(here, 'shots');
  mkdirSync(shots, { recursive: true });
  const tag = at >= 0 ? `${n}-` : '';
  const errors = [];
  const DEV = { desktop: [{ width: 1280, height: 800 }, false], phone: [{ width: 390, height: 664 }, true] };
  const open = async (dev, lang, opts = {}) => {
    const [viewport, mobile] = DEV[dev];
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce', javaScriptEnabled: opts.js !== false });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && errors.push(`${dev}-${lang}: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`${dev}-${lang}: ${e.message}`));
    await page.goto(`${base}?lang=${lang}&scheme=${opts.scheme ?? 'light'}&date=2026-12-14`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    return { ctx, page };
  };
  for (const dev of ['desktop', 'phone']) for (const lang of ['en', 'he']) {
    const name = `${dev}-${lang}`;
    const b = BUDGET[dev];
    const { ctx, page } = await open(dev, lang);
    await page.screenshot({ path: join(shots, `${tag}${name}.png`), fullPage: true });
    const m = await page.evaluate(() => {
      const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top + scrollY, h: r.height }; };
      // A card inside a closed group is not on screen (its group's summary is): skip it here.
      const vis = (e) => { const r = e.getBoundingClientRect(); return !e.closest('details:not([open])') && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const links = [...document.querySelectorAll('a')].filter(vis).filter((a) => !a.classList.contains('ix-skip'));
      const rect = (e) => e.getBoundingClientRect();
      const compact = [...document.querySelectorAll('.ix-card-s')].map((e) => rect(e));
      return {
        page: document.documentElement.scrollHeight,
        hero: box('.ix-hero')?.h, dir: box('.ix-dir')?.h, today: box('.ix-today')?.h, teachers: box('#g-voices')?.h ?? 0,
        pill: box('.ix-dir a[href^="/"]')?.top,
        textless: links.filter((a) => !a.innerText.trim()).map((a) => a.outerHTML.slice(0, 80)),
        small: links.filter((a) => rect(a).width < 24 || rect(a).height < 24).map((a) => `${a.innerText.trim().slice(0, 30)} ${Math.round(rect(a).width)}×${Math.round(rect(a).height)}`),
        pillMin: Math.min(...[...document.querySelectorAll('.ix-pill')].filter(vis).map((e) => rect(e).height)),
        full: Math.max(0, ...[...document.querySelectorAll('.ix-card:not(.ix-card-s)')].map((e) => rect(e).height)),
        compact: Math.max(0, ...compact.map((r) => r.height)),
        compactPerRow: compact.length ? compact.filter((r) => Math.abs(r.top - compact[0].top) < 2).length : 0,
        textOver: [...document.querySelectorAll('.ix-pill, .ix-card')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        hscroll: document.documentElement.scrollWidth > innerWidth,
      };
    });
    // The groups start closed: open them all to measure the cards themselves.
    const cardsM = await page.evaluate(() => {
      for (const d of document.querySelectorAll('.ix-gd')) d.open = true;
      const rect = (e) => e.getBoundingClientRect();
      const compact = [...document.querySelectorAll('.ix-card-s')].map((e) => rect(e));
      const out = {
        teachers: document.querySelector('#g-voices')?.getBoundingClientRect().height ?? 0,
        full: Math.max(0, ...[...document.querySelectorAll('.ix-card:not(.ix-card-s)')].map((e) => rect(e).height)),
        compact: Math.max(0, ...compact.map((r) => r.height)),
        compactPerRow: compact.length ? compact.filter((r) => Math.abs(r.top - compact[0].top) < 2).length : 0,
        textOver: [...document.querySelectorAll('.ix-card')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        textless: [...document.querySelectorAll('.ix-card')].filter((a) => !a.innerText.trim()).map((a) => a.outerHTML.slice(0, 80)),
      };
      for (const d of document.querySelectorAll('.ix-gd')) d.open = false;
      return out;
    });
    Object.assign(m, { teachers: cardsM.teachers, full: cardsM.full, compact: cardsM.compact, compactPerRow: cardsM.compactPerRow, textOver: m.textOver + cardsM.textOver, textless: [...m.textless, ...cardsM.textless] });
    const line = `${name}: page ${m.page}, hero ${Math.round(m.hero)}, directory ${Math.round(m.dir)}, today ${Math.round(m.today)}, first pill at ${Math.round(m.pill)}, teachers ${Math.round(m.teachers)}, full card ≤${Math.round(m.full)}, compact ≤${Math.round(m.compact)} (${m.compactPerRow} a row)`;
    console.log(line);
    for (const k of ['hero', 'dir', 'today', 'teachers', 'page']) if (m[k] > b[k]) fail.push(`${name}: ${k} is ${Math.round(m[k])}px, budget ${b[k]}`);
    if (!(m.pill < b.pill)) fail.push(`${name}: first pill at ${m.pill}, should be above ${b.pill}`);
    if (m.full > b.full) fail.push(`${name}: a full card is ${Math.round(m.full)}px tall (at most ${b.full})`);
    if (m.compact > b.compact) fail.push(`${name}: a compact card is ${Math.round(m.compact)}px tall (at most ${b.compact})`);
    if (dev === 'phone' && m.compactPerRow && m.compactPerRow !== 2) fail.push(`${name}: ${m.compactPerRow} compact cards a row, expected 2`);
    for (const t of m.textless) fail.push(`${name}: link without visible text: ${t}`);
    if (dev === 'phone') {
      for (const s of m.small) fail.push(`${name}: link under 24×24: ${s}`);
      if (m.pillMin < 32) fail.push(`${name}: a pill is ${m.pillMin}px tall (at least 32)`);
    }
    if (m.hscroll) fail.push(`${name}: the page scrolls sideways`);
    // Phone fold: a big group shows its first pills and "Show all N"; the filter and the button show the rest.
    if (dev === 'phone' && (await page.$('.ix-more'))) {
      const shown = () => page.evaluate(() => [...document.querySelectorAll('.ix-pills > li[data-slug]')].filter((e) => e.getBoundingClientRect().height > 0).length);
      const late = await page.$eval('.ix-later', (e) => e.dataset.slug);
      const folded = await shown();
      await page.fill('#ix-q', late);
      const found = await page.$eval(`.ix-pills > li[data-slug="${late}"]`, (e) => e.getBoundingClientRect().height > 0);
      await page.fill('#ix-q', '');
      await page.click('.ix-more');
      const open = await shown();
      console.log(`${name} fold: ${folded} pills folded, ${open} after "Show all", "${late}" found by the filter: ${found}`);
      if (open !== n || !found || folded >= n) fail.push(`${name}: the directory fold does not show every pill (folded ${folded}, open ${open}, filter ${found})`);
    }
    if (dev === 'desktop' && lang === 'en') {
      if (!(await page.$eval('[data-ix-today]', (e) => e.classList.contains('ix-today-ready')))) fail.push('Today strip did not fill');
      // The filter.
      const count = () => page.evaluate(() => ({
        pills: [...document.querySelectorAll('.ix-pills > li')].filter((e) => !e.hidden).length,
        cards: [...document.querySelectorAll('.ix-cards > li')].filter((e) => !e.hidden).length,
        none: !document.querySelector('.ix-none')?.hidden,
        href: document.querySelector('.ix-none a')?.getAttribute('href') ?? '',
      }));
      for (const q of ['Seligson', 'זליגסון']) {
        await page.fill('#ix-q', q);
        const c = await count();
        console.log(`filter "${q}": ${c.pills} pill, ${c.cards} card`);
        if (built.some((s) => s.slug === 'seligson') && (c.pills !== 1 || c.cards !== 1)) fail.push(`filter "${q}": ${c.pills} pills and ${c.cards} cards, expected 1 and 1`);
      }
      await page.fill('#ix-q', 'zzz');
      const z = await count();
      await page.screenshot({ path: join(shots, `${tag}${name}-filter-none.png`) });
      console.log(`filter "zzz": ${z.pills} pills, message ${z.none}, ${z.href}`);
      if (z.pills || z.cards || !z.none || !/\/browse\?q=zzz$/.test(z.href)) fail.push('filter "zzz": no empty message with a /browse?q=zzz link');
      await page.fill('#ix-q', 'tanya');
      await page.screenshot({ path: join(shots, `${tag}${name}-filter-tanya.png`) });
      await page.fill('#ix-q', '');
      const all = await count();
      if (all.pills !== n || all.cards !== n) fail.push('clearing the filter does not bring every pill and card back');
    }
    await ctx.close();
  }
  // Dark scheme, and the page without its script.
  for (const lang of ['en', 'he']) {
    const { ctx, page } = await open('desktop', lang, { scheme: 'dark' });
    await page.screenshot({ path: join(shots, `${tag}desktop-${lang}-dark.png`), fullPage: true });
    await ctx.close();
  }
  {
    const { ctx, page } = await open('phone', 'en', { js: false });
    // Without the script every pill shows, and every card is in a group that opens without it.
    const r = await page.evaluate(() => ({ input: !!document.querySelector('#ix-q'), pills: [...document.querySelectorAll('.ix-pill')].filter((e) => e.getBoundingClientRect().height > 0).length, cards: [...document.querySelectorAll('.ix-gd > .ix-cards .ix-card')].length }));
    console.log(`no JS: filter field ${r.input}, ${r.pills} pills, ${r.cards} cards`);
    if (r.input || r.pills !== n || r.cards !== n) fail.push('without JS: a filter field shows, or pills or cards are missing');
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 700 } });
    const page = await ctx.newPage();
    await page.goto(`${base}404.html`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: join(shots, `${tag}notfound.png`) });
    await ctx.close();
  }
  await browser.close();
  server.close();
  for (const e of errors) fail.push(e);
}
for (const f of fail) console.error(`FAIL: ${f}`);
if (fail.length) process.exit(1);
console.log('ok');
