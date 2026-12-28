/**
 * `npm run build:mini [-- --site <slug>[,<slug>]] [--dev] [--fixture | --data <dir>] [--out <dir>] [--counts]`
 *
 * Builds the collection from dist/data/v1/ into dist/mini/: the shared bundle, fonts and
 * icons under /_shared/, every site under /<slug>/, /sites.json, _headers, and with --dev
 * the module stories under /_dev/. --counts prints the select-evaluator check counts.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { Registry, RegistryEntry } from '@tlt/data/types';
import { STATS_ORIGIN, langSnippetFromConfig, statsCspHash } from '@tlt/ui/node';
import { bundleClient, bundleFrameworkOnly } from './bundle';
import { loadModel } from './data';
import { deriveCycle, deriveDays } from './derive';
import { copyFonts } from './fonts';
import { resolveName, resolveSites } from './config';
import { generateSite, loadSiteModules, readSite, write, type Built } from './generate';
import { cspHash, DATE_SCRIPT, SCHEME_SCRIPT } from './layout';
import { DEFAULT_DATA, DEFAULT_OUT, FIXTURE_DATA, NODE_MODULES, SITES_DIR } from './paths';
import { select } from './select';
import { buildStories } from './stories';
import { FOLLOW_INDEX, followIndex } from './texts';

const BUDGET_JS_GZ = 120 * 1024;
// 25 KB plus the 1.5 KB the section components (DESIGN C1–C9) may add to framework.css; lowered to
// 22 KB on 2026-12-14 when the build began stripping CSS comments (they were about 6 KB gzip of it).
const BUDGET_CSS_GZ = 22 * 1024;
const MAX_FILES = 20000;
/** Largest HTML page; modules page their lists at 200 rows and util.PAGE_BYTES of row HTML to stay under it. */
const MAX_PAGE = 450 * 1024;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (n: string) => process.argv.includes(n);

function countFiles(dir: string): number {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? countFiles(join(dir, e.name)) : 1;
  return n;
}

const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

