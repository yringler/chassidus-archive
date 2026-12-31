/**
 * The archive build driver (`npm run build:archive`): loads the model, builds the assets,
 * discovers the page modules in `src/pages/`, renders every route to `dist/archive/`, and
 * writes the sitemap, robots.txt and `_headers`, then copies `dist/data/v1/` to `data/v1/`.
 *
 *   tsx src/build/build.ts [--data <v1 dir>] [--out <dir>] [--registry <sites.json>] [--only a,b] [--validate <n>] [--no-data-copy]
 *
 * `--registry`: the collection's registry (default `dist/mini/sites.json`, so `npm run build` builds the
 * collection first); a speaker page links to the collection pages dedicated to him (`speaker_pages`).
 * Without the file the archive builds with no collection links and says so.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IN_APP_SNIPPET, STATS_SNIPPET } from '@tlt/ui/stats';
import type { PageModule, Route, Model } from './contract';
import { ROUTE_PATH } from './contract';
import { createCtx } from './ctx';
import { loadModel } from './model';
import { contentHash, fileHash, loadUi } from './ui';
import { writeAppLinks } from './app-links';
import { writeSitemap, writeHeaders } from './site-files';
import { validateSample } from './validate';
import { folderIndex, missingFolders, planFolders, readBuilt, redirectStub, type Built } from './folders';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '../..');
const SITES = resolve(APP, '../..');

interface Args {
  data: string;
  out: string;
  only: string[] | null;
  validate: number;
  copyData: boolean;
  registry: string;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { data: join(SITES, 'dist/data/v1'), out: join(SITES, 'dist/archive'), only: null, validate: 0, copyData: true, registry: join(SITES, 'dist/mini/sites.json') };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => {
      const x = argv[++i];
      if (x === undefined) throw new Error(`${k} needs a value`);
      return x;
    };
    if (k === '--data') a.data = resolve(v());
    else if (k === '--out') a.out = resolve(v());
    else if (k === '--only') a.only = v().split(',').filter(Boolean);
    else if (k === '--validate') a.validate = Number(v());
    else if (k === '--no-data-copy') a.copyData = false;
    else if (k === '--registry') a.registry = resolve(v());
    else throw new Error(`unknown argument ${k}`);
  }
  return a;
}

/** `/` → `index.html`, `/r/5411` → `r/5411.html`. */
export function routeFile(path: string): string {
  return path === '/' ? 'index.html' : `${path.slice(1)}.html`;
}

const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="#3f3d8f"/>' +
  '<path d="M9 8h14v3H12.5v4H21v3h-8.5v6H9z" fill="#fbf9f4"/></svg>';

