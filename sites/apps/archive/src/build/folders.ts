/**
 * URL folders with no page of their own (`/speakers/8-reb-yoel-kahn/seforim`, `/seforim/w`,
 * `/c` …): every ancestor folder of a page resolves to something (the consumable check's R8).
 *
 * - A folder that only groups other pages gets a small index of what is under it (each child
 *   with its recording count, read from the child page as built).
 * - A folder with one obvious target gets a redirect stub instead: a section folder
 *   (`…/seforim/s/tanya`) goes to the work (`…/seforim/w/tanya`), so does a piece folder
 *   (`/seforim/p/likkutei_sichos/0`, see `pieceOwner`), a folder with one child to that
 *   child, and the site-wide id folders (`/r`, `/c`, `/seforim/p` …, thousands of children) to the
 *   index page that lists them, and a folder of a language scope (`/languages/en/seforim`) to the
 *   nearest page above it: a list of what is under it would leave the language.
 */
import type { Crumb, Ctx } from './contract';
import { esc } from './html';
import { S, type StringKey } from './strings';

/** What the folder pages need from a built page. */
export interface Built {
  /** `<h1>` inner HTML without the `h-by` speaker line. */
  label: string;
  /** Recordings, from the lede ("119 recordings"), when the page states it. */
  n: number | null;
}

/** Read a built page's label and count. */
export function readBuilt(html: string): Built {
  const h = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  const label = (h?.[1] ?? '').replace(/\s*<span class="h-by">[\s\S]*$/, '').trim();
  const lede = /<p class="lede">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '';
  const m = /<t-e>(\d[\d,]*) recordings?<\/t-e>/.exec(lede);
  return { label, n: m ? Number(m[1]!.replace(/,/g, '')) : null };
}

/** Folders whose target is fixed: the page that lists their children. */
const FIXED: Record<string, string> = {
  '/r': '/search',
  '/c': '/series',
  '/seforim/p': '/seforim',
  '/seforim/s': '/seforim',
  '/seforim/w': '/seforim',
  '/sources/hm': '/sources',
  '/sources/otzer': '/sources',
  '/genres': '/topics',
};

/** Names of folder segments. */
const NAMES: Record<string, readonly [string, string]> = {
  seforim: S.seforim,
  calendar: S.calendar,
  parsha: S.parsha,
  years: S.years,
  topics: S.topics,
  people: S.people,
  sources: S.sources,
  genres: ['Genres', 'סוגים'],
  w: ['Seforim', 'ספרים'],
  s: ['Sections', 'חלקים'],
  p: ['Maamarim and sichos', 'מאמרים ושיחות'],
  languages: ['Languages', 'שפות'],
  teachers: ['Teachers’ archives', 'ארכיוני מורים'],
  hm: ['Heichal Menachem', 'היכל מנחם'],
  otzer: ['Otzer HaChassidus', 'אוצר החסידות'],
};
const NAV_KEYS = new Set<StringKey>(['speakers', 'seforim', 'calendar', 'topics', 'series', 'sources']);

export interface FolderPage {
  path: string;
  /** A redirect target, or null for an index page. */
  to: string | null;
}

const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';

/**
 * The work page of a piece folder. A piece whose sid is plain ASCII keeps it as its address
 * (`piece:likkutei_sichos:0:v10_bereishis_2` → `/seforim/p/likkutei_sichos/0/v10_bereishis_2`,
 * `subjectSlug`), so `/seforim/p/<owner>` and `/seforim/p/<owner>/<year>` are folders; their
 * pieces are listed, by section, under the owner's work page (`/seforim/w/<owner>`). A folder
 * index there would repeat them flat: 218 Likkutei Sichos sichos under `…/0` (year 0: no year).
 */
const pieceOwner = (f: string): string | null => {
  const m = /^\/seforim\/p\/([^/]+)(?:\/|$)/.exec(f);
  return m ? `/seforim/w/${m[1]}` : null;
};

/** Every ancestor folder of `paths` that is not itself a path, with its children (next segments). */
export function missingFolders(paths: readonly string[]): Map<string, string[]> {
  const have = new Set(paths);
  const out = new Map<string, string[]>();
  for (const p of paths) {
    const seg = p.split('/').filter(Boolean);
    for (let i = 1; i < seg.length; i++) {
      const f = '/' + seg.slice(0, i).join('/');
      if (have.has(f)) continue;
      let kids = out.get(f);
      if (!kids) out.set(f, (kids = []));
      const child = `${f}/${seg[i]}`;
      if (!kids.includes(child)) kids.push(child);
    }
  }
  return out;
}

