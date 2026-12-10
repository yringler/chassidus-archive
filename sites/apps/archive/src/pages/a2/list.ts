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
import type { Facet, Ordinal, Series, Sid, Speaker, SpeakerId, Subject, SubjectIndex, Totals } from '@tlt/data/types';
import type { Crumb, Ctx, Model, RecordingRowOptions, Route } from '../../build/contract';
import { FACET_NAMES, S } from '../../build/strings';

export const PAGE = 200;
/** The longest list a page may hold: two pages of `PAGE` (owner rule, AGENTS.md "Pagination and counts"). Longer lists become outlines. */
export const LIST_MAX = 2 * PAGE;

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
  /** A second level: a group whose rows have two or more sub keys is split under subheadings. */
  sub?: SubGrouping;
}

/** Subheadings inside a group (a speaker's series on a chapter page). */
export interface SubGrouping {
  key(o: Ordinal): string;
  /** Heading HTML of a subgroup. */
  head(key: string): string;
  /** Order of the subgroups inside a group: lower first. */
  rank(key: string): number;
}

/** Split a group by series: the largest series first, rows in no series last. */
export function bySeries(ctx: Ctx, model: Model): SubGrouping {
  return {
    key: (o) => String(model.rows[o]!.series_id ?? ''),
    head: (k) => {
      const se = k ? model.seriesById(k) : undefined;
      if (!se) return ctx.ui('Not in a series', 'לא בסדרה');
      return ctx.link(se, ctx.seriesTitle(se, { speaker: se.speaker_id }) || ctx.seriesTitle(se)) + ` <span class="count">${ctx.ui('series', 'סדרה')}</span>`;
    },
    rank: (k) => (k ? -(model.seriesById(k)?.count ?? 0) : 1e9),
  };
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
  const inner = g.within ?? ((a: Ordinal, b: Ordinal) => classOrder(model, a, b));
  const sub = g.sub;
  const within = sub
    ? (a: Ordinal, b: Ordinal) => {
        const sa = sub.key(a);
        const sb = sub.key(b);
        return sa === sb ? inner(a, b) : sub.rank(sa) - sub.rank(sb) || (sa < sb ? -1 : 1);
      }
    : inner;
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
  // Groups whose rows fall in two or more subgroups get subheadings.
  const subs = new Map<string, Set<string>>();
  if (g.sub) for (const o of list) {
    const k = g.key(o);
    let set = subs.get(k);
    if (!set) subs.set(k, (set = new Set()));
    set.add(g.sub.key(o));
  }
  const split = (k: string) => (subs.get(k)?.size ?? 0) > 1;
  const parts: string[] = [];
  let cur: string | null = null;
  let curSub: string | null = null;
  let body = '';
  let rows: string[] = [];
  const flushSub = () => {
    if (!rows.length) return;
    body += curSub !== null && cur !== null && split(cur) ? `<div class="sub"><h4 class="sub-h">${g.sub!.head(curSub)}</h4><ol class="recs">${rows.join('')}</ol></div>` : `<ol class="recs">${rows.join('')}</ol>`;
    rows = [];
  };
  const flush = () => {
    flushSub();
    if (cur === null) return;
    const h = g.head(cur);
    const id = g.anchors ? ` id="${groupId(cur)}"` : '';
    parts.push(`<section data-group${id}>${h ? `<h3 class="group-h">${h}</h3>` : ''}${body}</section>`);
    body = '';
  };
  for (const o of list) {
    const k = g.key(o);
    if (k !== cur) {
      flush();
      cur = k;
      curSub = null;
    }
    if (g.sub) {
      const sk = g.sub.key(o);
      if (sk !== curSub) {
        flushSub();
        curSub = sk;
      }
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
      if (!sp) {
        const u = about && unlistedSlice(model, about);
        return ctx.ui(...S.noSpeaker) + (u ? ` <a class="slice" href="${ctx.esc(UNLISTED + about.path)}">${sliceLabel(ctx, sliceCount(catalog(model, null), about.i))}</a>` : '');
      }
      const href = about ? sliceHref(model, sp.id, about) : null;
      return ctx.link(sp) + (href ? ` <a class="slice" href="${ctx.esc(href)}">${sliceLabel(ctx, sliceCount(catalog(model, sp.id), about!.i))}</a>` : '');
    },
    rank: (k, n) => (k ? -n : 1),
    row: () => ({ speaker: false }),
    sub: bySeries(ctx, model),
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

/**
 * What a subject page lists. Up to `OUTLINE_OVER` recordings: all of them. Above that the page is
 * an outline (its `top` and the speakers, each opening that speaker's slice of the subject) and lists
 * only the `rest`: recordings whose speaker has no slice of it (fewer than `SLICE_MIN`), and those with
 * no speaker unless they have their own slice (`unlistedSlice`).
 */
export interface SubjectPlan {
  list: readonly Ordinal[];
  outline: boolean;
  rest: readonly Ordinal[];
}

const plans = new WeakMap<Model, Map<SubjectIndex, SubjectPlan>>();

export function subjectPlan(model: Model, s: Subject): SubjectPlan {
  let m = plans.get(model);
  if (!m) plans.set(model, (m = new Map()));
  let p = m.get(s.i);
  if (p) return p;
  const list = canonical(model, model.bySubject(s.i));
  const outline = list.length > OUTLINE_OVER;
  const unlisted = outline && unlistedSlice(model, s);
  const rest = outline ? list.filter((o) => (model.index.sp[o] === null ? !unlisted : speakerTarget(model, model.index.sp[o], s) === null)) : list;
  m.set(s.i, (p = { list, outline, rest }));
  return p;
}

/** Where "this speaker on this subject" lives: the slice, the speaker page when the subject is the
 * speaker's whole catalog, or null (fewer than `SLICE_MIN`, no speaker, or a facet without slices). */
export function speakerTarget(model: Model, id: SpeakerId | null | undefined, s: Subject): string | null {
  const sp = model.speaker(id);
  if (!sp) return null;
  const cat = catalog(model, sp.id);
  const n = sliceCount(cat, s.i);
  if (n >= SLICE_MIN && n < cat.rows.length) return slicePath(sp, s);
  return n > 0 && n === cat.rows.length ? sp.path : null;
}

/**
 * Every speaker of a subject, largest first. A speaker with a slice of it links there, with the
 * slice's count; the others link to `fallback(id)` (their group in the list below), else are plain
 * text, with their count in the list. "Speaker not listed" comes last.
 */
function subjectSpeakers(ctx: Ctx, model: Model, s: Subject, list: readonly Ordinal[], fallback: (id: SpeakerId | null) => string | null): string {
  const items = speakerCounts(model, list).map(([id, n]) => {
    const sp = model.speaker(id)!;
    const target = speakerTarget(model, id, s);
    const count = target ? sliceCount(catalog(model, id), s.i) : n;
    // No page holds exactly his rows here (and no group below): the name without a link, so the count never opens his whole catalog.
    const href = target ?? fallback(id);
    const name = ctx.pick(sp.name_he, sp.name_en) || ctx.label(sp);
    return [href ? `<a href="${ctx.esc(href)}">${name}</a>` : name, count] as [string, number];
  });
  items.sort((a, b) => b[1] - a[1]);
  // "Speaker not listed" last: its slice when it has one, else its group in the list below.
  const none = list.filter((o) => model.index.sp[o] === null).length;
  if (none) {
    const slice = unlistedSlice(model, s);
    const href = slice ? UNLISTED + s.path : fallback(null);
    const label = ctx.ui(...S.noSpeaker);
    items.push([href ? `<a href="${ctx.esc(href)}">${label}</a>` : label, slice ? sliceCount(catalog(model, null), s.i) : none]);
  }
  return countChips(ctx, items);
}

/** The shared subject page: heading, aliases, lede, `top` and the speakers (page 1), then the grouped
 * paged list, or on a large subject only the recordings no speaker slice holds (`subjectPlan`). */
export function renderSubject(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>, spec: SubjectPageSpec = {}): string {
  const s = model.subjects[route.data.item]!;
  const { page, pages } = route.data;
  const base = s.path;
  const plan = subjectPlan(model, s);
  const g: Grouping = plan.outline ? { ...bySpeaker(ctx, model, s), anchors: true } : spec.grouping ?? { ...bySpeaker(ctx, model, s), anchors: true };
  const all = sortGrouped(model, plan.outline ? plan.rest : plan.list, g);
  const rows = slicePage(all, page);
  const anchored = g.anchors ? groupsOf(all, g) : [];
  const anchorOf = (id: SpeakerId | null) => {
    const x = anchored.find((a) => a.key === String(id ?? ''));
    return x ? `${page === x.page ? '' : pagePath(base, x.page)}#${groupId(x.key)}` : null;
  };
  const aliases = s.aliases.filter((a) => a !== s.label_he && a !== s.label_en).slice(0, 8);
  const speakers = subjectSpeakers(ctx, model, s, plan.list, anchorOf);
  const note = plan.outline
    ? `<p class="note">${ctx.ui(
        `Too many recordings for one list: pick a part or a speaker below. Each speaker opens only his recordings on this.${plan.rest.length ? ` Speakers with fewer than ${SLICE_MIN} are listed below.` : ''}`,
        `יותר מדי הקלטות לרשימה אחת: בחרו חלק או מגיד שיעור למטה. כל מגיד שיעור פותח רק את הקלטותיו בזה.${plan.rest.length ? ` מגידי שיעור עם פחות מ־${SLICE_MIN} מופיעים למטה.` : ''}`,
      )}</p>`
    : '';
  const listHead = plan.outline ? ctx.ui('Other recordings', 'הקלטות נוספות') : (spec.listHead ?? ctx.ui('Recordings', 'הקלטות'));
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
    (page === 1 ? note + (spec.top ?? '') + section(ctx.ui('Speakers', 'מגידי שיעור'), speakers) : '') +
    (rows.length
      ? `<section><h2>${listHead}${plan.outline ? ` <span class="count">${ctx.count(all.length)}</span>` : ''}${pageNote(ctx, page, pages)}</h2>${groupedList(ctx, model, rows, g)}${pager(ctx, base, page, pages)}</section>`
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

/** Routes for every page of each subject (paged on what it lists: `subjectPlan`). */
export function subjectRoutes(model: Model, subjects: readonly Subject[]): Route<Paged<SubjectIndex>>[] {
  return subjects.flatMap((s) => {
    const p = subjectPlan(model, s);
    return pagedRoutes(s.path, s.i, (p.outline ? p.rest : p.list).length);
  });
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

/** Count bands of `speakerChips` over `SPEAKER_BANDS_OVER` speakers. */
const BANDS: readonly [number, readonly [string, string]][] = [
  [100, ['100 recordings or more', '100 הקלטות ומעלה']],
  [10, ['10 to 99', '10 עד 99']],
  [1, ['Fewer than 10', 'פחות מ־10']],
];
const SPEAKER_BANDS_OVER = 40;

/** Every speaker of a list with his count, largest first; over `SPEAKER_BANDS_OVER` speakers, under
 * count bands (100 or more, 10–99, fewer than 10). The count is plain text: it counts rows of this list,
 * which no single page holds. */
export function speakerChips(ctx: Ctx, model: Model, list: readonly Ordinal[]): string {
  const counts = speakerCounts(model, list);
  const chips = (l: readonly [number, number][]) =>
    `<ul class="chips">${l
      .map(([id, n]) => {
        const sp = model.speaker(id)!;
        return `<li>${ctx.link(sp, ctx.pick(sp.name_he, sp.name_en))} <span class="count">${ctx.count(n)}</span></li>`;
      })
      .join('')}</ul>`;
  if (!counts.length) return '';
  if (counts.length <= SPEAKER_BANDS_OVER) return chips(counts);
  return BANDS.map(([min, label], k) => {
    const max = k ? BANDS[k - 1]![0] : Infinity;
    const l = counts.filter(([, n]) => n >= min && n < max);
    return l.length ? `<h3>${ctx.ui(...label)} <span class="count">${ctx.ui(`${l.length} speakers`, `${l.length} מגידי שיעור`)}</span></h3>${chips(l)}` : '';
  }).join('');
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

const catalogs = new WeakMap<Model, Map<SpeakerId | null, Catalog>>();

/** A speaker's catalog; `null`: the rows with no speaker ("Speaker not listed"). */
export function catalog(model: Model, id: SpeakerId | null): Catalog {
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

/** The "Speaker not listed" pseudo-speaker's path: its slices are `/speakers/unlisted<subject path>`. */
export const UNLISTED = '/speakers/unlisted';
/** Does a subject have an unlisted slice? When its page is an outline (over `OUTLINE_OVER`) and at
 * least `SLICE_MIN` of its recordings have no speaker: they leave the page's own list for the slice. */
export function unlistedSlice(model: Model, s: Subject): boolean {
  return canonical(model, model.bySubject(s.i)).length > OUTLINE_OVER && sliceCount(catalog(model, null), s.i) >= SLICE_MIN;
}
/** Every subject with an unlisted slice, largest first. */
export function unlistedSlices(model: Model): Subject[] {
  const cat = catalog(model, null);
  return [...cat.by.keys()]
    .map((i) => model.subjects[i]!)
    .filter((s) => unlistedSlice(model, s))
    .sort((a, b) => sliceCount(cat, b.i) - sliceCount(cat, a.i) || a.i - b.i);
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

// ---------------------------------------------------------------------------
// Series grouped (sefer pages by speaker, speaker pages by sefer, the series index)
// ---------------------------------------------------------------------------

const seriesCache = new WeakMap<Model, Map<string, Ordinal[]>>();
/**
 * What a series page lists, in series order: every row but a copy whose canonical recording is in
 * the same series (a tier-A cluster member, or a teacher file whose `duplicate_of` is). A copy whose
 * canonical is elsewhere stays: it is this series' own part. Counts of a series use this length.
 */
export function seriesRows(model: Model, s: Series): Ordinal[] {
  let m = seriesCache.get(model);
  if (!m) seriesCache.set(model, (m = new Map()));
  let l = m.get(s.id);
  if (l) return l;
  const set = new Set(s.r);
  l = s.r.filter((o) => {
    const c = model.index.c[o];
    if (c !== null && c !== undefined && set.has(c)) return false;
    const dup = model.rows[o]!.teacher?.duplicate_of;
    const d = dup ? model.recording(dup) : undefined;
    return !(d && set.has(d.o));
  });
  m.set(s.id, l);
  return l;
}

/** The top-level work a series is on (Tanya for a Likkutei Amarim series), or undefined. */
export function topWork(model: Model, s: Series): Subject | undefined {
  const w = model.subject(s.work);
  return w ? model.ancestors(w.i).find((a) => a.facet === 'work') : undefined;
}

export interface SeriesGroup {
  key: string;
  /** Heading HTML. */
  head: string;
  series: Series[];
}

/** Series of one work part together (the part with the most recordings first), then largest first. */
function bySeriesWork(l: readonly Series[]): (a: Series, b: Series) => number {
  const size = new Map<string, number>();
  for (const s of l) size.set(s.work ?? '', (size.get(s.work ?? '') ?? 0) + s.count);
  return (a, b) => {
    const wa = a.work ?? '';
    const wb = b.work ?? '';
    return wa === wb ? b.count - a.count || (a.id < b.id ? -1 : 1) : size.get(wb)! - size.get(wa)! || (wa < wb ? -1 : 1);
  };
}

/** Series grouped by `key`, groups by their recordings (largest first, `''` last); inside a group, series of one part together. */
export function groupSeries(list: readonly Series[], key: (s: Series) => string, head: (key: string, series: Series[]) => string): SeriesGroup[] {
  const m = new Map<string, Series[]>();
  for (const s of list) {
    const k = key(s);
    let l = m.get(k);
    if (!l) m.set(k, (l = []));
    l.push(s);
  }
  const sum = (l: Series[]) => l.reduce((n, s) => n + s.count, 0);
  return [...m]
    .map(([k, l]) => ({ key: k, head: head(k, l), series: l.sort(bySeriesWork(l)) }))
    .sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || sum(b.series) - sum(a.series) || (a.key < b.key ? -1 : 1));
}

/** Groups as a tree: each heading with its series count, its series as chips one level down. */
export function seriesTree(ctx: Ctx, model: Model, groups: readonly SeriesGroup[], label: (s: Series) => string): string {
  if (!groups.length) return '';
  return (
    `<ul class="tree">` +
    groups
      .map(
        (g) =>
          `<li>${g.head} <span class="count">${g.series.length === 1 ? ctx.ui('1 series', 'סדרה אחת') : ctx.ui(`${g.series.length} series`, `${g.series.length} סדרות`)}</span>` +
          `<ul class="chips">${g.series.map((s) => `<li>${ctx.link(s, label(s))} <span class="count">${ctx.count(seriesRows(model, s).length)}</span></li>`).join('')}</ul></li>`,
      )
      .join('') +
    `</ul>`
  );
}
