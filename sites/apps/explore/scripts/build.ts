/**
 * `npm run build:explore`: writes `sites/dist/explore/`, the shiurim-explore Worker's assets.
 *
 * 1. Vite + Svelte build of the app (index.html, hashed chunks, the worker, the @tlt/ui assets).
 * 2. The service worker `/sw.js`, with the shell's file list and its hash filled in.
 * 3. A copy of `dist/data/v1/` without `slices/` and `sources/` (data-layer.md: each Worker
 *    serves its own copy) under `/data/v1/`, but with `sources/zichronos-subjects.json` (the Stories view).
 *    The class notes `dist/notes/v1/` go to `/notes/v1/`, which the mini-sites read too (any origin).
 * 4. `_headers` (cache rules and the CSP, whose media hosts come from the data's play URLs)
 *    and `robots.txt` (only `/` is crawlable, the archive is the indexed copy; and `/a/` and `/p/`, for the previews of public answers and playlists, which say noindex).
 * 5. `apps/explore/wrangler.jsonc`, generated from config/site.json (gitignored).
 * 6. A size report, `dist/explore.sizes.json`, and the budget check (`--no-budget` skips it).
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { STATS_ORIGIN, statsCspHash } from '@tlt/ui/node';
import type { AudioIndex, SiteConfig } from '@tlt/data/types';
import { APP_ROOT, DATA_SRC, NOTES_SRC, OUT_DIR, SITES_ROOT, readSite, viteConfig } from './vite';

const t0 = Date.now();
if (!existsSync(join(DATA_SRC, 'manifest.json'))) {
  console.error(`@tlt/explore: ${relative(SITES_ROOT, DATA_SRC)} is missing; run \`npm run build:data\` (or \`-- --fixture\`) first`);
  process.exit(1);
}

// 1. The app.
const { config, ui } = await viteConfig('production');
await build(config);
const VITE_MANIFEST = join(OUT_DIR, '.vite/manifest.json');
const manifest = JSON.parse(readFileSync(VITE_MANIFEST, 'utf8')) as Record<string, Chunk>;
renameSync(VITE_MANIFEST, join(SITES_ROOT, 'dist/explore.vite-manifest.json'));
rmSync(join(OUT_DIR, '.vite'), { recursive: true, force: true });

interface Chunk {
  file: string;
  src?: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  css?: string[];
}

// 2. The service worker.
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]));
const assetFiles = files(join(OUT_DIR, 'assets')).map((f) => '/' + relative(OUT_DIR, f).split('\\').join('/'));
// Precache the shell: index.html and every JS/CSS asset (fonts and icons load on use, then cache).
const precache = ['/', ...assetFiles.filter((f) => /\.(js|css)$/.test(f))].sort();
const version = createHash('sha256').update(precache.join('\n')).update(readFileSync(join(OUT_DIR, 'index.html'))).digest('hex').slice(0, 12);
const swOut = join(SITES_ROOT, 'dist/.explore-sw');
await build({
  configFile: false,
  root: APP_ROOT,
  logLevel: 'warn',
  publicDir: false,
  define: { __PRECACHE__: JSON.stringify(precache), __VERSION__: JSON.stringify(version) },
  build: {
    outDir: swOut,
    emptyOutDir: true,
    target: 'es2022',
    lib: { entry: join(APP_ROOT, 'src/sw.ts'), formats: ['es'], fileName: () => 'sw.js' },
    reportCompressedSize: false,
  },
});
cpSync(join(swOut, 'sw.js'), join(OUT_DIR, 'sw.js'));
rmSync(swOut, { recursive: true, force: true });

// 3. Data.
const dataOut = join(OUT_DIR, 'data/v1');
cpSync(DATA_SRC, dataOut, {
  recursive: true,
  filter: (src) => {
    const rel = relative(DATA_SRC, src).split('\\').join('/');
    if (rel === 'sources' || rel === 'sources/zichronos-subjects.json') return true; // Rabbi Seligson's index (Stories)
    return !(rel === 'slices' || rel.startsWith('slices/') || rel.startsWith('sources/'));
  },
});

// The class notes, one file a recording: read by explore and, across hosts, by the mini-sites.
if (existsSync(NOTES_SRC)) cpSync(NOTES_SRC, join(OUT_DIR, 'notes/v1'), { recursive: true });

// 4. Headers and robots.
const site = readSite() as SiteConfig;
const audio = JSON.parse(readFileSync(join(DATA_SRC, 'recordings/audio.json'), 'utf8')) as AudioIndex;
const mediaHosts = [...new Set(audio.play_bases.map((b) => new URL(b).origin))].sort();
const csp = [
  "default-src 'self'",
  `media-src ${mediaHosts.length ? mediaHosts.join(' ') : "'none'"}`,
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' ${ui.hash} ${statsCspHash()} ${STATS_ORIGIN}`,
  "worker-src 'self'",
  // The collections' index of Tanya classes that can be followed in the text (src/lib/ai.svelte.ts), and the search by meaning.
  `connect-src 'self' https://${site.sites.mini.host}${site.search ? ` https://${site.search.host}` : ''} ${STATS_ORIGIN}`,
  "font-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
writeFileSync(
  join(OUT_DIR, '_headers'),
  [
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '/data/*',
    '  Cache-Control: public, max-age=300, stale-while-revalidate=86400',
    '/notes/*',
    '  Cache-Control: public, max-age=300, stale-while-revalidate=86400',
    '  Access-Control-Allow-Origin: *',
    '/sw.js',
    '  Cache-Control: no-cache',
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    `  Content-Security-Policy: ${csp}`,
    '',
  ].join('\n'),
);
writeFileSync(join(OUT_DIR, 'robots.txt'), 'User-agent: *\nAllow: /$\nAllow: /a/\nAllow: /p/\nDisallow: /\n');
// The icon: an SVG for browsers that read <link rel="icon">, and /favicon.ico for those that ask for it anyway.
for (const f of ['favicon.svg', 'favicon.ico']) cpSync(join(APP_ROOT, 'static', f), join(OUT_DIR, f));

// 5. wrangler.jsonc from config/site.json.
const ex = site.sites.explore;
const wrangler = {
  $schema: '../../node_modules/wrangler/config-schema.json',
  name: ex.worker,
  compatibility_date: '2026-12-01',
  main: 'src/shared-worker.ts',
  vars: { SEARCH_HOST: site.search?.host ?? '', HOME_HOST: site.sites.home.host, NAME_EN: site.sites.home.name.en, NAME_HE: site.sites.home.name.he },
  assets: { directory: '../../dist/explore', binding: 'ASSETS', not_found_handling: 'single-page-application', run_worker_first: ['/a/*', '/p/*'] },
  routes: [ex.host, ...ex.aliases].map((pattern) => ({ pattern, custom_domain: true })),
};
writeFileSync(
  join(APP_ROOT, 'wrangler.jsonc'),
  '// Generated by scripts/build.ts from config/site.json; do not edit (gitignored).\n' +
    '// Every host is a Workers Custom Domain (owner decision 7); the script runs for public answers and playlists only (src/shared-worker.ts).\n' +
    JSON.stringify(wrangler, null, 2) +
    '\n',
);

// 6. Sizes. Budgets: the first view's JS (shell + Today) 90 KB gzip; the shell's CSS (the @tlt/ui
// sheet and the app's own) 20 KB; each view 30 KB of JS, counting what it imports statically and
// every lazy sub-chunk it can load (Speaker's index and page), with the CSS of those chunks reported
// beside it. A chunk shared with the shell is the shell's, and so is one the shell loads itself: the AI notes element
// (<tlt-notes>), 10 KB, which comes with the first class that has notes, whatever the view. Speaker has 32 KB: its recording list carries
// the outline and the paged remainder of the pagination rule (AGENTS.md; owner decision 13).
const viewBudget = (k: string): number => (k === 'views/speaker' ? 32 : 30);
const gz = (file: string) => gzipSync(readFileSync(join(OUT_DIR, file)), { level: 9 }).length;
const entryKey = Object.keys(manifest).find((k) => manifest[k]!.isEntry && k.endsWith('index.html'))!;
const closure = (keys: string[], seen = new Set<string>()): Set<string> => {
  for (const k of keys) {
    if (seen.has(k)) continue;
    seen.add(k);
    closure(manifest[k]?.imports ?? [], seen);
  }
  return seen;
};
const shell = closure([entryKey]);
const notShell = (keys: Set<string>) => new Set([...keys].filter((c) => !shell.has(c)));
const viewKeys = Object.keys(manifest).filter((k) => /^src\/(views\/[^/]+\/index\.ts|shell\/queue-view\.ts)$/.test(k));
/**
 * A view's chunks for its heaviest route: its static closure plus the largest of the lazy chunks
 * it loads (recursively; Speaker loads either its index or its page, never both); `all` is every
 * chunk it can load.
 */
