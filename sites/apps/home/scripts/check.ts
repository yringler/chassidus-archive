/**
 * H1's acceptance run against a built `dist/home/` (build-plan.md H1), in a real browser:
 *
 * 1. serves the folder the way the Worker does (`drop-trailing-slash`, `404-page`, the
 *    `_headers` file, CSP included, so a blocked inline script shows up as an error);
 * 2. screenshots `/` in English and Hebrew, light and dark, desktop and phone into
 *    `apps/home/shots/` (gitignored), and records console errors;
 * 3. loads the page with JavaScript off and checks it still has its content;
 * 4. runs Lighthouse (mobile and desktop) and fails under 95 for performance or accessibility.
 *
 *   tsx scripts/check.ts [--dir dist/home] [--no-lighthouse]
 *
 * Chromium: $CHROME_PATH, else the preinstalled /opt/pw-browsers one.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { HOME_ROOT, SITES_ROOT } from '../src/build';

const CHROME = process.env['CHROME_PATH'] ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const args = process.argv.slice(2);
const di = args.indexOf('--dir');
const DIR = resolve(di >= 0 && args[di + 1] ? args[di + 1]! : join(SITES_ROOT, 'dist/home'));
const SHOTS = join(HOME_ROOT, 'shots');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
};

/** `_headers` rules: path pattern → headers. */
function readHeaders(): [RegExp, [string, string][]][] {
  const out: [RegExp, [string, string][]][] = [];
  for (const line of readFileSync(join(DIR, '_headers'), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    if (!line.startsWith(' ')) out.push([new RegExp('^' + line.trim().replace(/\*/g, '.*') + '$'), []]);
    else {
      const i = line.indexOf(':');
      out.at(-1)![1].push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
  }
  return out;
}

function serve(): Promise<{ server: Server; origin: string }> {
  const rules = readHeaders();
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const candidates = path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html'];
    let file: string | null = null;
    for (const c of candidates) {
      const f = normalize(join(DIR, c));
      if (f.startsWith(DIR) && existsSync(f) && statSync(f).isFile()) {
        file = f;
        break;
      }
    }
    const status = file ? 200 : 404;
    file ??= join(DIR, '404.html');
    for (const [re, hs] of rules) if (re.test(path)) for (const [k, v] of hs) res.setHeader(k, v);
    // The CSP's form-action names the archive host; locally that is fine, the search is not submitted.
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    // Cloudflare compresses text; do the same so Lighthouse measures the transfer it will see.
    let body = readFileSync(file);
    if (/gzip/.test(String(req.headers['accept-encoding'])) && /\.(html|json|svg|txt|xml)$/.test(file)) {
      body = gzipSync(body);
      res.setHeader('Content-Encoding', 'gzip');
    }
    res.writeHead(status);
    res.end(body);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => {
    const a = server.address();
    ok({ server, origin: `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}` });
  }));
}

