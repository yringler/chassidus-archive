/**
 * Shared helpers of A2's entity and list pages (paging, grouped recording lists, count
 * lists, the subject page template). This folder is not a page module: the driver only
 * imports the `*.ts` files directly in `src/pages/`.
 *
 * Rules every list here follows (concept-static.md):
 * - lists show canonical recordings only (a row with copies says "N copies"); a subject
 *   whose rows are all copies lists the copies instead, so no page is empty;
 * - at most `PAGE` recording rows (or table rows) per page, further pages at `<path>/page/<n>`;
 * - every data string goes through a ctx helper; numbers are the only interpolated values.
 */
import type { Facet, Ordinal, Sid, Speaker, SpeakerId, Subject, SubjectIndex, Totals } from '@tlt/data/types';
import type { Crumb, Ctx, Model, RecordingRowOptions, Route } from '../../build/contract';
import { FACET_NAMES, S } from '../../build/strings';

export const PAGE = 200;

/** Route data of a paged page: what it lists, which page, how many. */
export interface Paged<T> {
  item: T;
  page: number;
  pages: number;
}

export const pageCount = (n: number): number => Math.max(1, Math.ceil(n / PAGE));
export const pagePath = (base: string, page: number): string => (page > 1 ? `${base}/page/${page}` : base);

/** One route per page of a list of `n` rows. */
export function pagedRoutes<T>(base: string, item: T, n: number): Route<Paged<T>>[] {
  const pages = pageCount(n);
  return Array.from({ length: pages }, (_, k) => ({ path: pagePath(base, k + 1), data: { item, page: k + 1, pages } }));
}

export const slicePage = <T>(list: readonly T[], page: number): T[] => list.slice((page - 1) * PAGE, page * PAGE);

/** "(page 2 of 7)" in both languages, or `''` on an unpaged list. */
export function pageNote(ctx: Ctx, page: number, pages: number): string {
  return pages > 1 ? ` <span class="count">${ctx.ui(`page ${page} of ${pages}`, `עמוד ${page} מתוך ${pages}`)}</span>` : '';
}
export const pageTitle = (title: string, page: number): string => (page > 1 ? `${title} (${page})` : title);

/** The page links of a paged list: first, a window around the current page, last, previous / next. */
export function pager(ctx: Ctx, base: string, page: number, pages: number): string {
  if (pages <= 1) return '';
  const want = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 1 && p <= pages));
  const nums = [...want].sort((a, b) => a - b);
  const items: string[] = [];
  if (page > 1) items.push(`<li><a class="chip" rel="prev" href="${pagePath(base, page - 1)}">${ctx.ui('← Previous', '→ הקודם')}</a></li>`);
  let last = 0;
  for (const p of nums) {
    if (p > last + 1) items.push('<li aria-hidden="true">…</li>');
    items.push(p === page ? `<li><span class="chip" aria-current="page">${p}</span></li>` : `<li><a class="chip" href="${pagePath(base, p)}">${p}</a></li>`);
    last = p;
  }
  if (page < pages) items.push(`<li><a class="chip" rel="next" href="${pagePath(base, page + 1)}">${ctx.ui('Next →', 'הבא ←')}</a></li>`);
  return `<nav class="pager" aria-labelledby="pager-h"><h2 id="pager-h" class="vh">${ctx.ui('Pages', 'עמודים')}</h2><ul class="chips">${items.join('')}</ul></nav>`;
}

/** Canonical ordinals of a list; all of them when none is canonical (a subject only copies carry). */
export function canonical(model: Model, list: readonly Ordinal[]): Ordinal[] {
  // Copies and teacher-file duplicates (the same file in a second folder) are left out of lists.
  const c = list.filter((o) => model.index.c[o] === null && !model.rows[o]!.flags.includes('teacher_duplicate'));
  return c.length ? c : [...list];
}

/** Rows sorted so that a class's parts stay together in class order (classes placed by their
 * earliest part), then by part number, then ordinal. */
export function classOrder(model: Model, a: Ordinal, b: Ordinal): number {
  const ka = classKey(model, a);
  const kb = classKey(model, b);
  return ka[0] - kb[0] || ka[1] - kb[1] || (model.rows[a]!.part_no ?? 0) - (model.rows[b]!.part_no ?? 0) || a - b;
}