const viewClosure = (k: string, size: (keys: Set<string>) => number): { route: Set<string>; all: Set<string> } => {
  const base = closure([k]);
  const all = new Set(base);
  const branches: Set<string>[] = [];
  const lazy = (from: Set<string>): string[] => [...from].flatMap((c) => manifest[c]?.dynamicImports ?? []).filter((d) => !viewKeys.includes(d));
  for (const d of new Set(lazy(notShell(base)))) {
    const b = closure([d]);
    for (const x of lazy(b)) for (const c of closure([x])) b.add(c);
    for (const c of base) b.delete(c);
    branches.push(b);
    for (const c of b) all.add(c);
  }
  const worst = branches.sort((a, b) => size(b) - size(a))[0] ?? new Set<string>();
  return { route: new Set([...base, ...worst]), all };
};
const jsOf = (keys: Set<string>) => [...keys].map((k) => manifest[k]!.file).filter((f) => f.endsWith('.js'));
const cssOf = (keys: Set<string>) => [...new Set([...keys].flatMap((k) => manifest[k]!.css ?? []))];
const sum = (fs: string[]) => fs.reduce((a, f) => a + gz(f), 0);
const views: Record<string, number> = {};
const viewsCss: Record<string, number> = {};
const viewsAll: Record<string, number> = {};
for (const k of viewKeys) {
  const { route, all } = viewClosure(k, (x) => sum(jsOf(notShell(x))));
  const name = k.replace(/^src\//, '').replace(/\/index\.ts$|\.ts$/, '');
  views[name] = sum(jsOf(notShell(route)));
  viewsAll[name] = sum(jsOf(notShell(all)));
  viewsCss[name] = sum(cssOf(notShell(all)));
}
const todayKey = viewKeys.find((k) => k.includes('views/today/'))!;
const firstView = new Set([...shell, ...closure([todayKey])]);
const notesKey = Object.keys(manifest).find((k) => k.endsWith('/notes-element.ts'))!;
const workerFile = assetFiles.find((f) => /\/worker-[\w-]+\.js$/.test(f));
const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
// The shell's CSS: the @tlt/ui sheet (linked from index.html) and the entry chunk's own.
const shellCss = [...cssFiles.filter((f) => f.startsWith('/assets/ui/')).map((f) => f.slice(1)), ...cssOf(shell)];
const sizes = {
  build: version,
  first_view_js_gzip: sum(jsOf(firstView)),
  shell_js_gzip: sum(jsOf(shell)),
  notes_js_gzip: sum(jsOf(notShell(closure([notesKey])))),
  views_js_gzip: views,
  views_all_js_gzip: viewsAll,
  views_css_gzip: viewsCss,
  worker_js_gzip: workerFile ? gz(workerFile.slice(1)) : null,
  shell_css_gzip: sum(shellCss),
  css_gzip: cssFiles.reduce((a, f) => a + gz(f.slice(1)), 0),
  css_files: cssFiles,
  files: files(OUT_DIR).length,
  data_bytes: files(dataOut).reduce((a, f) => a + statSync(f).size, 0),
};
writeFileSync(join(SITES_ROOT, 'dist/explore.sizes.json'), JSON.stringify(sizes, null, 1) + '\n');
const kb = (n: number | null) => (n === null ? '—' : `${(n / 1024).toFixed(1)} KB`);
console.log(`@tlt/explore: dist/explore/ in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${sizes.files} files`);
console.log(
  `  first view JS ${kb(sizes.first_view_js_gzip)} gzip (budget 90 KB); shell ${kb(sizes.shell_js_gzip)}; AI notes ${kb(sizes.notes_js_gzip)} (budget 10 KB); worker ${kb(sizes.worker_js_gzip)}; ` +
    `shell CSS ${kb(sizes.shell_css_gzip)} (budget 20 KB); all CSS ${kb(sizes.css_gzip)}`,
);
for (const [k, v] of Object.entries(views))
  console.log(`  ${k} JS ${kb(v)} (budget ${viewBudget(k)} KB)${viewsAll[k] !== v ? `, ${kb(viewsAll[k]!)} with every lazy chunk` : ''}; CSS ${kb(viewsCss[k]!)}`);

const over: string[] = [];
if (sizes.first_view_js_gzip > 90 * 1024) over.push('first-view JS over 90 KB gzip');
if (sizes.notes_js_gzip > 10 * 1024) over.push('AI notes JS over 10 KB gzip');
if (sizes.shell_css_gzip > 20 * 1024) over.push('shell CSS over 20 KB gzip');
for (const [k, v] of Object.entries(views)) if (v > viewBudget(k) * 1024) over.push(`${k} over ${viewBudget(k)} KB gzip`);
if (over.length && !process.argv.includes('--no-budget')) {
  console.error('@tlt/explore: over budget: ' + over.join('; '));
  process.exit(1);
}