/** Decide, for each missing folder, an index page or a redirect (resolved to a final page). */
export function planFolders(paths: readonly string[], missing: Map<string, string[]>): FolderPage[] {
  const have = new Set(paths);
  const first = new Map<string, string | null>();
  for (const [f, kids] of missing) {
    let to: string | null = null;
    if (FIXED[f]) to = FIXED[f]!;
    else if (/\/s\//.test(f + '/') && have.has(f.replace(/\/s(\/|$)/, '/w$1'))) to = f.replace(/\/s(\/|$)/, '/w$1');
    else if (f.startsWith('/languages/')) {
      let up = parentOf(f);
      while (up !== '/' && !have.has(up)) up = parentOf(up);
      to = up;
    } else if (pieceOwner(f) && have.has(pieceOwner(f)!)) to = pieceOwner(f)!;
    else if (kids.length === 1) to = kids[0]!;
    else if (kids.length > 400) to = parentOf(f);
    first.set(f, to);
  }
  // follow chains (a single child that is itself a redirecting folder)
  const resolve = (f: string, seen = new Set<string>()): string | null => {
    const to = first.get(f);
    if (to === undefined || to === null) return null;
    if (seen.has(to)) return to;
    seen.add(to);
    return first.has(to) ? (resolve(to, seen) ?? to) : to;
  };
  return [...missing.keys()].map((path) => ({ path, to: resolve(path) }));
}

/** A redirect stub: works without JS, keeps search engines on the target. */
export function redirectStub(ctx: Ctx, to: string): string {
  return (
    `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(to)}</title>` +
    `<meta http-equiv="refresh" content="0; url=${esc(to)}"><link rel="canonical" href="${esc(ctx.abs(to))}"><meta name="robots" content="noindex"></head>` +
    `<body><p><a href="${esc(to)}">${esc(to)}</a></p></body></html>\n`
  );
}

/** The index page of a folder: its children, each with its count. */
export function folderIndex(
  ctx: Ctx,
  path: string,
  kids: readonly string[],
  built: ReadonlyMap<string, Built>,
  plan: ReadonlyMap<string, FolderPage>,
  _missing: ReadonlyMap<string, string[]>,
): string {
  const seg = (p: string) => p.slice(p.lastIndexOf('/') + 1);
  const name = (p: string): string => {
    const b = built.get(p);
    if (b?.label) return b.label;
    const n = NAMES[seg(p)];
    if (n) return ctx.ui(...n);
    // a folder named after a sefer: the work page's name, else the slug
    const w = built.get(p.replace(/\/s\//, '/w/'));
    return w?.label || ctx.text(seg(p).replace(/_/g, ' '));
  };
  // the folder's own recording total, where its children say
  const countOf = (p: string): number | null => {
    const b = built.get(p);
    if (b) return b.n;
    const f = plan.get(p);
    if (f?.to) return built.get(f.to)?.n ?? null;
    return null; // a folder of folders: its children may share recordings, so no sum
  };
  const items = kids.map((k) => {
    const f = plan.get(k);
    const href = f?.to ?? k;
    const n = countOf(k);
    return `<li><a class="chip" href="${esc(href)}">${name(k)}${n ? ` <span class="count">${ctx.count(n)}</span>` : ''}</a></li>`;
  });
  // breadcrumbs: every ancestor that has a page, then this folder
  const segs = path.split('/').filter(Boolean);
  const crumbs: Crumb[] = [];
  for (let i = 1; i < segs.length; i++) {
    const a = '/' + segs.slice(0, i).join('/');
    const top = NAV_KEYS.has(segs[0] as StringKey) && i === 1 ? S[segs[0] as StringKey] : null;
    if (built.has(a)) crumbs.push({ label: top ? ctx.ui(...top) : built.get(a)!.label, href: a });
    else if (plan.get(a) && !plan.get(a)!.to) crumbs.push({ label: name(a), href: a });
  }
  const here = name(path);
  crumbs.push({ label: here });
  // within a speaker: say whose
  const sp = segs[0] === 'speakers' && segs.length > 2 ? built.get(`/speakers/${segs[1]}`)?.label : null;
  const main =
    `<h1>${here}${sp ? ` <span class="h-by">${sp}</span>` : ''}</h1>` +
    `<p class="intro">${ctx.ui('What is under this address:', 'מה שתחת כתובת זו:')}</p>` +
    `<ul class="chips grid">${items.join('')}</ul>`;
  const plainHere = here.replace(/<t-h>[\s\S]*?<\/t-h>/g, '').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const plainSp = (sp ?? '').replace(/<bdi lang="he">[\s\S]*?<\/bdi>/g, '').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'");
  return ctx.layout({
    title: plainSp ? `${plainHere} · ${plainSp}` : plainHere,
    path,
    main,
    crumbs,
    description: `Index of ${path}`,
    bodyClass: 'page-folder',
  });
}
