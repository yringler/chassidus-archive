/**
 * Cross-site link check (package I1, MF3): every link from one of the four sites to another
 * (archive ↔ explore ↔ home ↔ collections, and between mini-sites inside the collection),
 * resolved against the other site's built `dist/` and its host in `config/site.json`.
 *
 *   npm run check:links            (after `npm run build`)
 *
 * What is checked:
 * - every `href`/`src` in every HTML file of `dist/archive`, `dist/home`, `dist/mini` and
 *   `dist/explore` that points at one of the four hosts other than its own (for the collection,
 *   also every root-relative or relative link that leaves the page's own mini-site);
 * - every `href` in `minisites/sites/<slug>/test/outbound.json`;
 * - explore's links to the archive, which explore builds at run time from the data
 *   (`apps/explore/src/lib/config.ts` `archiveUrl` over `Subject.path`, `Speaker.path`,
 *   `Series.path`, `/r/<id>`, `/seforim`): every such path in `dist/data/v1/` must be a file
 *   of `dist/archive`;
 * - `aids.json` (the links to texts, study guides and teachers side by side that the archive, explore and
 *   the mini-sites show): every `href` is a page of `dist/mini`, and a text's number of classes is
 *   the number of classes on that page;
 * - links into explore (a single-page app: the Worker returns the shell for any path) must
 *   match a route of `apps/explore/src/routes.ts`, name an entity that exists, and for
 *   `/browse` every query key must be one explore reads and every value must resolve
 *   (`readBrowse`), so an archive "Explore this" link opens the matching filter.
 *
 * It also fails on any link in those HTML files to a host we don't link to (`NO_LINK_HOSTS` in
 * `packages/data/src/sources.ts`): in a page's text, or in the data a page or its player carries.
 *
 * Resolution follows each Worker's `assets.html_handling`: the archive and home
 * `drop-trailing-slash` (`/r/5411` → `r/5411.html`), the collection `force-trailing-slash`
 * (`/tanya/` → `tanya/index.html`) plus its script's `/today` and `/<slug>/today` redirects.
 * Exits 1 when anything is broken. Writes a summary to `test/cross-site.report.json` (gitignored).
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NO_LINK_HOSTS, linkable } from '@tlt/data/sources';
import { FACETS } from '@tlt/data/types';
import type { Aids, Series, SiteConfig, Speaker, Subject, RecordingIndex } from '@tlt/data/types';
import { readBrowse, slugMap } from '../apps/explore/src/lib/browse';
import { ROUTES } from '../apps/explore/src/routes';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const SITE = JSON.parse(readFileSync(join(ROOT, 'config/site.json'), 'utf8')) as SiteConfig;
type Key = keyof SiteConfig['sites'];
const KEYS = Object.keys(SITE.sites) as Key[];
const DIR: Record<Key, string> = { home: 'home', archive: 'archive', explore: 'explore', mini: 'mini' };
const hostKey = new Map<string, Key>();
for (const k of KEYS) for (const h of [SITE.sites[k].host, ...SITE.sites[k].aliases]) hostKey.set(h, k);

for (const k of KEYS) if (!existsSync(join(DIST, DIR[k], 'index.html'))) {
  console.error(`dist/${DIR[k]}/index.html is missing: run \`npm run build\` first`);
  process.exit(2);
}

const data = <T>(p: string): T => JSON.parse(readFileSync(join(DIST, 'data/v1', p), 'utf8')) as T;
const subjects = data<Subject[]>('subjects.json');
const speakers = data<Speaker[]>('speakers.json');
const series = data<Series[]>('series.json');
const index = data<RecordingIndex>('recordings/index.json');
const look = slugMap(subjects);
const TREE = new Set(['rebbe', 'work', 'section', 'piece']);
const treeSlug = new Set(subjects.filter((s) => TREE.has(s.facet)).map((s) => s.slug));
const calSlug = new Set(subjects.filter((s) => s.facet === 'calendar').map((s) => s.slug));
const speakerIds = new Set(speakers.map((s) => String(s.id)));
const seriesIds = new Set(series.map((s) => s.id));
const miniSlugs = new Set(readdirSync(join(DIST, 'mini')).filter((d) => statSync(join(DIST, 'mini', d)).isDirectory() && !d.startsWith('_')));

// ---------------------------------------------------------------------------- resolution

const isFile = (p: string): boolean => {
  try { return statSync(p).isFile(); } catch { return false; }
};

/** Does `pathname` (decoded) serve a page or file on static site `k`? */
function resolves(k: Key, pathname: string): boolean {
  let p: string;
  try { p = decodeURIComponent(pathname); } catch { return false; }
  const base = join(DIST, DIR[k]);
  const f = (rel: string) => isFile(join(base, rel));
  if (k === 'explore') return exploreRoute(p);
  if (k === 'mini') {
    if (p === '/today') return true;
    const m = /^\/([^/]+)\/today\/?$/.exec(p);
    if (m && miniSlugs.has(m[1]!)) return true;
    if (p.endsWith('/')) return f(p + 'index.html');
    return f(p) || f(p + '/index.html');
  }
  // drop-trailing-slash
  if (p === '/' || p === '') return f('index.html');
  const q = p.endsWith('/') ? p.slice(0, -1) : p;
  return f(q) || f(q + '.html') || f(q + '/index.html');
}