const unitFirst = new WeakMap<Model, Map<number, number>>();
function classKey(model: Model, o: Ordinal): [number, number] {
  const ref = model.rows[o]!.units[0];
  if (!ref) return [o, 0];
  let m = unitFirst.get(model);
  if (!m) unitFirst.set(model, (m = new Map()));
  let first = m.get(ref.uid);
  if (first === undefined) m.set(ref.uid, (first = Math.min(...(model.unit(ref.uid)?.r ?? [o]))));
  return [first, ref.ord];
}

/** A group key per row; rows with the same key are listed under one heading. */
export interface Grouping {
  key(o: Ordinal): string;
  /** Heading HTML of a group (`''`: no heading). */
  head(key: string): string;
  /** Order of the groups: lower first. Default: by size, largest first. */
  rank?(key: string, size: number): number;
  /** Order inside a group (default: `classOrder`). */
  within?(a: Ordinal, b: Ordinal): number;
  /** Row options for a row in the group. */
  row?(o: Ordinal, key: string): RecordingRowOptions;
  /** Give each group an anchor (`groupId(key)`), for a table of contents. */
  anchors?: boolean;
}

/** Sorts the whole list by group, then within the group, so that pages slice it consistently. */
export function sortGrouped(model: Model, list: readonly Ordinal[], g: Grouping): Ordinal[] {
  const keys = new Map<Ordinal, string>();
  const size = new Map<string, number>();
  for (const o of list) {
    const k = g.key(o);
    keys.set(o, k);
    size.set(k, (size.get(k) ?? 0) + 1);
  }
  const rank = new Map<string, number>();
  for (const [k, n] of size) rank.set(k, g.rank ? g.rank(k, n) : -n);
  const within = g.within ?? ((a: Ordinal, b: Ordinal) => classOrder(model, a, b));
  return [...list].sort((a, b) => {
    const ka = keys.get(a)!;
    const kb = keys.get(b)!;
    if (ka !== kb) return rank.get(ka)! - rank.get(kb)! || (ka < kb ? -1 : 1);
    return within(a, b);
  });
}

/** A list already sorted by `sortGrouped`, rendered as consecutive groups. Filterable over 50 rows. */
export function groupedList(ctx: Ctx, model: Model, list: readonly Ordinal[], g: Grouping, opts: RecordingRowOptions = {}): string {
  if (!list.length) return '';
  const parts: string[] = [];
  let cur: string | null = null;
  let rows: string[] = [];
  const flush = () => {
    if (cur === null) return;
    const h = g.head(cur);
    const id = g.anchors ? ` id="${groupId(cur)}"` : '';
    parts.push(`<section data-group${id}>${h ? `<h3 class="group-h">${h}</h3>` : ''}<ol class="recs">${rows.join('')}</ol></section>`);
    rows = [];
  };
  for (const o of list) {
    const k = g.key(o);
    if (k !== cur) {
      flush();
      cur = k;
    }
    rows.push(ctx.recordingRow(o, { ...opts, ...(g.row ? g.row(o, k) : {}) }));
  }
  flush();
  return `<div class="groups"${list.length > 50 ? ' data-filter' : ''}>${parts.join('')}</div>`;
}

/** A plain ordered list of recordings (series and folder order). */
export function plainList(ctx: Ctx, list: readonly Ordinal[], opts: (o: Ordinal, k: number) => RecordingRowOptions = () => ({}), start = 1): string {
  if (!list.length) return '';
  return `<ol class="recs"${start > 1 ? ` start="${start}"` : ''}${list.length > 50 ? ' data-filter' : ''}>${list.map((o, k) => ctx.recordingRow(o, opts(o, k))).join('')}</ol>`;
}

/** Group by speaker: largest first, "Speaker not listed" last; the speaker is in the heading, not the rows.
 * On a subject's page (`about`), a speaker with a slice page on it gets a link there beside the name. */
export function bySpeaker(ctx: Ctx, model: Model, about?: Subject): Grouping {
  return {
    key: (o) => String(model.index.sp[o] ?? ''),
    head: (k) => {
      const sp = k ? model.speaker(Number(k)) : undefined;
      if (!sp) return ctx.ui(...S.noSpeaker);
      const href = about ? sliceHref(model, sp.id, about) : null;
      return ctx.link(sp) + (href ? ` <a class="slice" href="${ctx.esc(href)}">${sliceLabel(ctx, sliceCount(catalog(model, sp.id), about!.i))}</a>` : '');
    },
    rank: (k, n) => (k ? -n : 1),
    row: () => ({ speaker: false }),
  };
}

