/**
 * `npm run build:home`: writes `dist/home/` (the landing page Worker's assets) and
 * `apps/home/wrangler.json` (generated, so the host comes from config/site.json only).
 *
 *   tsx src/build.ts [--fixture] [--data <dir>] [--registry <sites.json>] [--out <dir>]
 *
 * Defaults: data `dist/data/v1/`, registry `dist/mini/sites.json` (the mini-site build runs
 * first), out `dist/home/`. `--fixture` reads `packages/data/fixtures/v1/` and
 * `packages/data/fixtures/mini/sites.json` instead.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { loadModel, type PageModel } from './model';
import { renderAbout, renderAi, renderDownload, renderIndex, renderNotFound, renderSupport, type Assets } from './render';
import { cardFamilies, cardFonts } from './card-fonts';
import { bundleScript, cspHash, fontFiles, langSnippet, langSwitchHtml, pageCss, type FontAsset } from './ui';
import { STATS_ORIGIN, STATS_SNIPPET } from '@tlt/ui/stats';

export const HOME_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SITES_ROOT = resolve(HOME_ROOT, '../..');

/** Budget of the index page: HTML with its inline CSS and scripts, gzip (build-plan.md H1). */
export const PAGE_BUDGET_GZIP = 60 * 1024;

/** Follows the colour scheme of the system (Web Awesome's `wa-dark` class), before first paint. */
export const SCHEME_SNIPPET =
  "(function(m,c){function f(){c.toggle('wa-dark',m.matches)}f();m.addEventListener('change',f)})" +
  "(matchMedia('(prefers-color-scheme: dark)'),document.documentElement.classList)";

/** Marks the page when it is open inside one of our own apps, where the offer of the phone app is hidden: a store link doesn't open there. */
export const APP_SNIPPET =
  'if("TLTFamily"in window||/TorahLearningTools(Android|Family)\\//.test(navigator.userAgent))document.documentElement.classList.add("in-app")';

export interface BuildOptions {
  data: string;
  registry: string;
  out: string;
  config: string;
  /** Where wrangler.json is written; null to skip. */
  wrangler: string | null;
}

export interface BuildResult {
  model: PageModel;
  files: Record<string, number>;
  indexGzip: number;
}

function hash8(b: Buffer | string): string {
  return createHash('sha256').update(b).digest('hex').slice(0, 8);
}

function write(out: string, rel: string, body: string | Buffer, files: Record<string, number>): void {
  const p = join(out, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, body);
  files[rel] = Buffer.byteLength(body);
}

