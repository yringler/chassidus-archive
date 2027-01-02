/**
 * Writes `minisites/sites/<slug>/test/outbound.json` for every mini-site from the built
 * `dist/mini/` (run after `npm run build:mini`; nothing is fetched):
 *
 *   npm run outbound:mini                 rewrite every outbound.json
 *   npm run outbound:mini -- --check      exit 1 when a committed file differs from the build
 *   npm run outbound:mini -- --site tanya one site
 *
 * A link "leaves" a mini-site when it is root-relative and outside `/<slug>/` (the collection
 * index, a sibling mini-site; `/_shared/` assets are not links), when it is the Worker's own
 * `/<slug>/today` redirect, or when it goes to one of the hosts in `config/site.json`. Every
 * recording row's Details link to the archive's `/r/<id>` is summarised under `archive_rows`,
 * and links to other hosts (source sites, the R2 audio host) are counted per host under
 * `source_links`. Pages made from the class notes (`data-from-notes`), study guides (GUIDE), and links to guides and to other pages from the notes (FROM_NOTES) are left out:
 * none of it is in git, and a build may have none. So are the classes of a source that is read online at each build (`../linked/README.md`),
 * their links to the archive and to its hosts: they change without a commit here. So are the links of the pages by day (BY_DAY); `check:links` reads those in the build. `npm run check:links` (test/cross-site.ts) resolves every listed href.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DATA_FILES, type RecordingIndex, type SiteConfig, type Src } from '@tlt/data/types';

const ROOT = resolve(import.meta.dirname, '../..'); // sites/
const DIST = join(ROOT, 'dist/mini');
const SITES = join(ROOT, 'minisites/sites');
const SITE = JSON.parse(readFileSync(join(ROOT, 'config/site.json'), 'utf8')) as SiteConfig;
/** An address of the study guides (annotations/docs/guides.md, "Publishing"). */
const GUIDE = /^\/[^/]+\/guides\//;
/** What is learned on each day of the year. Which chapter that is goes by the luach, which begins anew each month (`--luach-from`): the committed file would be stale on the first. Which classes a page gives goes by the day it is built, so their rows are not counted either. */
const BY_DAY = /^\/yomi\/d\/\d\d-\d\d\/$/;
/** The page that gathers the study aids, a maamar's passages side by side, the stories told inside classes: a build without the class notes has none. */
const FROM_NOTES = /^\/study-aids\/|^\/maamarim\/m\/[^/]+\/passages\/|\/stories\/told$/;
const known = new Set(Object.values(SITE.sites).flatMap((s) => [s.host, ...s.aliases]));
/** The sources read online, by their hosts; their classes, by address. */
const ONLINE: Partial<Record<Src, RegExp>> = { emunas: /(^|\.)emunas\.com$/, shaarhayichud: /(^|\.)shaarhayichudresources\.com$/ };
const DATA = join(ROOT, 'dist/data/v1');
const index = JSON.parse(readFileSync(join(DATA, DATA_FILES.index), 'utf8')) as RecordingIndex;
const online = new Set(index.src.flatMap((s, o) => (ONLINE[s] ? [`/r/${index.id[o]}`] : [])));
const archiveHost = SITE.sites.archive.host;

const check = process.argv.includes('--check');
const one = process.argv.includes('--site') ? process.argv[process.argv.indexOf('--site') + 1] : undefined;

function htmlFiles(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) htmlFiles(p, acc);
    else if (e.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

interface Outbound {
  site: string;
  note: string;
  links: { href: string; from: string[]; pages: number }[];
  archive_rows: { pattern: string; distinct: number; sample: string[] };
  source_links: Record<string, number>;
}

function outbound(slug: string): Outbound {
  const own = `/${slug}/`;
  const links = new Map<string, Set<string>>();
  const archive = new Set<string>();
  const sources = new Map<string, Set<string>>();
  for (const f of htmlFiles(join(DIST, slug))) {
    const from = '/' + f.slice(DIST.length + 1).replace(/\\/g, '/').replace(/index\.html$/, '');   // posix paths on Windows too
    if (GUIDE.test(from) || BY_DAY.test(from)) continue;
    const html = readFileSync(f, 'utf8');
    // Made from the class notes, which are not in git: the committed file would differ with every new result.
    if (html.includes(' data-from-notes')) continue;
    for (const m of html.matchAll(/\shref="([^"]+)"/g)) {
      const href = m[1]!.replace(/&amp;/g, '&');
      let leaves = false;
      if (/^https?:\/\//.test(href)) {
        const u = new URL(href);
        if (u.hostname === archiveHost && u.pathname.startsWith('/r/')) { if (!online.has(u.pathname)) archive.add(href); continue; }
        if (Object.values(ONLINE).some((h) => h.test(u.hostname))) continue;
        if (!known.has(u.hostname)) {
          const s = sources.get(u.hostname) ?? new Set<string>();
          s.add(href);
          sources.set(u.hostname, s);
          continue;
        }
        leaves = true;
      } else if (href.startsWith('/')) {
        const path = href.split(/[?#]/)[0]!;
        leaves = !path.startsWith('/_shared/') && (!path.startsWith(own) || /^\/[^/]+\/today\/?$/.test(path));
      }
      if (!leaves || GUIDE.test(href) || FROM_NOTES.test(href)) continue;
      const s = links.get(href) ?? new Set<string>();
      s.add(from);
      links.set(href, s);
    }
  }
  const sorted = (xs: Iterable<string>) => [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    site: slug,
    note: `Links leaving /${slug}/ (the collection index, sibling mini-sites, the Worker's /today redirects, the other sites), written from the build by minisites/test/outbound.ts; \`from\` gives up to three pages. Every recording row's Details link to the archive's /r/<id> page is summarised under archive_rows; links to source sites and the audio host are counted per host under source_links.`,
    links: sorted(links.keys()).map((href) => {
      const from = sorted(links.get(href)!);
      return { href, from: from.slice(0, 3), pages: from.length };
    }),
    archive_rows: { pattern: `https://${archiveHost}/r/<recording id>`, distinct: archive.size, sample: sorted(archive).slice(0, 5) },
    source_links: Object.fromEntries(sorted(sources.keys()).map((h) => [h, sources.get(h)!.size])),
  };
}

function main(): void {
  if (!existsSync(DIST)) {
    console.error('dist/mini is missing: run `npm run build:mini` first');
    process.exit(2);
  }
  const slugs = readdirSync(SITES).filter((s) => !s.startsWith('_') && existsSync(join(SITES, s, 'site.json')) && (!one || s === one));
  let stale = 0;
  for (const slug of slugs) {
    if (!existsSync(join(DIST, slug, 'index.html'))) {
      console.error(`${slug}: dist/mini/${slug} is not built`);
      process.exit(2);
    }
    const o = outbound(slug);
    const text = JSON.stringify(o, null, 1) + '\n';
    const f = join(SITES, slug, 'test/outbound.json');
    const same = existsSync(f) && readFileSync(f, 'utf8') === text;
    console.log(`${slug}: ${o.links.length} links, ${o.archive_rows.distinct} archive rows${same ? '' : check ? ' (STALE)' : ' (written)'}`);
    if (same) continue;
    if (check) stale++;
    else writeFileSync(f, text);
  }
  if (check && stale) {
    console.error(`${stale} outbound.json file(s) differ from the build: run \`npm run outbound:mini\``);
    process.exit(1);
  }
}

main();