/** The deepest subject of a facet on a row (a part of a work before the work), or undefined. */
export function deepest(model: Model, o: Ordinal, facet: Facet): Subject | undefined {
  let best: Subject | undefined;
  for (const i of model.index.f[o]!) {
    const s = model.subjects[i]!;
    if (s.facet === facet && (!best || s.sid.length > best.sid.length)) best = s;
  }
  return best;
}

/** Group by a facet (work, year …): largest first, rows without it last under `none`. */
export function byFacet(ctx: Ctx, model: Model, facet: Facet, none: string, rank?: (s: Subject | undefined, n: number) => number): Grouping {
  return {
    key: (o) => {
      const s = deepest(model, o, facet);
      return s ? String(s.i) : '';
    },
    head: (k) => (k ? ctx.link(model.subjects[Number(k)]!) : none),
    rank: (k, n) => (rank ? rank(k ? model.subjects[Number(k)] : undefined, n) : k ? -n : 1),
  };
}

/** Count of rows per subject of a facet over a list of ordinals, largest first. */
export function facetCounts(model: Model, list: readonly Ordinal[], facet: Facet, deep = false): [Subject, number][] {
  const m = new Map<SubjectIndex, number>();
  for (const o of list) {
    if (deep) {
      const s = deepest(model, o, facet);
      if (s) m.set(s.i, (m.get(s.i) ?? 0) + 1);
    } else
      for (const i of model.index.f[o]!) if (model.subjects[i]!.facet === facet) m.set(i, (m.get(i) ?? 0) + 1);
  }
  return [...m].map(([i, n]) => [model.subjects[i]!, n] as [Subject, number]).sort((a, b) => b[1] - a[1] || a[0].i - b[0].i);
}