/** wrangler.jsonc must name the Worker and Custom Domain that config/site.json gives (stack.md#wrangler). */
function checkWrangler(model: Model): void {
  const raw = readFileSync(join(APP, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const w = JSON.parse(raw) as { name: string; routes?: { pattern: string; custom_domain?: boolean }[] };
  const a = model.site.sites.archive;
  const hosts = [a.host, ...a.aliases].sort();
  const routes = (w.routes ?? []).filter((r) => r.custom_domain).map((r) => r.pattern).sort();
  if (w.name !== a.worker || JSON.stringify(routes) !== JSON.stringify(hosts) || (w.routes ?? []).some((r) => !r.custom_domain))
    throw new Error(`wrangler.jsonc (${w.name}: ${routes.join(', ')}) does not match config/site.json (${a.worker}: ${hosts.join(', ')}) as Custom Domains`);
}

export async function buildArchive(args: Args): Promise<void> {
  const t0 = performance.now();
  const lap = (() => {
    let t = t0;
    return (what: string) => {
      const now = performance.now();
      console.log(`archive: ${what} ${((now - t) / 1000).toFixed(2)} s`);
      t = now;
    };
  })();

  // 1. Model
  const model: Model = loadModel(args.data, join(SITES, 'config'), args.registry);
  checkWrangler(model);
  if (!existsSync(args.registry)) console.log(`archive: no collection registry at ${args.registry}: speaker pages get no collection links (run npm run build:mini first)`);
  else {
    const reg = JSON.parse(readFileSync(args.registry, 'utf8')) as { build?: string };
    if (reg.build !== model.manifest.build) console.log(`archive: warning: the collection registry is of build ${reg.build}, the data of ${model.manifest.build}`);
  }
  lap(`model loaded (${model.rows.length} recordings, build ${model.manifest.build})`);

  // 2. Assets
  rmSync(args.out, { recursive: true, force: true });
  const assetsDir = join(args.out, 'assets');
  mkdirSync(assetsDir, { recursive: true });
  const urls = new Map<string, string>();
  const put = (name: string, data: string | Buffer, sub = ''): void => {
    const dot = name.lastIndexOf('.');
    const file = `${name.slice(0, dot)}.${contentHash(data)}${name.slice(dot)}`;
    mkdirSync(join(assetsDir, sub), { recursive: true });
    writeFileSync(join(assetsDir, sub, file), data);
    urls.set(name, `/assets/${sub ? sub + '/' : ''}${file}`);
  };
  let fontBase = '/assets/fonts';
  const ui = await loadUi(model.site.ui, (fonts) => (fontBase = `/assets/fonts-${fileHash(fonts.map((f) => f.from))}`));
  if (ui.fonts.length) {
    const dir = join(args.out, fontBase.slice(1));
    mkdirSync(dir, { recursive: true });
    for (const f of ui.fonts) cpSync(f.from, join(dir, f.file));
  }
  cpSync(ui.iconDir, join(assetsDir, 'ui/icons'), { recursive: true });
  put('archive.css', ui.css + '\n' + readFileSync(join(HERE, 'page.css'), 'utf8'));
  put('player.js', ui.player, 'js');
  // Imported by player.js as ./<name> inside the family app only; the names already carry a content hash.
  for (const c of ui.playerChunks) writeFileSync(join(assetsDir, 'js', c.name), c.text);
  put('favicon.svg', FAVICON);
  // The language snippet as a tiny render-blocking classic script (immutable, cached): no flash
  // of the wrong direction, and 0.5 KB less in every page than inlining it. The page-view snippet
  // (@tlt/ui/stats) rides along: it only adds the stats tracker after the page has loaded. So does the mark of
  // our own apps, where page.css hides `.app-hide`.
  put('lang.js', ui.snippet + ';\n' + IN_APP_SNIPPET + ';\n' + STATS_SNIPPET + '\n');
  // A3's client scripts, through its documented entry (src/client/build.ts: buildClient).
  const clientBuild = join(APP, 'src/client/build.ts');
  if (existsSync(clientBuild)) {
    const { buildClient } = (await import(pathToFileURL(clientBuild).href)) as {
      buildClient(o: { outdir: string; publicPath?: string }): Promise<{ files: Record<string, string> }>;
    };
    const c = await buildClient({ outdir: join(assetsDir, 'js'), publicPath: '/assets/js/' });
    for (const [k, v] of Object.entries(c.files)) urls.set(k, v);
  }
  const ctx = createCtx(model, { urls, snippet: ui.snippet, htmlClass: ui.htmlClass, icon: ui.icon, langSwitch: ui.langSwitch });
  lap(`assets (${[...urls.keys()].join(', ')})`);

  // 3. Page modules
  const pagesDir = join(APP, 'src/pages');
  const files = readdirSync(pagesDir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.endsWith('.test.ts'))
    .sort();
  const modules: { name: string; mod: PageModule }[] = [];
  for (const f of files) {
    const name = f.replace(/\.ts$/, '');
    if (args.only && !args.only.includes(name)) continue;
    const m = (await import(pathToFileURL(join(pagesDir, f)).href)) as { default?: PageModule };
    if (!m.default || typeof m.default.routes !== 'function' || typeof m.default.render !== 'function')
      throw new Error(`src/pages/${f} does not default-export { routes, render }`);
    modules.push({ name, mod: m.default });
  }
  const all: { route: Route; mod: PageModule; name: string }[] = [];
  const seen = new Map<string, string>();
  for (const { name, mod } of modules) {
    for (const route of mod.routes(model)) {
      if (!ROUTE_PATH.test(route.path)) throw new Error(`${name}: bad route path ${JSON.stringify(route.path)}`);
      const prev = seen.get(route.path);
      if (prev) throw new Error(`route ${route.path} from both ${prev} and ${name}`);
      seen.set(route.path, name);
      all.push({ route, mod, name });
    }
  }
  lap(`routes (${all.length} from ${modules.length} modules)`);

  // Folders with no page (R8): plan them now, read what they need from the pages as they render.
  const missing = args.only ? new Map<string, string[]>() : missingFolders(all.map((x) => x.route.path));
  const plan = new Map(planFolders(all.map((x) => x.route.path), missing).map((f) => [f.path, f]));
  const needed = new Set<string>();
  for (const [f, kids] of missing) {
    const segs = f.split('/').filter(Boolean);
    for (let i = 1; i <= segs.length; i++) needed.add('/' + segs.slice(0, i).join('/'));
    for (const k of kids) needed.add(k).add(k.replace(/\/s\//, '/w/'));
    const to = plan.get(f)?.to;
    if (to) needed.add(to);
  }
  const built = new Map<string, Built>();

  // 4. Render
  const perModule = new Map<string, number>();
  const dirs = new Set<string>();
  let bytes = 0;
  for (const { route, mod, name } of all) {
    let html: string;
    try {
      html = mod.render(route, model, ctx);
    } catch (e) {
      throw new Error(`${name}: rendering ${route.path} failed: ${(e as Error).stack ?? String(e)}`);
    }
    const file = join(args.out, routeFile(route.path));
    const d = dirname(file);
    if (!dirs.has(d)) {
      mkdirSync(d, { recursive: true });
      dirs.add(d);
    }
    writeFileSync(file, html);
    bytes += Buffer.byteLength(html);
    perModule.set(name, (perModule.get(name) ?? 0) + 1);
    if (needed.has(route.path)) built.set(route.path, readBuilt(html));
  }
  let folderPages = 0;
  let folderStubs = 0;
  for (const [path, f] of plan) {
    const html = f.to ? redirectStub(ctx, f.to) : folderIndex(ctx, path, missing.get(path)!, built, plan, missing);
    const file = join(args.out, routeFile(path));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
    if (f.to) folderStubs++;
    else folderPages++;
  }
  // row 26: a retired series id (`series-retired.json`) redirects to the series its recordings are in now
  let retiredStubs = 0;
  for (const x of model.seriesRetired) {
    const path = `/series/${x.id}`;
    const file = join(args.out, routeFile(path));
    if (existsSync(file)) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, redirectStub(ctx, `/series/${x.to}`));
    retiredStubs++;
  }
  // a retired speaker address (`speakers-retired.json`, 2026-12-22) redirects to the page of the speaker who has him now
  let speakerStubs = 0;
  for (const x of model.speakersRetired) {
    const file = join(args.out, routeFile(x.path));
    if (existsSync(file)) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, redirectStub(ctx, x.to));
    speakerStubs++;
  }
  lap(`rendered ${all.length} pages, ${(bytes / 1e6).toFixed(1)} MB (${[...perModule].map(([k, v]) => `${k} ${v}`).join(', ')})`);
  lap(`folders: ${folderPages} index pages, ${folderStubs} redirect stubs; ${retiredStubs} retired series and ${speakerStubs} retired speaker redirects`);

  // 5. Site files
  writeSitemap(args.out, all.filter((x) => x.route.sitemap !== false).map((x) => x.route.path), ctx.abs);
  writeHeaders(args.out, model, ui.snippetHash);
  writeAppLinks(args.out);
  if (args.copyData) cpSync(args.data, join(args.out, 'data/v1'), { recursive: true });
  lap(`sitemap, _headers${args.copyData ? ', data/v1 copied' : ''}`);

  // 6. Validation sample
  if (args.validate > 0) {
    const sample = await validateSample(
      args.out,
      all.map((x) => x.route.path),
      args.validate,
    );
    lap(`validated ${sample.checked} sampled pages: ${sample.errors} errors`);
    if (sample.errors) {
      for (const m of sample.messages.slice(0, 40)) console.error(m);
      throw new Error(`html-validate: ${sample.errors} errors in ${sample.failedPages} pages`);
    }
  }
  console.log(`archive: done in ${((performance.now() - t0) / 1000).toFixed(1)} s → ${args.out}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  buildArchive(parseArgs(process.argv.slice(2))).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
