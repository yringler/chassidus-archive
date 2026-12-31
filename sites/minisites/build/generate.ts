/**
 * The page generator: for each site, resolve `select`, expand routes into pages through
 * the modules, render them in the chrome and write dist/mini/<slug>/…/index.html, the
 * site's theme and card CSS under /<slug>/_/, its data shards under /<slug>/_/data/, the
 * Worker's today.json, and its themed 404.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { RecordingDetail, RegistryEntry, SpeakerPage, Src } from '@tlt/data/types';
import { MODULE_DEFS } from '../framework/modules/index';
import { rowsUnder } from '../framework/modules/util';
import { todayTargets } from '../framework/modules/today/index';
import { deriveDays } from './derive';
import { validateSite, type RouteConfig, type SiteJson } from './config';
import { esc, SiteCtx, type Crumb, type ModuleDef, type PageSpec } from './context';
import { compactLists, finishMain } from './sections';
import { crumbs } from '../framework/modules/util';
import { unsplitLists } from '../framework/modules/outline';
import type { Model } from './data';
import type { DayCopy } from './derive';
import { fontRegistry } from './fonts';
import { page, type Chrome } from './layout';
import { select, type EvalEnv } from './select';
import { buildTheme } from './theme';
import { STRINGS } from '../framework/shared/i18n';
import { FOLLOW_INDEX } from './texts';
import { bi } from './context';

export interface Built {
  site: SiteJson;
  pages: number;
  selection: number;
  hours: number;
  files: string[];
  fontFiles: Map<string, string>;
  card: RegistryEntry['card'];
  warnings: string[];
  cssBytes: number;
  /** The site's pages dedicated to one speaker (`RegistryEntry.speaker_pages`). */
  speakerPages: SpeakerPage[];
}

/** A page of a paged list past its first: `/…/page/2/`. */
const LATER_PAGE = /\/page\/\d+\/$/;

/**
 * The pages of a site dedicated to one speaker (`RegistryEntry.speaker_pages`), read from fields, never from
 * titles or paths' wording:
 * - the site's home, when the site is one voice (site.json `group` `voices`, one teacher each, or `rebbe`, the
 *   Rebbe's own) and one speaker holds more than half of its selected rows (Seligson's site also has
 *   zichronos.app's rows; a topic site such as sippurim, half one teller, is not his);
 * - every page a module marks: `PageSpec.speaker`, else a `speaker` route variable that is a speaker id in
 *   the data (`/teachers/:speaker/`);
 * then first pages only (no `/page/N/`), and only the shallowest page of a speaker (`/teachers/1587/`, not its
 * `/teachers/1587/torah-or/`; on a teacher's own site, only its home). Paths are the collection's (`/<slug>/…`). Sorted by speaker, then path.
 */
export function speakerPages(site: SiteJson, base: string, rows: readonly RecordingDetail[], pages: readonly PageSpec[], known: (id: number) => boolean): SpeakerPage[] {
  const out: SpeakerPage[] = [];
  const n = new Map<number, number>();
  for (const r of rows) if (r.speaker_id !== null) n.set(r.speaker_id, (n.get(r.speaker_id) ?? 0) + 1);
  const oneVoice = site.group === 'voices' || site.group === 'rebbe';
  for (const [sp, c] of n) if (oneVoice && c * 2 > rows.length && known(sp)) out.push({ speaker: sp, path: `${base}/`, title: site.name });
  const marked: [number, PageSpec][] = [];
  for (const p of pages) {
    const v = p.vars.speaker;
    const sp = p.speaker ?? (v !== undefined && /^\d+$/.test(v) ? Number(v) : null);
    if (sp !== null && known(sp) && !LATER_PAGE.test(p.path)) marked.push([sp, p]);
  }
  for (const [sp, p] of marked) {
    const path = `${base}${p.path}`;
    // Under a page already listed for this speaker (the site's home included): that page is the way in.
    const under = out.some((e) => e.speaker === sp && path.startsWith(e.path)) ||
      marked.some(([s2, q]) => s2 === sp && q.path !== p.path && p.path.startsWith(q.path));
    if (!under) out.push({ speaker: sp, path, title: p.title });
  }
  return out.sort((a, b) => a.speaker - b.speaker || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function write(file: string, data: string | Uint8Array): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}

export function hash(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 10);
}

export function readSite(dir: string): SiteJson {
  const ids = new Set(Object.keys(fontRegistry()));
  const raw = JSON.parse(readFileSync(join(dir, 'site.json'), 'utf8')) as unknown;
  return validateSite(raw, ids, join(dir, 'site.json'));
}

export interface GenOpts {
  model: Model;
  env: EvalEnv;
  days: DayCopy[];
  out: string;
  js: string;
  langSnippet: string;
  /** Override the URL base (stories). */
  base?: string;
  /** Output folder for this site (default out/<slug>). */
  siteOut?: string;
  /** The site's own modules (`site:<name>`), from loadSiteModules. */
  siteModules?: Record<string, ModuleDef>;
}