export async function buildHome(o: BuildOptions): Promise<BuildResult> {
  const model = loadModel({ data: o.data, registry: o.registry, config: o.config });
  const files: Record<string, number> = {};
  rmSync(o.out, { recursive: true, force: true });
  mkdirSync(o.out, { recursive: true });

  // Fonts, with content hashes in their names so /assets/* can be immutable.
  const fonts: FontAsset[] = fontFiles().map((f) => {
    const b = readFileSync(f.from);
    const name = basename(f.file, '.woff2') + '.' + hash8(b) + '.woff2';
    write(o.out, `assets/fonts/${name}`, b, files);
    return { family: f.family, from: f.from, path: `/assets/fonts/${name}`, range: f.range };
  });

  const policy = model.config.ui;
  const lang = langSnippet(policy);
  const cards = [...model.featured, model.rotate.otherwise, model.rotate.beforeYomTov].filter((x) => x !== null);
  // The fonts the cards name (card-fonts.ts); a family not self-hosted falls back to the card's generic one.
  const cf = cardFonts(cardFamilies(cards), join(SITES_ROOT, 'minisites/shared/fonts/fonts.json'), new Set(fonts.map((f) => f.family)));
  for (const f of cf.fonts) {
    const b = readFileSync(f.from);
    const name = basename(f.file, '.woff2') + '.' + hash8(b) + '.woff2';
    write(o.out, `assets/fonts/${name}`, b, files);
    fonts.push({ family: f.family, from: f.from, path: `/assets/fonts/${name}`, range: f.range });
  }
  if (cf.missing.length) console.log(`@tlt/home: card fonts not self-hosted, generic fallback: ${cf.missing.join(', ')}`);
  const css = await pageCss(cards, readFileSync(join(HOME_ROOT, 'src/landing.css'), 'utf8'), fonts);
  const todayScript = await bundleScript(join(HOME_ROOT, 'src/client/today.ts'));
  const downloadScript = await bundleScript(join(HOME_ROOT, 'src/client/download.ts'));

  const og = readFileSync(join(HOME_ROOT, 'static/og.jpg'));
  const ogPath = `/assets/og.${hash8(og)}.jpg`;
  write(o.out, ogPath.slice(1), og, files);
  const icon = readFileSync(join(HOME_ROOT, 'static/app-icon.webp'));
  const iconPath = `/assets/app-icon.${hash8(icon)}.webp`;
  write(o.out, iconPath.slice(1), icon, files);
  write(o.out, 'favicon.svg', readFileSync(join(HOME_ROOT, 'static/favicon.svg')), files);

  const assets: Assets = {
    css,
    headScripts: [lang, SCHEME_SNIPPET, APP_SNIPPET, STATS_SNIPPET],
    todayScript,
    downloadScript,
    langSwitch: langSwitchHtml(policy.query_param),
    appIcon: iconPath,
    ogImage: ogPath,
  };
  const index = renderIndex(model, assets);
  write(o.out, 'index.html', index, files);
  write(o.out, 'about.html', renderAbout(model, assets), files);
  write(o.out, 'ai.html', renderAi(model, assets), files);
  write(o.out, 'download.html', renderDownload(model, assets), files);
  write(o.out, 'support.html', renderSupport(model, assets), files);
  write(o.out, '404.html', renderNotFound(model, assets), files);

  for (const mo of model.months) write(o.out, `data/today/${mo.m}.json`, JSON.stringify(mo) + '\n', files);
  write(o.out, 'data/v1/manifest.json', readFileSync(join(o.data, 'manifest.json')), files);

  const host = model.config.sites.home.host;
  const archive = model.config.sites.archive.host;
  const audio = model.config.audio_host;
  const scripts = [lang, SCHEME_SNIPPET, APP_SNIPPET, STATS_SNIPPET, todayScript, downloadScript].map(cspHash).join(' ');
  write(
    o.out,
    '_headers',
    [
      '/assets/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '/data/*',
      '  Cache-Control: public, max-age=300, stale-while-revalidate=86400',
      '/*',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
      '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
      `  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' ${scripts} ${STATS_ORIGIN}; connect-src 'self' https://${audio} ${STATS_ORIGIN}; form-action https://${archive}; base-uri 'none'; frame-ancestors 'none'; object-src 'none'`,
      '',
    ].join('\n'),
    files,
  );
  write(o.out, 'robots.txt', `User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap.xml\n`, files);
  write(
    o.out,
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `<url><loc>https://${host}/</loc></url>\n<url><loc>https://${host}/about</loc></url>\n<url><loc>https://${host}/ai</loc></url>\n<url><loc>https://${host}/download</loc></url>\n<url><loc>https://${host}/support</loc></url>\n</urlset>\n`,
    files,
  );

  if (o.wrangler) {
    const cfg = {
      $schema: relative(dirname(o.wrangler), join(SITES_ROOT, 'node_modules/wrangler/config-schema.json')),
      name: model.config.sites.home.worker,
      compatibility_date: '2026-12-01',
      assets: {
        directory: relative(dirname(o.wrangler), o.out),
        html_handling: 'drop-trailing-slash',
        not_found_handling: '404-page',
      },
      routes: [host, ...model.config.sites.home.aliases].map((pattern) => ({ pattern, custom_domain: true })),
    };
    writeFileSync(o.wrangler, JSON.stringify(cfg, null, 2) + '\n');
  }

  const indexGzip = gzipSync(index, { level: 9 }).length;
  if (indexGzip > PAGE_BUDGET_GZIP) throw new Error(`@tlt/home: index.html is ${indexGzip} bytes gzip, over the ${PAGE_BUDGET_GZIP} budget`);
  return { model, files, indexGzip };
}

function arg(args: string[], name: string): string | null {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : null;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fixture = args.includes('--fixture');
  const data = resolve(arg(args, '--data') ?? join(SITES_ROOT, fixture ? 'packages/data/fixtures/v1' : 'dist/data/v1'));
  const registry = resolve(
    arg(args, '--registry') ?? join(SITES_ROOT, fixture ? 'packages/data/fixtures/mini/sites.json' : 'dist/mini/sites.json'),
  );
  if (!existsSync(join(data, 'manifest.json'))) throw new Error(`@tlt/home: no manifest.json in ${data} (run npm run build:data)`);
  if (!existsSync(registry)) throw new Error(`@tlt/home: no mini-site registry at ${registry} (run npm run build:mini, or pass --registry or --fixture)`);
  const out = resolve(arg(args, '--out') ?? join(SITES_ROOT, 'dist/home'));
  const r = await buildHome({ data, registry, out, config: join(SITES_ROOT, 'config/site.json'), wrangler: join(HOME_ROOT, 'wrangler.json') });
  const total = Object.values(r.files).reduce((a, b) => a + b, 0);
  console.log(
    `@tlt/home: ${Object.keys(r.files).length} files, ${(total / 1024).toFixed(0)} KB in ${relative(process.cwd(), out) || '.'}; ` +
      `index.html ${(r.files['index.html']! / 1024).toFixed(1)} KB, ${(r.indexGzip / 1024).toFixed(1)} KB gzip; ` +
      `${r.model.featured.length} featured + calendar card; data build ${r.model.build}`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