const KNOWN_BROWSE = new Set<string>([...FACETS, 'sp', 'src', 'se', 'dur', 'pl', 'language', 'q', 'copies', 'sort', 'desc', 'copy', 'years', 'group', 'lang']);

function exploreRoute(p: string, search = ''): boolean {
  if (p !== '/' && isFile(join(DIST, 'explore', p))) return true; // assets, data, favicon
  for (const r of ROUTES) {
    const params = matchRoute(r.pattern, p);
    if (!params) continue;
    if (r.pattern === '/day/:day') return calSlug.has(params.day!);
    if (r.pattern === '/seforim/*path') return treeSlug.has(params.path!);
    if (r.pattern === '/voices/*slug') return treeSlug.has(params.slug!);
    if (r.pattern === '/speakers/:id') return speakerIds.has(params.id!);
    if (r.pattern === '/timeline/:year') return /^\d{4}$/.test(params.year!);
    if (r.pattern === '/browse') return browseOk(new URLSearchParams(search));
    return true;
  }
  return false;
}

/** The router's rule (routes.ts): literal segments, `:name` one segment, `*name` the rest (one or more). */
function matchRoute(pattern: string, path: string): Record<string, string> | null {
  const pat = pattern.split('/').filter(Boolean);
  const seg = path.split('/').filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < pat.length; i++) {
    const x = pat[i]!;
    if (x.startsWith('*')) {
      if (seg.length <= i) return null;
      params[x.slice(1)] = seg.slice(i).join('/');
      return params;
    }
    if (seg[i] === undefined) return null;
    if (x.startsWith(':')) params[x.slice(1)] = seg[i]!;
    else if (x !== seg[i]) return null;
  }
  return seg.length === pat.length ? params : null;
}

function browseOk(q: URLSearchParams): boolean {
  for (const k of q.keys()) if (!KNOWN_BROWSE.has(k)) return false;
  const st = readBrowse(q, look);
  for (const f of FACETS) if (q.getAll(f).length !== (st.filter[f]?.length ?? 0)) return false;
  for (const v of q.getAll('sp')) if (!speakerIds.has(v)) return false;
  for (const v of q.getAll('se')) if (!seriesIds.has(v)) return false;
  return true;
}

// Self-test: the resolvers must reject what does not exist.
for (const [what, ok] of [
  ['archive /r/__nope__', resolves('archive', '/r/__nope__')],
  ['archive /speakers/8-reb-yoel-kahn', !resolves('archive', '/speakers/8-reb-yoel-kahn')],
  ['mini /__nope__/', resolves('mini', '/__nope__/')],
  ['mini /tanya/', !resolves('mini', '/tanya/')],
  ['explore /voices/__nope__', exploreRoute('/voices/__nope__')],
  ['explore /nope', exploreRoute('/nope')],
  ['explore /browse?work=__nope__', exploreRoute('/browse', '?work=__nope__')],
  ['explore /browse?bogus=1', exploreRoute('/browse', '?bogus=1')],
  ['explore /browse?work=tanya', !exploreRoute('/browse', '?work=tanya')],
] as const) if (ok) { console.error(`self-test failed: ${what}`); process.exit(2); }