async function main(): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  const { server, origin } = await serve();
  const failures: string[] = [];
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });

  for (const vp of [
    { name: 'desktop', width: 1440, height: 900, mobile: false },
    { name: 'phone', width: 390, height: 844, mobile: true },
  ]) {
    for (const scheme of ['light', 'dark'] as const) {
      for (const lang of ['en', 'he']) {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.mobile ? 2 : 1,
          isMobile: vp.mobile,
          colorScheme: scheme,
        });
        const page = await ctx.newPage();
        const errors: string[] = [];
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`${origin}/?lang=${lang}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        const st = await page.evaluate(() => ({
          ui: document.documentElement.dataset['ui'],
          dir: document.documentElement.dir,
          dark: document.documentElement.classList.contains('wa-dark'),
          today: document.getElementById('today')?.classList.contains('is-today') ?? false,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
        }));
        const tag = `${vp.name}-${lang}-${scheme}`;
        if (st.ui !== lang || st.dir !== (lang === 'he' ? 'rtl' : 'ltr')) failures.push(`${tag}: language not applied (${JSON.stringify(st)})`);
        if (st.dark !== (scheme === 'dark')) failures.push(`${tag}: colour scheme not applied`);
        if (!st.today) failures.push(`${tag}: the Today strip was not filled`);
        if (st.overflow) failures.push(`${tag}: horizontal overflow`);
        if (errors.length) failures.push(`${tag}: console errors: ${errors.join(' | ')}`);
        await page.screenshot({ path: join(SHOTS, `${tag}.png`), fullPage: true });
        await page.screenshot({ path: join(SHOTS, `${tag}-fold.png`) });
        await ctx.close();
      }
    }
  }

  // /download with JavaScript, as a Windows visitor (the big Windows button first, its steps open).
  // The release manifest is on the audio host, which this local server is not: the version line
  // and sizes stay hidden, as they do when the fetch fails. No overflow, no script errors.
  for (const lang of ['en', 'he']) {
    for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route(/chassidus\.torahlearningtools\.com/, (r) => r.abort());
      await page.goto(`${origin}/download?lang=${lang}`, { waitUntil: 'networkidle' });
      const st = await page.evaluate(() => ({
        first: document.querySelector('.dl-cell')?.getAttribute('data-platform'),
        yours: !(document.querySelector('.dl-cell[data-match] .dl-yours') as HTMLElement | null)?.hidden,
        open: (document.querySelector('details.dl-howto[data-platform="windows"]') as HTMLDetailsElement | null)?.open,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }));
      const tag = `download-${vp.name}-${lang}`;
      if (st.first !== 'windows' || !st.yours || !st.open) failures.push(`${tag}: platform not highlighted ${JSON.stringify(st)}`);
      if (st.overflow) failures.push(`${tag}: horizontal overflow`);
      if (errors.length) failures.push(`${tag}: script errors: ${errors.join(' | ')}`);
      await page.screenshot({ path: join(SHOTS, `${tag}.png`), fullPage: true });
      await ctx.close();
    }
  }

  // JavaScript off: English, the fixed Today links, the `otherwise` card, every section.
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${origin}/`);
    const r = await page.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent ?? '',
      search: !!document.querySelector('form[role=search] input[name=q]'),
      cells: [...document.querySelectorAll('#today .cell')].map((a) => (a as HTMLAnchorElement).href),
      visibleRotate: [...document.querySelectorAll('[data-rotate]')].filter((e) => !(e as HTMLElement).hidden).map((e) => e.getAttribute('data-rotate')),
      ways: document.querySelectorAll('.way').length,
    }));
    if (!r.h1 || !r.search || r.ways !== 2 || r.cells.length < 2) failures.push(`no-JS: content missing ${JSON.stringify(r)}`);
    if (r.visibleRotate.length && r.visibleRotate.join() !== 'otherwise') failures.push(`no-JS: calendar slot shows ${r.visibleRotate.join()}`);
    await page.screenshot({ path: join(SHOTS, 'nojs-desktop.png'), fullPage: true });
    for (const p of ['/about', '/ai', '/download', '/support', '/missing-page']) {
      await page.goto(origin + p);
      await page.screenshot({ path: join(SHOTS, `nojs${p.replace(/\//g, '-')}.png`), fullPage: true });
    }
    await ctx.close();
  }
  await browser.close();

  if (!args.includes('--no-lighthouse')) {
    for (const preset of ['mobile', 'desktop'] as const) {
      const out = join(HOME_ROOT, '.lighthouse', `${preset}.json`);
      mkdirSync(join(HOME_ROOT, '.lighthouse'), { recursive: true });
      // async: the server answering Lighthouse runs in this process
      await promisify(execFile)(
        join(SITES_ROOT, 'node_modules/.bin/lighthouse'),
        [
          `${origin}/`,
          '--quiet',
          '--output=json',
          `--output-path=${out}`,
          '--only-categories=performance,accessibility,best-practices,seo',
          '--chrome-flags=--headless=new --no-sandbox',
          ...(preset === 'desktop' ? ['--preset=desktop'] : []),
        ],
        { env: { ...process.env, CHROME_PATH: CHROME }, maxBuffer: 64 << 20 },
      );
      const lr = JSON.parse(readFileSync(out, 'utf8')) as {
        categories: Record<string, { score: number }>;
        audits: Record<string, { displayValue?: string; score: number | null; title: string }>;
      };
      const s = Object.fromEntries(Object.entries(lr.categories).map(([k, v]) => [k, Math.round(v.score * 100)]));
      const m = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift'].map(
        (k) => `${k.replace(/-/g, ' ')} ${lr.audits[k]?.displayValue ?? '?'}`,
      );
      console.log(`lighthouse ${preset}: ${JSON.stringify(s)}; ${m.join(', ')}`);
      for (const [k, v] of Object.entries(lr.audits)) if (v.score !== null && v.score < 0.9 && !k.startsWith('largest')) console.log(`  ${k}: ${v.title} ${v.displayValue ?? ''}`);
      for (const k of ['performance', 'accessibility']) if ((s[k] ?? 0) < 95) failures.push(`lighthouse ${preset} ${k} ${s[k]} < 95`);
    }
  }
  server.close();
  if (failures.length) {
    console.error(`FAIL\n  ${failures.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`ok; screenshots in ${SHOTS}`);
}

await main();
