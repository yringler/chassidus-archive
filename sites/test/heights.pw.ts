/**
 * Rendered heights (the design's check of the static weight model): renders, per site and page
 * family, the 3 heaviest pages by `consumable.ts`'s visible weight plus 3 random ones, at 1280×800
 * (DPR 1) in English and in Hebrew, and fails when a page is over 2,400 px, about 3 screens (owner
 * decision #16, 2026-12-18; 1,600 before), or 4,000 with `main[data-long="ordered"]`; no limit with `data-long="text"`, one continuous text (#22). Run before merging, not on every build (about 300 pages a site).
 *
 *   npm run check:heights                                     (dist/archive and dist/mini)
 *   npm run check:heights -- --only mini --mini <dir> [--per 3] [--seed 1]
 *   npm run check:heights -- --only mini --urls /moadim/,/tanya/   (just these pages, no sample)
 *
 * Documented exceptions: `test/heights.exceptions.json` maps a page (`mini /x/` or `archive /x`) to
 * its own limit, at most 2,500 px, with the reason; each is listed in `docs/checks.md`. A page over
 * its exception's limit fails like any other.
 *
 * Chromium: Playwright's own, else TLT_CHROMIUM. Each build is served from a local port with the
 * page rules of the real hosts (`/x` → `x.html`, `/x/` → `x/index.html`). Results:
 * `sites/test-results/heights.json`.
 */
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';
import { analyze, urlOf, type SiteKind } from './consumable';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'test-results/heights.json');
const LIMIT = 2400;
const LONG = 4000;
/** The most a documented exception may allow (sites/docs/checks.md). */
const EXCEPTION_MAX = 2500;
const EXCEPTIONS = join(ROOT, 'test/heights.exceptions.json');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

function args() {
  const a = process.argv.slice(2);
  const get = (k: string) => {
    const i = a.indexOf(k);
    return i >= 0 ? a[i + 1] : undefined;
  };
  const only = get('--only');
  return {
    archive: only === 'mini' ? null : resolve(get('--archive') ?? join(ROOT, 'dist/archive')),
    mini: only === 'archive' ? null : resolve(get('--mini') ?? join(ROOT, 'dist/mini')),
    per: Number(get('--per') ?? 3),
    seed: Number(get('--seed') ?? 1),
    urls: get('--urls')?.split(',').filter(Boolean),
  };
}

function serve(root: string): Promise<{ server: Server; base: string }> {
  const server = createServer((q, r) => {
    let p = decodeURIComponent((q.url ?? '/').split('?')[0]!);
    const cands = p.endsWith('/') ? [p + 'index.html'] : [p, p + '.html', p + '/index.html'];
    const f = cands.map((c) => join(root, c)).find((c) => c.startsWith(root) && existsSync(c) && statSync(c).isFile());
    if (!f) {
      r.writeHead(404);
      r.end();
      return;
    }
    r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    createReadStream(f).pipe(r);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, base: `http://127.0.0.1:${(server.address() as { port: number }).port}` })));
}

/** The pages to render: per family the heaviest `per` and `per` more picked by a seeded draw. */
function pick(kind: SiteKind, root: string, per: number, seed: number): { url: string; family: string; weight: number }[] {
  const fam = new Map<string, { url: string; family: string; weight: number }[]>();
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      if (d.isDirectory()) {
        if (!/^(assets|data|_shared|_index|search)$/.test(d.name)) walk(p);
      } else if (d.name.endsWith('.html') && !/^(404|search)\.html$/.test(d.name)) {
        const rel = relative(root, p).split('\\').join('/');
        const f = analyze(readFileSync(p, 'utf8'), kind);
        if (f.redirect || !f.weight) continue;
        const family = kind === 'archive' ? f.bodyClass : `${rel.split('/')[0]} ${f.module ?? ''}`;
        const l = fam.get(family) ?? [];
        l.push({ url: urlOf(rel), family, weight: f.weight });
        fam.set(family, l);
      }
    }
  };
  walk(root);
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out: { url: string; family: string; weight: number }[] = [];
  for (const l of fam.values()) {
    l.sort((a, b) => b.weight - a.weight);
    const top = l.slice(0, per);
    const rest = l.slice(per);
    for (let k = 0; k < per && rest.length; k++) top.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]!);
    out.push(...top);
  }
  return out;
}

async function main(): Promise<void> {
  const a = args();
  const exe = process.env['TLT_CHROMIUM'];
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  const results: { site: string; url: string; family: string; weight: number; en: number; he: number; long: string }[] = [];
  for (const [kind, dir] of [['archive', a.archive], ['mini', a.mini]] as const) {
    if (!dir) continue;
    if (!existsSync(dir)) throw new Error(`${dir} is not a built folder`);
    const pages = a.urls ? a.urls.map((url) => ({ url, family: 'listed', weight: 0 })) : pick(kind, dir, a.per, a.seed);
    const { server, base } = await serve(dir);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    for (const p of pages) {
      const h: Record<'en' | 'he', number> = { en: 0, he: 0 };
      let long = '';
      for (const lang of ['en', 'he'] as const) {
        await page.goto(`${base}${p.url}?lang=${lang}`, { waitUntil: 'load' });
        await page.waitForTimeout(150);
        [h[lang], long] = await page.evaluate(() => [document.documentElement.scrollHeight, document.querySelector<HTMLElement>('main')?.dataset['long'] ?? ''] as [number, string]);
      }
      results.push({ site: kind, ...p, ...h, long });
    }
    await ctx.close();
    server.close();
    console.log(`${kind}: rendered ${pages.length} pages`);
  }
  await browser.close();
  const ex: Record<string, { max: number; why: string }> = existsSync(EXCEPTIONS) ? JSON.parse(readFileSync(EXCEPTIONS, 'utf8')) : {};
  for (const [k, v] of Object.entries(ex)) if (!(v.max <= EXCEPTION_MAX) || !v.why) throw new Error(`${EXCEPTIONS}: ${k} needs a max of at most ${EXCEPTION_MAX} and a why`);
  const limit = (r: (typeof results)[number]) => (r.long === 'text' ? Infinity : r.long === 'ordered' ? LONG : ex[`${r.site} ${r.url}`]?.max ?? LIMIT);
  const excepted = results.filter((r) => !r.long && Math.max(r.en, r.he) > LIMIT && Math.max(r.en, r.he) <= limit(r));
  for (const r of excepted) console.log(`excepted\t${r.site}\t${r.family}\t${r.url}\t${r.en}/${r.he} px (limit ${limit(r)})`);
  const over = results.filter((r) => Math.max(r.en, r.he) > limit(r));
  for (const r of over.sort((x, y) => Math.max(y.en, y.he) - Math.max(x.en, x.he))) console.log(`over\t${r.site}\t${r.family}\t${r.url}\t${r.en}/${r.he} px (weight ${r.weight})`);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(results, null, 1) + '\n');
  console.log(`check:heights: ${results.length} pages rendered, ${over.length} over the limit, ${excepted.length} within a documented exception; ${relative(process.cwd(), OUT)}`);
  if (over.length) process.exit(1);
}

void main();