// ---------------------------------------------------------------------------- scanning

/** Pages with a link to a host we don't link to. */
const forbidden: Bad[] = [];
/** Any address on such a host, wherever it stands in the page. An audio file is what a player plays, not a link; `<a href>` to one is. */
const FORBIDDEN = new RegExp(`https?:(?:\\\\?/){2}(?:[\\w-]+\\.)*(?:${NO_LINK_HOSTS.map((h) => h.replaceAll('.', '\\.')).join('|')})(?![\\w.-])[^"'\\s<>&]*`, 'gi');
const AUDIO_FILE = /\.(?:mp3|m4a|wav|ogg|aac)$/i;

interface Bad { from: string; href: string }
const broken: Bad[] = [];
/** Per pair: links checked, and targets first resolved under that pair (a target already seen is not resolved again). */
const counts: Record<string, { links: number; distinct: number }> = {};
const seen = new Map<string, boolean>();

function check(pair: string, from: string, href: string, url: URL, target: Key): void {
  const c = (counts[pair] ??= { links: 0, distinct: 0 });
  c.links++;
  const key = `${target} ${url.pathname}${target === 'explore' ? url.search : ''}`;
  let ok = seen.get(key);
  if (ok === undefined) {
    c.distinct++;
    ok = target === 'explore' ? exploreRoute(decodeURIComponent(url.pathname), url.search) : resolves(target, url.pathname);
    seen.set(key, ok);
  }
  if (!ok && broken.length < 2000) broken.push({ from, href });
}

function* htmlFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'data' && e.name !== 'assets') yield* htmlFiles(p); }
    else if (e.name.endsWith('.html')) yield p;
  }
}

const ATTR = /\s(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

/** The mini-site a collection path belongs to ('' for the root index and shared files). */
const miniOf = (p: string): string => {
  const s = p.split('/')[1] ?? '';
  return miniSlugs.has(s) ? s : '';
};

function scanSite(k: Key): number {
  const base = join(DIST, DIR[k]);
  let pages = 0;
  for (const file of htmlFiles(base)) {
    pages++;
    const rel = file.slice(base.length).replace(/\\/g, '/');
    const pagePath = rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel;
    const pageUrl = new URL(`https://${SITE.sites[k].host}${pagePath}`);
    const html = readFileSync(file, 'utf8');
    for (const m of html.matchAll(FORBIDDEN)) if (!AUDIO_FILE.test(m[0])) forbidden.push({ from: `${k}:${rel}`, href: m[0] });
    for (const m of html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)) {
      const href = unescape(m[1]!);
      if (AUDIO_FILE.test(href) && linkable(href) === null) forbidden.push({ from: `${k}:${rel}`, href });
    }
    for (const m of html.matchAll(ATTR)) {
      const raw = unescape(m[1] ?? m[2] ?? '');
      if (!raw || raw.startsWith('#') || /^(mailto|tel|data|javascript):/i.test(raw)) continue;
      let url: URL;
      try { url = new URL(raw, pageUrl); } catch { broken.push({ from: `${k}:${rel}`, href: raw }); continue; }
      const target = hostKey.get(url.hostname);
      if (!target) continue; // a host outside the four sites
      if (target !== k) check(`${k}→${target}`, `${k}:${rel}`, raw, url, target);
      else if (k === 'mini') {
        const a = miniOf(pageUrl.pathname);
        const b = miniOf(url.pathname);
        if (a !== b && b !== '') check('mini→mini', `${k}:${rel}`, raw, url, 'mini');
      }
    }
  }
  return pages;
}

const pages: Record<string, number> = {};
for (const k of KEYS) pages[k] = scanSite(k);

// outbound.json of every mini-site
const outDir = join(ROOT, 'minisites/sites');
let outboundLinks = 0;
for (const slug of readdirSync(outDir)) {
  const f = join(outDir, slug, 'test/outbound.json');
  if (!existsSync(f)) continue;
  const o = JSON.parse(readFileSync(f, 'utf8')) as { links: { href: string; from?: string[] }[] };
  for (const l of o.links) {
    outboundLinks++;
    const url = new URL(l.href, `https://${SITE.sites.mini.host}/${slug}/`);
    const target = hostKey.get(url.hostname);
    if (!target) continue;
    check(`outbound.json→${target}`, `outbound:${slug}`, l.href, url, target);
  }
}