/** Count of rows per speaker, largest first, speakers only. */
export function speakerCounts(model: Model, list: readonly Ordinal[]): [number, number][] {
  const m = new Map<number, number>();
  for (const o of list) {
    const sp = model.index.sp[o];
    if (sp !== null && sp !== undefined) m.set(sp, (m.get(sp) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

/** Links with counts as chips: `[html link, count][]`. */
export function countChips(ctx: Ctx, items: readonly [string, number][]): string {
  if (!items.length) return '';
  return `<ul class="chips">${items.map(([l, n]) => `<li>${l} <span class="count">${ctx.count(n)}</span></li>`).join('')}</ul>`;
}

/** A section with a heading, or `''` when the body is empty. */
export const section = (head: string, body: string): string => (body ? `<section><h2>${head}</h2>${body}</section>` : '');

/** "1,234 recordings · 56.7 h · 12 speakers" as a lede. */
export function lede(ctx: Ctx, parts: (string | false | null | undefined)[]): string {
  const p = parts.filter((x): x is string => !!x);
  return p.length ? `<p class="lede">${p.map((x) => `<span>${x}</span>`).join('')}</p>` : '';
}
/** The headline count and hours of a subject or speaker (data-layer.md#totals: copies and teacher duplicates left out, sub-subjects included), else the older canonical count. */
export const tot = (x: { total?: Totals | undefined; canonical: number }): number => x.total?.recordings ?? x.canonical;
export const totHours = (x: { total?: Totals | undefined; hours: number }): number => x.total?.hours ?? x.hours;
export const nRecordings = (ctx: Ctx, n: number): string =>
  n === 1 ? ctx.ui('1 recording', 'הקלטה אחת') : ctx.ui(`${ctx.count(n)} recordings`, `${ctx.count(n)} הקלטות`);
export const nSpeakers = (ctx: Ctx, n: number): string =>
  n === 1 ? ctx.ui('1 speaker', 'מגיד שיעור אחד') : ctx.ui(`${ctx.count(n)} speakers`, `${ctx.count(n)} מגידי שיעור`);

/** The explore site's Browse filter for a subject (apps/explore/src/lib/browse.ts encoding). */
export const exploreSubject = (s: Subject): string => `/browse?${s.facet}=${encodeURIComponent(s.slug)}`;

/** Bilingual facet name. */
export const facetName = (ctx: Ctx, f: Facet): string => ctx.ui(...FACET_NAMES[f]);

/** Subjects that get a page: every one with recordings, and every ancestor of one (a chumash has none of its own). */
export function subjectsWithPages(model: Model, facets: readonly Facet[]): Subject[] {
  const keep = new Set<SubjectIndex>();
  for (const s of model.subjects) {
    if (s.recordings <= 0) continue;
    for (const a of model.ancestors(s.i)) keep.add(a.i);
  }
  return model.subjects.filter((s) => keep.has(s.i) && facets.includes(s.facet));
}

/** Child subjects that have a page (recordings somewhere below them). */
/**
 * The maamarim and sichos under a subject: its live `piece` children whose `Piece.kind` is
 * `maamar` or `sicha` (HM category names and mis-parsed labels are pieces of kind `category` /
 * `label` and stay off these lists). Builds without `kind` keep every piece.
 */
export function maamarim(model: Model, i: SubjectIndex): Subject[] {
  return liveChildren(model, i, 'piece').filter((c) => {
    const k = model.piece(c.sid)?.kind;
    return k === undefined || k === 'maamar' || k === 'sicha';
  });
}

export function liveChildren(model: Model, i: SubjectIndex | null, facet?: Facet): Subject[] {
  return model
    .children(i)
    .map((c) => model.subjects[c]!)
    .filter((c) => (facet ? c.facet === facet : true) && hasRecordingsBelow(model, c));
}

function hasRecordingsBelow(model: Model, s: Subject): boolean {
  if (s.recordings > 0) return true;
  return model.children(s.i).some((c) => hasRecordingsBelow(model, model.subjects[c]!));
}

export interface SubjectPageSpec {
  /** HTML shown above the list on page 1 only (grids, children, speakers …). */
  top?: string;
  /** How the recordings are grouped (default: by speaker). */
  grouping?: Grouping;
  /** Rows to list (default: the subject's canonical rows). */
  list?: readonly Ordinal[];
  /** HTML after the lede on every page (neighbours). */
  nav?: string;
  crumbs?: Crumb[];
  /** Extra lede items. */
  lede?: string[];
  /** Heading of the list (default "Recordings"). */
  listHead?: string;
}

/** The shared subject page: heading, aliases, lede, `top` (page 1), the grouped paged list, pager. */
export function renderSubject(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>, spec: SubjectPageSpec = {}): string {
  const s = model.subjects[route.data.item]!;
  const { page, pages } = route.data;
  const base = s.path;
  const g = spec.grouping ?? bySpeaker(ctx, model, s);
  const all = sortGrouped(model, spec.list ?? canonical(model, model.bySubject(s.i)), g);
  const rows = slicePage(all, page);
  const aliases = s.aliases.filter((a) => a !== s.label_he && a !== s.label_en).slice(0, 8);
  const main =
    `<h1>${ctx.name(s.label_he, s.label_en) || ctx.esc(s.sid)}${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [
      facetName(ctx, s.facet),
      tot(s) > 0 && nRecordings(ctx, tot(s)),
      totHours(s) > 0 && ctx.hours(totHours(s)),
      s.speakers > 0 && nSpeakers(ctx, s.speakers),
      ...(spec.lede ?? []),
    ]) +
    (aliases.length && page === 1 ? `<p class="count">${ctx.ui('Also called', 'נקרא גם')}: ${aliases.map((a) => ctx.text(a)).join(', ')}</p>` : '') +
    (spec.nav ?? '') +
    (page === 1 ? (spec.top ?? '') : '') +
    (rows.length
      ? `<section><h2>${spec.listHead ?? ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${groupedList(ctx, model, rows, g)}${pager(ctx, base, page, pages)}</section>`
      : '');
  return ctx.layout({
    title: pageTitle(s.label_en ?? s.label_he ?? s.sid, page),
    path: route.path,
    main,
    crumbs: spec.crumbs ?? ctx.crumbs(s),
    description: [s.label_en, s.label_he].filter(Boolean).join(' · ') + `: ${tot(s)} recordings`,
    explore: exploreSubject(s),
    bodyClass: `page-subject page-${s.facet}`,
  });
}

/** Routes for every page of each subject (paged on the length of its list). */
export function subjectRoutes(model: Model, subjects: readonly Subject[]): Route<Paged<SubjectIndex>>[] {
  return subjects.flatMap((s) => pagedRoutes(s.path, s.i, canonical(model, model.bySubject(s.i)).length));
}

/** Previous / next links among siblings. */
export function siblingNav(ctx: Ctx, prev: Subject | undefined, next: Subject | undefined): string {
  if (!prev && !next) return '';
  return (
    `<ul class="nav-pn">` +
    (prev ? `<li class="prev"><a rel="prev" href="${ctx.esc(prev.path)}">${ctx.ui('←', '→')} ${ctx.label(prev)}</a></li>` : '') +
    (next ? `<li class="next"><a rel="next" href="${ctx.esc(next.path)}">${ctx.label(next)} ${ctx.ui('→', '←')}</a></li>` : '') +
    `</ul>`
  );
}

/** A subject's label as a short grid cell: the number for numbered sections ("27" / "כז"), else the label. */
export function cellLabel(ctx: Ctx, s: Subject): string {
  const m = /^(?:chapter |perek |siman |section )?(\d+)$/i.exec(s.label_en ?? '');
  if (m) {
    const he = s.label_he?.replace(/^(פרק|סימן|אות)\s+/, '') ?? null;
    return ctx.pick(he, m[1]!);
  }
  return ctx.label(s);
}

/** Subjects as a grid of cells with counts (numbered sections, days, parshiyos). */
export function grid(ctx: Ctx, items: readonly Subject[], cell: (s: Subject) => string = (s) => cellLabel(ctx, s), numbered = false): string {
  if (!items.length) return '';
  return (
    `<ul class="chips grid${numbered ? ' numbered' : ''}">` +
    items
      .map(
        (s) =>
          `<li><a class="chip" href="${ctx.esc(s.path)}">${cell(s)}${s.recordings > 0 ? ` <span class="count">${ctx.count(tot(s) || s.recordings)}</span>` : ''}</a></li>`,
      )
      .join('') +
    `</ul>`
  );
}

/** Is this sid's label a number (numbered sections form a grid)? */
export const isNumbered = (s: Subject): boolean => /^(?:chapter |perek |siman |section )?\d+$/i.test(s.label_en ?? '');

/** Every sid of a list of subjects (for chips). */
export const sids = (l: readonly Subject[]): Sid[] => l.map((s) => s.sid);

/** "all 494 on this →": the link from a subject page to one speaker's slice of it. */
export const sliceLabel = (ctx: Ctx, n: number): string => ctx.ui(`all ${ctx.count(n)} on this →`, `כל ה־${ctx.count(n)} בנושא זה ←`);

/** The speakers of a list with their counts, the largest `cap`. On a subject's page (`about`), a
 * speaker's count links to that speaker's slice of the subject when it has one. */
export function speakerChips(ctx: Ctx, model: Model, list: readonly Ordinal[], cap = 15, about?: Subject): string {
  const counts = speakerCounts(model, list);
  const shown = counts.slice(0, cap).map(([id, n]) => {
    const sp = model.speaker(id)!;
    const name = ctx.link(sp, ctx.pick(sp.name_he, sp.name_en));
    const href = about ? sliceHref(model, id, about) : null;
    return href ? `<li>${name} <a class="count" href="${ctx.esc(href)}">${ctx.count(n)}</a></li>` : `<li>${name} <span class="count">${ctx.count(n)}</span></li>`;
  });
  const rest = counts.length - shown.length;
  return (shown.length ? `<ul class="chips">${shown.join('')}</ul>` : '') + (rest > 0 ? `<p class="more">${ctx.ui(`and ${rest} more`, `ועוד ${rest}`)}</p>` : '');
}


// ---------------------------------------------------------------------------
// Speaker × subject slices (concept-static.md#speaker-speakersid-slug)
// ---------------------------------------------------------------------------

/** A speaker × subject pair gets its own page from this many recordings (owner decision 2026-12-10). */
export const SLICE_MIN = 10;
/** Speaker pages over this many recordings show an outline instead of the whole list. */
export const OUTLINE_OVER = PAGE;
/** Facets that can be sliced by speaker. Tags are free-text labels and stay out. */
export const SLICE_FACETS: ReadonlySet<Facet> = new Set<Facet>([
  'rebbe', 'work', 'section', 'piece', 'chumash', 'parsha', 'calendar', 'year', 'genre', 'topic', 'person',
]);

/** A speaker's canonical rows, and those rows per subject. A row counts for a subject when it is
 * tagged with it or with anything under it (a Tanya chapter counts for Tanya), as `Subject.total` does. */
export interface Catalog {
  rows: readonly Ordinal[];
  by: ReadonlyMap<SubjectIndex, readonly Ordinal[]>;
}

const catalogs = new WeakMap<Model, Map<SpeakerId, Catalog>>();

export function catalog(model: Model, id: SpeakerId): Catalog {
  let m = catalogs.get(model);
  if (!m) catalogs.set(model, (m = new Map()));
  let c = m.get(id);
  if (c) return c;
  const rows = canonical(model, model.bySpeaker(id));
  const by = new Map<SubjectIndex, Ordinal[]>();
  for (const o of rows) {
    const seen = new Set<SubjectIndex>();
    for (const i of model.index.f[o]!)
      for (const a of model.ancestors(i)) {
        if (seen.has(a.i) || !SLICE_FACETS.has(a.facet)) continue;
        seen.add(a.i);
        let l = by.get(a.i);
        if (!l) by.set(a.i, (l = []));
        l.push(o);
      }
  }
  m.set(id, (c = { rows, by }));
  return c;
}

/** How many of the speaker's recordings are on the subject. */
export const sliceCount = (cat: Catalog, i: SubjectIndex): number => cat.by.get(i)?.length ?? 0;
/** Does the pair have a page? At least `SLICE_MIN` recordings, and not the speaker's whole catalog (that is the speaker page). */
export const isSlice = (cat: Catalog, i: SubjectIndex): boolean => {
  const n = sliceCount(cat, i);
  return n >= SLICE_MIN && n < cat.rows.length;
};
/** `/speakers/58-reb-chaim-shalom-deutch/seforim/w/tanya`. */
export const slicePath = (sp: Speaker, s: Subject): string => `${sp.path}${s.path}`;
/** Every subject the speaker has a slice page for. */
export const slicesOf = (model: Model, id: SpeakerId): Subject[] => {
  const cat = catalog(model, id);
  return [...cat.by.keys()].filter((i) => isSlice(cat, i)).map((i) => model.subjects[i]!);
};
/** The slice page of a speaker on a subject, or null when the pair has none. */
export function sliceHref(model: Model, id: SpeakerId, s: Subject): string | null {
  const sp = model.speaker(id);
  return sp && isSlice(catalog(model, id), s.i) ? slicePath(sp, s) : null;
}

/** Anchor id of a group in a grouped list. */
export const groupId = (key: string): string => `g-${key || 'none'}`;

/** Groups of a sorted list with their first page and size, for a table of contents. */
export function groupsOf(list: readonly Ordinal[], g: Grouping): { key: string; page: number; n: number }[] {
  const out: { key: string; page: number; n: number }[] = [];
  list.forEach((o, k) => {
    const key = g.key(o);
    const last = out[out.length - 1];
    if (last && last.key === key) last.n++;
    else out.push({ key, page: Math.floor(k / PAGE) + 1, n: 1 });
  });
  return out;
}

/** A table of contents of a grouped list: each group with its count, linked to `href(key)` when given (a narrower page), else to where it starts. */
export function groupToc(ctx: Ctx, base: string, list: readonly Ordinal[], g: Grouping, label: (key: string) => string, href?: (key: string) => string | null): string {
  const groups = groupsOf(list, g);
  if (groups.length < 2) return '';
  return (
    `<nav class="toc" aria-labelledby="toc-h"><h2 id="toc-h">${ctx.ui('Contents', 'תוכן')}</h2><ul class="chips">` +
    groups
      .map((x) => `<li><a href="${ctx.esc(href?.(x.key) ?? `${pagePath(base, x.page)}#${groupId(x.key)}`)}">${label(x.key)}</a> <span class="count">${ctx.count(x.n)}</span></li>`)
      .join('') +
    `</ul></nav>`
  );
}