async function main(): Promise<void> {
  const t0 = Date.now();
  const data = resolve(arg('--data') ?? (has('--fixture') ? FIXTURE_DATA : DEFAULT_DATA));
  const out = resolve(arg('--out') ?? DEFAULT_OUT);
  if (!existsSync(join(data, 'manifest.json'))) throw new Error(`${data}/manifest.json not found: run npm run build:data first, or pass --fixture to read packages/data/fixtures/v1`);
  const model = loadModel(data);
  const env = { cycle: deriveCycle(model) };

  if (has('--counts')) {
    const n = (s: object) => select(model.rows, s as never, env).length;
    const checks: [string, object, number][] = [
      ['Tanya has(work,"work:tanya")', { has: ['work', 'work:tanya'] }, 5242],
      ['daily genre has(genre,"genre:daily")', { has: ['genre', 'genre:daily'] }, 2898],
      ['speaker(87)', { speaker: 87 }, 5629],
      ['stories has(genre,"genre:story")', { has: ['genre', 'genre:story'] }, 742],
      ['occasion(cal)', { occasion: '*' }, 10158],
    ];
    console.log(`data: ${data} (build ${model.manifest.build}, ${model.rows.length} rows)`);
    for (const [label, e, want] of checks) {
      const got = n(e);
      console.log(`${got === want ? 'ok  ' : 'DIFF'} ${label}: ${got} (spec ${want})`);
    }
    return;
  }

  const only = arg('--site')?.split(',').filter(Boolean);
  const all = readdirSync(SITES_DIR).filter((d) => existsSync(join(SITES_DIR, d, 'site.json')));
  // `_index` is the root index (no site.json): `--site _index` runs only its build step below.
  const slugs = only ? only.filter((d) => d !== '_index') : all.filter((d) => !d.startsWith('_'));
  for (const s of slugs) if (!all.includes(s)) throw new Error(`no site folder sites/${s}/ with a site.json`);
  if (!only && existsSync(out)) rmSync(out, { recursive: true });
  for (const s of slugs) rmSync(join(out, s), { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // Shared assets.
  const js = await bundleClient();
  write(join(out, '_shared', js.name), js.code);
  for (const c of js.chunks) write(join(out, '_shared', c.name), c.code);
  const iconDir = join(NODE_MODULES, '@tlt/ui/icons');
  for (const f of readdirSync(iconDir)) if (f.endsWith('.svg')) write(join(out, '_shared/icons', f), readFileSync(join(iconDir, f)));
  const days = deriveDays(model);
  write(join(out, '_shared', 'luach.json'), JSON.stringify({ build: model.manifest.build, days }));
  const lang = langSnippetFromConfig();

  const built: Built[] = [];
  const opts = { model, env, days, out, js: js.name, langSnippet: lang.snippet };
  for (const s of slugs) {
    const dir = join(SITES_DIR, s);
    // `name_from: "speaker"`: the name (header, titles and the registry entry below) is the speaker record's.
    // His own websites, for the hero and the footer, are the record's too.
    const speaker = (id: number) => model.speakers.get(id);
    const site = resolveSites(resolveName(readSite(dir), speaker), speaker);
    if (site.slug !== s) throw new Error(`sites/${s}/site.json: slug is "${site.slug}"`);
    const b = generateSite(site, dir, { ...opts, siteModules: await loadSiteModules(site, dir) });
    built.push(b);
    copyFonts(b.fontFiles, join(out, '_shared'));
  }

  let storyEmpty: string[] = [];
  if (has('--dev')) {
    // Stories always render the fixture (small, stable, every edge case), whatever --data is.
    const fx = data === FIXTURE_DATA ? model : loadModel(FIXTURE_DATA);
    const fxEnv = fx === model ? env : { cycle: deriveCycle(fx) };
    const st = buildStories({ ...opts, model: fx, env: fxEnv, days: fx === model ? days : deriveDays(fx) });
    storyEmpty = st.empty;
    copyFonts(st.fonts, join(out, '_shared'));
  }

  // Registry (merged with the entries already there when only some sites were built).
  const regFile = join(out, 'sites.json');
  const prevReg = only && existsSync(regFile) ? (JSON.parse(readFileSync(regFile, 'utf8')) as Registry & { rotate_rule?: unknown }) : null;
  const prev: RegistryEntry[] = prevReg?.sites ?? [];
  const entries = new Map(prev.map((e) => [e.slug, e]));
  for (const b of built) {
    if (b.site.slug.startsWith('_')) continue;
    const e: RegistryEntry = {
      slug: b.site.slug, name: b.site.name, short_name: b.site.short_name ?? b.site.name, tagline: b.site.tagline, group: b.site.group,
      recordings: b.selection, hours: b.hours, card: b.card, featured: b.site.featured ?? null, ui_langs: b.site.ui_langs,
      ...(b.site.rotate ? { rotate: b.site.rotate } : {}),
      ...(b.site.aka?.length ? { aka: b.site.aka } : {}),
      ...(b.speakerPages.length ? { speaker_pages: b.speakerPages } : {}),
    };
    entries.set(e.slug, e);
  }
  const registry: Registry = { schema: 1, build: model.manifest.build, sites: [...entries.values()].sort((a, b) => a.slug.localeCompare(b.slug)) };
  // A partial build keeps the index's calendar rule (`rotate_rule`) until the index runs again.
  write(regFile, JSON.stringify(prevReg?.rotate_rule !== undefined ? { ...registry, rotate_rule: prevReg.rotate_rule } : registry, null, 1));

  // The root index (sites/_index/build.ts, MF2) runs last: it writes `/`, `/404.html` and adds the
  // calendar slot's `rotate_rule` to sites.json. Skipped when building only some sites (`--site`),
  // unless `_index` is among them; `--no-index` skips it.
  const indexBuild = join(SITES_DIR, '_index', 'build.ts');
  const wantIndex = !has('--no-index') && existsSync(indexBuild) && (!only || only.includes('_index'));

  if (wantIndex) {
    const ix = (await import(pathToFileURL(indexBuild).href)) as { buildIndex: (o: { out?: string; data?: string }) => Promise<{ cards: number; warnings: string[] }> };
    const r = await ix.buildIndex({ out, data });
    for (const w of r.warnings) console.log(`  _index warning: ${w}`);
    console.log(`_index: ${r.cards} cards`);
  }

  // Root placeholder until sites/_index (MF2) exists.
  if (!existsSync(join(SITES_DIR, '_index')) && !existsSync(join(out, 'index.html'))) {
    write(join(out, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${model.site.sites.mini.name.en}</title></head><body><h1>${model.site.sites.mini.name.en}</h1><ul>${registry.sites.map((s) => `<li><a href="/${s.slug}/">${s.name.en}</a></li>`).join('')}</ul>${has('--dev') ? '<p><a href="/_dev/">Module stories</a></p>' : ''}</body></html>`);
    write(join(out, '404.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Not found</title></head><body><h1>Not found</h1><p><a href="/">All collections</a></p></body></html>');
  }

  if (model.follow?.size) write(join(out, FOLLOW_INDEX), JSON.stringify(followIndex(model)));

  // _headers: caching, explore's reading of the index of the text pages, and the CSP (media hosts from the play URLs actually written).
  const media = new Set<string>();
  for (const r of model.rows) for (const p of [r.play, ...r.alts]) if (p) media.add(new URL(p.url).origin);
  const csp = [
    "default-src 'self'",
    `script-src 'self' '${lang.hash.replace(/^'|'$/g, '')}' ${cspHash(SCHEME_SCRIPT)} ${cspHash(DATE_SCRIPT)} ${statsCspHash()} ${STATS_ORIGIN}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${STATS_ORIGIN}${model.notes.size ? ` https://${model.site.sites.explore.host}` : ''}${model.follow?.size ? ` https://${model.site.texts.host}` : ''}`,
    `media-src ${[...media].sort().join(' ') || "'none'"}`,
    "frame-src 'self'",
  ].join('; ');
  write(join(out, '_headers'), `/_shared/ms.*\n  Cache-Control: public, max-age=31536000, immutable\n/_shared/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/:site/_/theme.*\n  Cache-Control: public, max-age=31536000, immutable\n/:site/_/data/*\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400\n${FOLLOW_INDEX}\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400\n  Access-Control-Allow-Origin: https://${model.site.sites.explore.host}\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: ${csp}\n`);

  // Report and budgets.
  const jsGz = gzipSync(js.code, { level: 9 }).length;
  const fwOnly = await bundleFrameworkOnly();
  const problems: string[] = [];
  console.log(`shared bundle /_shared/${js.name}: ${kb(js.code.length)}, ${kb(jsGz)} gzip (framework alone ${kb(fwOnly)} min; budget ${kb(BUDGET_JS_GZ)} gzip)`);
  if (jsGz > BUDGET_JS_GZ) problems.push(`shared bundle ${kb(jsGz)} gzip is over ${kb(BUDGET_JS_GZ)}`);
  for (const b of built) {
    const css = readFileSync(join(out, b.site.slug, '_', readdirSync(join(out, b.site.slug, '_')).find((f) => f.startsWith('theme.')) as string));
    const cssGz = gzipSync(css, { level: 9 }).length;
    if (cssGz > BUDGET_CSS_GZ) problems.push(`${b.site.slug}: CSS ${kb(cssGz)} gzip is over ${kb(BUDGET_CSS_GZ)}`);
    const size = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
    console.log(`${b.site.slug}: selection ${b.selection} recordings, ${b.hours} h; ${b.pages} pages; CSS ${kb(cssGz)} gzip; ${(size(join(out, b.site.slug)) / 1048576).toFixed(1)} MB`);
    for (const w of b.warnings) console.log(`  warning: ${w}`);
    const big = b.files.filter((f) => f.endsWith('.html')).map((f) => [f, statSync(f).size] as const).filter(([, n]) => n > MAX_PAGE).sort((x, y) => y[1] - x[1]);
    if (big.length) {
      problems.push(`${b.site.slug}: ${big.length} pages over ${kb(MAX_PAGE)} (narrow the route or outline the list: framework/modules/outline.ts)`);
      for (const [f, n] of big.slice(0, 10)) console.log(`  big: ${f.slice(out.length)} ${kb(n)}`);
    }
  }
  if (storyEmpty.length) {
    problems.push(`bare stories have ${storyEmpty.length} empty blocks`);
    for (const e of storyEmpty.slice(0, 20)) console.log(`  empty: ${e}`);
  }
  const files = countFiles(out);
  console.log(`dist/mini: ${files} files (limit ${MAX_FILES}); ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (files > MAX_FILES) problems.push(`${files} files is over ${MAX_FILES}`);
  if (problems.length) {
    for (const p of problems) console.error(`FAIL: ${p}`);
    process.exit(1);
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  if (process.env['MS_DEBUG'] && e instanceof Error) console.error(e.stack);
  process.exit(1);
});