// explore → archive, from the data explore builds its links from
const explorePaths = new Set<string>(['/seforim', '/']);
// Explore links only to subjects it shows, i.e. ones with recordings (the archive has no page
// for a subject with none, such as an unrecorded piece).
for (const s of subjects) if (s.recordings > 0 || (s.total?.recordings ?? 0) > 0) explorePaths.add(s.path);
for (const s of speakers) if (s.recordings > 0) explorePaths.add(s.path);
for (const s of series) explorePaths.add(s.path);
for (const id of index.id) explorePaths.add(`/r/${encodeURIComponent(id)}`);
// explore's header links (`siteUrl`): the other three sites' home pages
for (const k of KEYS) if (k !== 'explore') check(`explore(shell)→${k}`, 'explore:App.svelte', '/', new URL(`https://${SITE.sites[k].host}/`), k);
for (const p of explorePaths) check('explore(data)→archive', 'explore:data', p, new URL(`https://${SITE.sites.archive.host}${p}`), 'archive');

// The aids: their addresses are composed in the data build (packages/data/src/aids.ts), the pages by the mini-sites.
/** The classes a text page offers: those in the file the page names. */
function classesOnTextPage(path: string): number {
  const file = /\/[a-z-]+\/_\/data\/text-[^"?]+\.json/.exec(readFileSync(join(DIST, 'mini', path, 'index.html'), 'utf8'))?.[0];
  return file ? (JSON.parse(readFileSync(join(DIST, 'mini', decodeURIComponent(file)), 'utf8')) as { classes: unknown[] }).classes.length : -1;
}
const aids = data<Aids>('aids.json');
for (const b of aids.books) check('aids.json(books)→mini', `aids.json:${b.work}`, b.href, new URL(b.href, `https://${SITE.sites.mini.host}/`), 'mini');
for (const [by, map] of Object.entries({ subjects: aids.subjects, pieces: aids.pieces, recordings: aids.recordings })) for (const [key, list] of Object.entries(map as Aids['subjects'])) for (const a of list) {
  const url = new URL(a.href, `https://${SITE.sites.mini.host}/`);
  check(`aids.json(${by})→mini`, `aids.json:${key}`, a.href, url, 'mini');
  // Only a subject's line has the number; an address that is broken is already reported. A link into a book's list (#) counts several texts.
  const says = by === 'subjects' && a.kind === 'text' && !url.hash ? /(\d+) class/.exec(a.line[0])?.[1] : undefined;
  if (says === undefined || !resolves('mini', url.pathname)) continue;
  const has = classesOnTextPage(decodeURIComponent(url.pathname));
  if (has !== Number(says)) broken.push({ from: `aids.json:${key} says ${says} classes, the page has ${has}`, href: a.href });
}

const report = { forbidden: forbidden.length, pages, outbound_json_links: outboundLinks, counts, broken: broken.length, sample: broken.slice(0, 50) };
writeFileSync(join(ROOT, 'test/cross-site.report.json'), JSON.stringify(report, null, 1) + '\n');
for (const [pair, c] of Object.entries(counts).sort()) console.log(`${pair.padEnd(24)} ${String(c.links).padStart(8)} links, ${String(c.distinct).padStart(6)} distinct targets`);
console.log(`pages scanned: ${Object.entries(pages).map(([k, n]) => `${k} ${n}`).join(', ')}; outbound.json links ${outboundLinks}`);
if (forbidden.length) {
  console.log(`LINKS TO A HOST WE DON'T LINK TO (NO_LINK_HOSTS): ${forbidden.length}`);
  for (const b of forbidden.slice(0, 40)) console.log(`  ${b.from} → ${b.href}`);
  process.exitCode = 1;
}
if (broken.length) {
  console.log(`BROKEN: ${broken.length}`);
  for (const b of broken.slice(0, 40)) console.log(`  ${b.from} → ${b.href}`);
  process.exit(1);
}
console.log('cross-site links: 0 broken');