/**
 * Load a site's own modules: `site:<name>` routes resolve to `<site dir>/modules/<name>.ts`,
 * whose default export is a ModuleDef (same interface as the framework modules).
 */
export async function loadSiteModules(site: SiteJson, dir: string): Promise<Record<string, ModuleDef>> {
  const out: Record<string, ModuleDef> = {};
  for (const r of site.routes) {
    if (!r.module.startsWith('site:') || out[r.module]) continue;
    const name = r.module.slice(5);
    const file = join(dir, 'modules', `${name}.ts`);
    if (!existsSync(file)) throw new Error(`${site.slug}: ${r.module} needs ${file}`);
    const m = (await import(pathToFileURL(file).href)) as { default?: ModuleDef };
    if (!m.default || typeof m.default.pages !== 'function' || typeof m.default.render !== 'function') throw new Error(`${file}: default export is not a ModuleDef`);
    out[r.module] = m.default;
  }
  return out;
}

export function generateSite(site: SiteJson, dir: string, o: GenOpts): Built {
  const moduleFor = (name: string): ModuleDef | undefined => MODULE_DEFS[name] ?? o.siteModules?.[name];
  const { model } = o;
  const rows = select(model.rows, site.select, o.env);
  const base = o.base ?? `/${site.slug}`;
  const siteOut = o.siteOut ?? join(o.out, site.slug);
  // The luach's next occasion follows the site's own `occasion_min` (default 5, as o.days).
  const days = site.occasion_min !== undefined && site.occasion_min !== 5 && o.days.length ? deriveDays(model, site.occasion_min) : o.days;
  const ctx = new SiteCtx(site, model, rows, o.env, days, site.routes, { contentDir: join(dir, 'content'), base });
  const themeCss = existsSync(join(dir, 'theme.css')) ? readFileSync(join(dir, 'theme.css'), 'utf8') : '';
  const theme = buildTheme(site, themeCss);
  const cssName = `theme.${hash(theme.css)}.css`;
  write(join(siteOut, '_', cssName), theme.css);
  write(join(siteOut, '_', 'card.css'), theme.cardCss);
  const srcs = new Set<Src>([...rows.map((r) => r.src), ...(site.credit_sources ?? [])]);
  const chrome: Chrome = {
    site,
    config: model.site,
    css: `${base}/_/${cssName}`,
    js: `/_shared/${o.js}`,
    preload: theme.preload,
    nav: [],
    sources: (['hm', 'otzer', 'gurari', 'baras', 'zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud'] as Src[]).filter((s) => srcs.has(s)),
    base,
    langSnippet: o.langSnippet,
    progress: null,
    notes: model.notes.size ? `https://${model.site.sites.explore.host}/notes/v1/` : null,
    follow: model.follow?.size ? FOLLOW_INDEX : null,
  };
  if (site.progress) {
    // One id list per section of the work that has recordings in the selection.
    const w = ctx.subject(site.progress.work);
    if (!w) throw new Error(`${site.slug}: progress.work ${site.progress.work} is not in subjects.json`);
    const kids = (model.children.get(w.i) ?? []).map((k) => rowsUnder(ctx, rows, k.sid).map((r) => r.id)).filter((l) => l.length);
    chrome.progress = ctx.shard('progress', kids);
  }
  const files: string[] = [];
  const all: [RouteConfig, PageSpec][] = [];
  for (const route of site.routes) {
    const mod = moduleFor(route.module);
    if (!mod) throw new Error(`${site.slug}: module ${route.module} not found (a site module needs modules/<name>.ts exporting a ModuleDef as default)`);
    for (const p of mod.pages(route, ctx)) all.push([route, p]);
  }
  // A route with no page (the study guides, in a build without the private data) gets no menu item.
  const paged = new Set(all.map(([r]) => r));
  chrome.nav = site.routes.filter((r) => r.nav && paged.has(r)).map((r) => ({ href: base + r.path, label: r.nav as { he: string; en: string } }));
  chrome.alternates = ctx.alternates;
  const seen = new Set<string>();
  const byPath = new Map<string, PageSpec>();
  for (const [, p] of all) if (!byPath.has(p.path)) byPath.set(p.path, p);
  const home: Crumb = { href: `${base}/`, label: bi(site.name.en, site.name.he) };
  // Titles mix languages ("Torah Or · לשון הקודש"): each side is its own isolate.
  const label = (p: PageSpec) => p.crumb ?? (p.title.en === p.title.he
    ? `<span dir="auto">${esc(p.title.en)}</span>`
    : `<span class="ui-en" dir="auto">${esc(p.title.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(p.title.he)}</span>`);
  // The default breadcrumb: the site home, then every URL ancestor that is a page.
  const trailOf = (path: string): Crumb[] => {
    const segs = path.split('/').filter(Boolean);
    const out: Crumb[] = [home];
    for (let i = 1; i < segs.length; i++) {
      const pp = `/${segs.slice(0, i).join('/')}/`;
      const q = byPath.get(pp);
      if (q) out.push({ href: base + pp, label: label(q) });
    }
    return out;
  };
  const homeWarnings: string[] = [];
  for (const [route, p] of all) {
    if (seen.has(p.path)) throw new Error(`${site.slug}: two pages at ${p.path}`);
    seen.add(p.path);
    const mod = moduleFor(route.module) as ModuleDef;
    let main = compactLists(finishMain(ctx, mod.render(p, route, ctx)));
    if (p.path === '/' && site.speaker_sites?.length && !main.includes('ms-own-sites')) homeWarnings.push(`/${site.slug}/: the home does not show the speaker's own websites (layout.ts speakerSitesHtml)`);
    if (p.path !== '/' && !main.includes('aria-label="Breadcrumb"')) main = crumbs(ctx, p.trail ?? trailOf(p.path), label(p)) + main;
    const htmlText = page(chrome, { title: p.title, main, module: route.module, path: p.path, ...(p.long ? { long: p.long } : {}) });
    const f = join(siteOut, p.path, 'index.html');
    write(f, htmlText);
    files.push(f);
  }
  // Redirect stubs: every URL folder above a page that is not a page itself leads to site.json
  // `parents[folder]`, else to its nearest ancestor page (so trimming a URL never 404s).
  const folders = new Set<string>(Object.keys(site.parents ?? {}));
  for (const p of [...seen, ...ctx.files.keys()]) {
    const segs = p.split('/').filter(Boolean);
    if (!p.endsWith('/')) segs.pop();
    for (let i = 1; i <= segs.length; i++) folders.add(`/${segs.slice(0, i).join('/')}/`);
  }
  for (const f of [...folders].sort()) {
    if (seen.has(f) || f.startsWith('/_/')) continue;
    let to = site.parents?.[f] ?? null;
    if (!to) {
      const segs = f.split('/').filter(Boolean);
      to = '/';
      for (let i = segs.length - 1; i >= 1; i--) {
        const pp = `/${segs.slice(0, i).join('/')}/`;
        if (seen.has(pp)) {
          to = pp;
          break;
        }
      }
    }
    const tp = byPath.get(to.split('#')[0] as string);
    const href = base + to;
    const main = `<div class="ms-stub" data-stub><p>${bi(STRINGS.redirectTo[0], STRINGS.redirectTo[1])} <a href="${href}">${tp ? label(tp) : bi(site.name.en, site.name.he)}</a></p></div>`;
    const head = `<meta http-equiv="refresh" content="0; url=${href}">\n<link rel="canonical" href="${href}">\n<meta name="robots" content="noindex">\n`;
    const fi = join(siteOut, f, 'index.html');
    write(fi, page(chrome, { title: tp?.title ?? site.name, main, module: 'redirect', path: f, head }));
    files.push(fi);
  }
  for (const [name, value] of ctx.shards) write(join(siteOut, '_', 'data', name), JSON.stringify(value));
  for (const [path, content] of ctx.files) {
    if (seen.has(path)) throw new Error(`${site.slug}: ctx.file("${path}") clashes with a page`);
    const f = join(siteOut, path);
    write(f, content);
    files.push(f);
  }
  // The Worker's /<slug>/today: a path per luach day.
  const todayRoute = site.today ? site.routes.find((r) => r.path === site.today) : site.routes.find((r) => r.module === 'today' && r.path.includes(':'));
  if (todayRoute && days.length) {
    const p = todayTargets(ctx, todayRoute, seen);
    // Israel's schedule, only when it leads anywhere else (a parsha route in a week the readings differ).
    const pil = todayTargets(ctx, todayRoute, seen, { il: true });
    const il = pil.some((x, i) => x !== p[i]) ? { p_il: pil } : {};
    if (!ctx.shards.has('today.json')) write(join(siteOut, '_', 'data', 'today.json'), JSON.stringify({ from: days[0]?.d, to: days[days.length - 1]?.d, p, ...il }));
  }
  // Themed 404.
  const nf = `<div class="ms-404"><h1>${bi(STRINGS.notFound[0], STRINGS.notFound[1])}</h1><p>${bi(STRINGS.notFoundText[0], STRINGS.notFoundText[1])}</p><p><a class="ms-btn" href="${base}/">${bi(STRINGS.backHome[0], STRINGS.backHome[1])}</a></p></div>`;
  write(join(siteOut, '404.html'), page(chrome, { title: { en: STRINGS.notFound[0], he: STRINGS.notFound[1] }, main: nf, module: '404', path: '/404/' }));
  const st = ctx.stats(rows);
  const spPages = speakerPages(site, base, rows, all.map(([, p]) => p), (id) => model.speakers.has(id));
  return { speakerPages: spPages, site, pages: all.length, selection: rows.length, hours: st.h, files, fontFiles: theme.fontFiles, card: theme.card, warnings: [...theme.warnings, ...homeWarnings, ...unsplitLists(ctx).map((u) => `unsplit list (no level divides it; paged with a note): /${site.slug}${u.path} ${u.rows} rows`)], cssBytes: Buffer.byteLength(theme.css) };
}
