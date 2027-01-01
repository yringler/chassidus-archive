/**
 * MF3 collection checks (minisites/build-plan.md "MF3"), run after `npm run build`:
 *
 *   npm run check:mini                   file counts, /today redirects, contact sheet
 *   npm run check:mini -- --no-shots     without the contact sheet (no browser needed)
 *
 * 1. File counts of the four Workers' asset folders against the Workers Paid limit (100,000
 *    files per Worker version) and 25 MiB per file; the collection must stay under 20,000.
 * 2. `/today` and every `/<slug>/today` redirect, through `wrangler dev` (local only, nothing is
 *    deployed), for a set of dates chosen with @hebcal/core: inside Chanukah, an Adar I date, a
 *    double parsha, a week when Israel and the diaspora read different parshiyos (`?il=0` and
 *    `?il=1`), the day after a yom tov, the 18:00 roll-over, and the luach's edges. Every
 *    redirect must be a 302 to a page that answers 200; the Israel week must differ for the
 *    weekly sites; past the luach, the site's home page.
 * 3. The contact sheet: the 19 home pages, light and dark (`?scheme=`), side by side in
 *    `minisites/test/contact-light.png`, `contact-dark.png` and `contact-both.png` (gitignored).
 *
 * Writes `minisites/test/report.json` (gitignored) and exits 1 on any failure.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { HDate, HebrewCalendar, Sedra } from '@hebcal/core';
import { DATA_FILES, type Luach } from '@tlt/data/types';

const ROOT = resolve(import.meta.dirname, '../..'); // sites/
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'minisites/test');
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;
const noShots = process.argv.includes('--no-shots');
const failures: string[] = [];
const fail = (m: string) => { failures.push(m); console.log(`  FAIL ${m}`); };
mkdirSync(OUT, { recursive: true });

// --------------------------------------------------------------------------- 1. file counts
const LIMIT = 100_000;
const MAX_BYTES = 25 * 1024 * 1024;
function walk(dir: string, acc: { files: number; bytes: number; largest: [string, number] }): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else {
      const b = statSync(p).size;
      acc.files++;
      acc.bytes += b;
      if (b > acc.largest[1]) acc.largest = [p.slice(DIST.length + 1), b];
    }
  }
}
const workers: Record<string, { worker: string; files: number; mb: number; largest: string; largest_mib: number; limit: number }> = {};
const site = JSON.parse(readFileSync(join(ROOT, 'config/site.json'), 'utf8')) as { sites: Record<string, { worker: string }> };
console.log('1. file counts (Workers Paid: 100,000 files per Worker, 25 MiB per file)');
for (const [k, dir] of [['archive', 'archive'], ['explore', 'explore'], ['home', 'home'], ['mini', 'mini']] as const) {
  const acc = { files: 0, bytes: 0, largest: ['', 0] as [string, number] };
  walk(join(DIST, dir), acc);
  const limit = k === 'mini' ? 20_000 : LIMIT;
  workers[k] = { worker: site.sites[k]!.worker, files: acc.files, mb: +(acc.bytes / 1e6).toFixed(1), largest: acc.largest[0], largest_mib: +(acc.largest[1] / 2 ** 20).toFixed(2), limit };
  console.log(`  ${site.sites[k]!.worker.padEnd(20)} ${String(acc.files).padStart(6)} files (${((acc.files / LIMIT) * 100).toFixed(1)}% of 100,000${k === 'mini' ? '; collection cap 20,000' : ''}), ${workers[k]!.mb} MB, largest ${acc.largest[0]} ${workers[k]!.largest_mib} MiB`);
  if (acc.files >= limit) fail(`${k}: ${acc.files} files, limit ${limit}`);
  if (acc.largest[1] > MAX_BYTES) fail(`${k}: ${acc.largest[0]} is over 25 MiB`);
}

// --------------------------------------------------------------------------- 2. /today
const slugs = readdirSync(join(DIST, 'mini')).filter((d) => existsSync(join(DIST, 'mini', d, 'index.html')) && !d.startsWith('_'));
const todaySites = slugs.filter((s) => existsSync(join(DIST, 'mini', s, '_/data/today.json')));
const WEEKLY = new Set(['parsha', 'maamarim', 'likkutei-torah']);

const civil = (h: HDate): string => {
  const g = h.greg();
  return `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`;
};
const hd = (iso: string) => new HDate(new Date(`${iso}T12:00:00`));
const sedra = (h: HDate, il: boolean) => new Sedra(h.getFullYear(), il).lookup(h.onOrAfter(6));
const holidays = (h: HDate) => (HebrewCalendar.getHolidaysOnDate(h, false) ?? []).map((e) => e.render('en'));

// The luach begins at the first of the month it is built in, so every date is looked for in it.
const luachDays = (JSON.parse(readFileSync(join(DIST, 'data/v1', DATA_FILES.luach), 'utf8')) as Luach).days;
const first = luachDays[0]!.d;
const last = luachDays.at(-1)!.d;

/** The luach's first day on which `pred` holds; null when it has none (an Adar I is up to three years off). */
function find(pred: (h: HDate) => boolean): string | null {
  for (let h = hd(first); civil(h) <= last; h = h.next()) if (pred(h)) return civil(h);
  return null;
}
/** Its first `day` of `month`. */
const on = (day: number, month: string) => find((h) => h.getDate() === day && h.getMonth() === new HDate(1, month, h.getFullYear()).getMonth() && (month !== 'Adar I' || h.isLeapYear()));
/** From the fourth day on, so that the Wednesday before is in the luach too. */
const shabbos = (pred: (h: HDate) => boolean) => find((h) => h.getDay() === 6 && minus(civil(h), 3) >= first && pred(h));
const minus = (iso: string, n: number) => civil(hd(iso).subtract(n, "d"));
const doubleShabbos = shabbos((h) => sedra(h, false).parsha.length === 2);
const ilShabbos = shabbos((h) => sedra(h, false).parsha.join() !== sedra(h, true).parsha.join() && !sedra(h, false).chag);
interface Case { label: string; date: string; hour?: number; il?: boolean[] }
const CASES: Case[] = ([
  { label: 'inside Chanukah (6th day, Rosh Chodesh Teves)', date: on(30, 'Kislev') },
  { label: 'inside Chanukah (2nd day)', date: on(26, 'Kislev') },
  { label: 'Adar I (15 Adar I, Shushan Purim Katan)', date: on(15, 'Adar I') },
  { label: 'Purim (14 Adar, or Adar II)', date: find((h) => holidays(h).includes('Purim')) },
  ...(doubleShabbos ? [{ label: `week of a double parsha (${sedra(hd(doubleShabbos), false).parsha.join('-')}, Wednesday before)`, date: minus(doubleShabbos, 3) }] : []),
  ...(ilShabbos ? [{ label: `Israel and the diaspora differ (diaspora ${sedra(hd(ilShabbos), false).parsha.join('-')}, Israel ${sedra(hd(ilShabbos), true).parsha.join('-')})`, date: minus(ilShabbos, 3), il: [false, true] }] : []),
  { label: 'day after a yom tov (23 Nisan, after Acharon shel Pesach)', date: on(23, 'Nisan') },
  { label: 'day after a yom tov (8 Sivan, after Shavuos)', date: on(8, 'Sivan') },
  { label: 'Erev Pesach at 19:00 (rolls over to 15 Nisan)', date: on(14, 'Nisan'), hour: 19 },
  { label: 'Yud Shvat', date: on(10, 'Shvat') },
  { label: 'Rosh Hashana', date: on(1, 'Tishrei') },
  { label: 'last day of the luach', date: last },
  { label: 'past the luach (falls back to the home page)', date: minus(last, -5) },
] as (Omit<Case, 'date'> & { date: string | null })[]).flatMap((c) => (c.date ? [{ ...c, date: c.date }] : []));

async function waitFor(url: string, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler dev did not answer ${url}`);
}

const pageOk = new Map<string, number>();
async function status(path: string): Promise<number> {
  const p = path.split('#')[0]!;
  let s = pageOk.get(p);
  if (s === undefined) { s = (await fetch(BASE + p, { redirect: 'manual' })).status; pageOk.set(p, s); }
  return s;
}

const todayRows: { case: string; date: string; hebrew: string; parsha: string; holidays: string[]; il?: boolean; targets: Record<string, string> }[] = [];
let wd: ChildProcess | null = null;
try {
  console.log('2. /today redirects through `wrangler dev` (local)');
  // Its own process group, so the whole tree (wrangler and workerd) stops at the end.
  wd = spawn(join(ROOT, 'node_modules/.bin/wrangler'), ['dev', '--port', String(PORT), '--ip', '127.0.0.1'], { cwd: join(ROOT, 'minisites'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = '';
  wd.stdout?.on('data', (b) => { log += String(b); });
  wd.stderr?.on('data', (b) => { log += String(b); });
  await waitFor(`${BASE}/sites.json`, 90_000);
  if (/invalid header rules/i.test(log)) fail(`_headers: wrangler reports invalid rules: ${/Found \d+ invalid header rules/.exec(log)?.[0]}`);
  const nf = await fetch(`${BASE}/tanya/no-such-page/`, { redirect: 'manual' });
  if (nf.status !== 404 || !/ms-tanya/.test(await nf.text())) fail('a miss under /tanya/ is not the themed 404');

  for (const c of CASES) {
    for (const il of c.il ?? [undefined]) {
      const h = hd(c.date);
      const row = { case: c.label, date: c.date + (c.hour !== undefined ? ` ${c.hour}:00` : ''), hebrew: h.render('en'), parsha: sedra(h, il ?? false).parsha.join('-'), holidays: holidays(h), ...(il !== undefined ? { il } : {}), targets: {} as Record<string, string> };
      const q = `?date=${c.date}${c.hour !== undefined ? `&hour=${c.hour}` : ''}${il !== undefined ? `&il=${il ? 1 : 0}` : ''}`;
      for (const s of ['', ...todaySites]) {
        const path = s ? `/${s}/today` : '/today';
        const r = await fetch(BASE + path + q, { redirect: 'manual' });
        const loc = r.headers.get('location');
        if (r.status !== 302 || !loc) { fail(`${path}${q}: status ${r.status}`); continue; }
        const target = new URL(loc).pathname + new URL(loc).hash;
        row.targets[s || '(root)'] = target;
        const st = await status(target);
        if (st !== 200) fail(`${path}${q} → ${target}: ${st}`);
        if (c.date > last && target !== `/${s || 'yomi'}/`) fail(`${path}${q} past the luach → ${target}, expected the home page`);
      }
      todayRows.push(row);
    }
  }
  // Israel week: the weekly sites must send Israel elsewhere.
  const ilRows = todayRows.filter((r) => r.il !== undefined);
  for (const s of todaySites.filter((x) => WEEKLY.has(x))) {
    const [a, b] = [ilRows.find((r) => r.il === false)?.targets[s], ilRows.find((r) => r.il === true)?.targets[s]];
    if (s === 'parsha' && a === b) fail(`${s}: the Israel and diaspora targets are the same (${a}) in a week they differ`);
  }
  // Roll-over: 14 Nisan 19:00 must equal 15 Nisan noon.
  const ro = await fetch(`${BASE}/moadim/today?date=${minus(on(14, 'Nisan')!, -1)}`, { redirect: 'manual' });
  const roRow = todayRows.find((r) => r.case.startsWith('Erev Pesach'));
  if (roRow && new URL(ro.headers.get('location') ?? BASE).pathname !== roRow.targets['moadim']?.split('#')[0]) fail('18:00 roll-over: 14 Nisan 19:00 does not equal 15 Nisan');
  for (const r of todayRows) console.log(`  ${r.date}${r.il !== undefined ? (r.il ? ' IL' : ' diaspora') : ''} (${r.hebrew}; ${r.parsha}${r.holidays.length ? '; ' + r.holidays.join(', ') : ''}): ${Object.entries(r.targets).map(([k, v]) => `${k} ${v}`).join(', ')}`);

  // ------------------------------------------------------------------------- 3. contact sheet
  if (!noShots) {
    console.log('3. contact sheet (19 home pages, light and dark)');
    const { chromium } = await import('playwright');
    // Playwright's own Chromium when installed, else TLT_CHROMIUM, else the newest under
    // PLAYWRIGHT_BROWSERS_PATH (the same rule as apps/explore/playwright.config.ts; nothing is downloaded).
    let executablePath: string | undefined = process.env['TLT_CHROMIUM'];
    if (!executablePath && !existsSync(chromium.executablePath())) {
      const root = process.env['PLAYWRIGHT_BROWSERS_PATH'];
      const dir = root && existsSync(root) ? readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().pop() : undefined;
      if (root && dir && existsSync(join(root, dir, 'chrome-linux64/chrome'))) executablePath = join(root, dir, 'chrome-linux64/chrome');
    }
    const browser = await chromium.launch({ ...(executablePath && { executablePath }), args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const shots: Record<string, Record<string, string>> = {};
    const reg = JSON.parse(readFileSync(join(DIST, 'mini/sites.json'), 'utf8')) as { sites: { slug: string; name: { en: string; he: string } }[] };
    const order = reg.sites.map((s) => s.slug).filter((s) => slugs.includes(s));
    for (const s of order) {
      shots[s] = {};
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme as 'light' | 'dark' });
        await page.goto(`${BASE}/${s}/?scheme=${scheme}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        const cls = await page.evaluate(() => document.documentElement.className);
        if (!cls.includes(`wa-${scheme}`)) fail(`${s}: ?scheme=${scheme} not applied (${cls})`);
        shots[s][scheme] = (await page.screenshot({ type: 'png' })).toString('base64');
      }
    }
    const names = new Map(reg.sites.map((s) => [s.slug, s.name]));
    const sheet = async (schemes: string[], file: string, cols: number) => {
      const cells = order.flatMap((s) => schemes.map((sc) => `<figure><img src="data:image/png;base64,${shots[s]![sc]}"><figcaption>${s} · ${names.get(s)?.he ?? ''} · ${sc}</figcaption></figure>`)).join('');
      await page.setViewportSize({ width: cols * 330 + 20, height: 800 });
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:10px;background:#888;font:13px system-ui;display:grid;grid-template-columns:repeat(${cols},320px);gap:10px}figure{margin:0;background:#fff}img{width:320px;display:block}figcaption{padding:3px 6px}</style>${cells}`);
      await page.screenshot({ path: join(OUT, file), fullPage: true });
    };
    await sheet(['light'], 'contact-light.png', 6);
    await sheet(['dark'], 'contact-dark.png', 6);
    await sheet(['light', 'dark'], 'contact-both.png', 6);
    await browser.close();
    console.log(`  wrote minisites/test/contact-light.png, contact-dark.png, contact-both.png (${order.length} sites)`);
  }
} finally {
  if (wd?.pid) try { process.kill(-wd.pid, 'SIGTERM'); } catch { wd.kill('SIGTERM'); }
}

writeFileSync(join(OUT, 'report.json'), JSON.stringify({ workers, today: todayRows, failures }, null, 1) + '\n');
console.log(failures.length ? `MF3: ${failures.length} failures` : 'MF3: all checks pass');
process.exit(failures.length ? 1 : 0);
