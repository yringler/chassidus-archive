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
import { type ClassRound, type Facet, isRebbe, type Ordinal, type Series, type Sid, type Speaker, type SpeakerId, type Subject, type SubjectIndex, type Totals } from '@tlt/data/types';
import type { Crumb, Ctx, Model, RecordingRowOptions, Route } from '../../build/contract';
import { FACET_NAMES, LANG_NAMES, S } from '../../build/strings';
import { aidRows } from './aids';
import { subjectLangs } from './langs';
import { dayText, type Entry, folds, partStrip, type Sec, expandAll, hebYear, INDEX_OVER, monthGrid, plainText, recCount, sectionIndex, secs, sibs, TRIGGER, type Teach, unlink, whoTable, yearCalGrid, yearGrid } from './secs';
export { TRIGGER } from './secs';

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

/** Why a list is paged (R10): its groups do not split it further. */
export const pagedWhy = (ctx: Ctx): string =>
  `<p class="count" data-paged-why>${ctx.ui(
    'Two pages of 200: the groups below are in order across both pages, and no narrower page holds them yet.',
    'שני עמודים של 200: הקבוצות למטה ממשיכות לפי הסדר בשני העמודים, ועדיין אין דף מצומצם יותר שמכיל אותן.',
  )}</p>`;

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
  // Copies, teacher-file duplicates (the same file in a second folder) and zichronos copies (index `dup`)
  // are left out of lists, and so is a zichronos piece (index `pc`) whose full recording the list also
  // holds: it is reached from that recording. The same rule as the headline totals (types.ts `Totals`).
  const dup = model.index.dup;
  const pc = model.index.pc;
  const inList = pc ? new Set(list) : null;
  const c = list.filter((o) => {
    if (model.index.c[o] !== null || model.rows[o]!.flags.includes('teacher_duplicate') || dup?.[o] === 1) return false;
    const full = pc?.[o];
    return full == null || !inList!.has(full);
  });
  return c.length ? c : [...list];
}

/** Rows sorted so that a class's parts stay together in class order (classes placed by their
 * earliest part), then by part number, then ordinal. A row in no class stands where its series
 * has it (`Series.r`), the series placed by its earliest row: the ordinal of a video says nothing. */
export function classOrder(model: Model, a: Ordinal, b: Ordinal): number {
  const ka = classKey(model, a);
  const kb = classKey(model, b);
  return ka[0] - kb[0] || ka[1] - kb[1] || (model.rows[a]!.part_no ?? 0) - (model.rows[b]!.part_no ?? 0) || a - b;
}

const unitFirst = new WeakMap<Model, Map<number, number>>();
function classKey(model: Model, o: Ordinal): [number, number] {
  const ref = model.rows[o]!.units[0];
  if (!ref) return seriesKey(model, o);
  let m = unitFirst.get(model);
  if (!m) unitFirst.set(model, (m = new Map()));
  let first = m.get(ref.uid);
  if (first === undefined) m.set(ref.uid, (first = Math.min(...(model.unit(ref.uid)?.r ?? [o]))));
  return [first, ref.ord];
}

const seriesAt = new WeakMap<Model, Map<string, { first: Ordinal; at: Map<Ordinal, number> }>>();
function seriesKey(model: Model, o: Ordinal): [number, number] {
  const id = model.rows[o]!.series_id;
  if (id === null) return [o, 0];
  let m = seriesAt.get(model);
  if (!m) seriesAt.set(model, (m = new Map()));
  let e = m.get(String(id));
  if (!e) {
    const r = model.seriesById(id)?.r ?? [];
    m.set(String(id), (e = { first: r.reduce((a, b) => Math.min(a, b), Infinity), at: new Map(r.map((x, i) => [x, i])) }));
  }
  const at = e.at.get(o);
  return at === undefined ? [o, 0] : [e.first, at];
}

/** A group key per row; rows with the same key are listed under one heading. */
export interface Grouping {
  key(o: Ordinal): string;
  /** Heading HTML of a group (`''`: no heading). Links in it are dropped from the summary: put them in `links`. */
  head(key: string): string;
  /** Links shown as the group's first line (the speaker's page, his slice of the subject). */
  links?(key: string, n: number): string;
  /** Order of the groups: lower first. Default: by size, largest first. */
  rank?(key: string, size: number): number;
  /** Order inside a group (default: `classOrder`). */
  within?(a: Ordinal, b: Ordinal): number;
  /** Row options for a row in the group. */
  row?(o: Ordinal, key: string): RecordingRowOptions;
  /** Kept for callers; every group has an id now (`id`, default `groupId`). */
  anchors?: boolean;
  /** Anchor id of a group (default `groupId(key)`). */
  id?(key: string): string;
  /** A second level: a group whose rows have two or more sub keys is split under subheadings. */
  sub?: SubGrouping;
  /** The groups read in their own order (years, days, parts): a one-row group stays in place as a row. Otherwise one-row groups are gathered into one trailing group. */
  ordered?: boolean;
  /** Row options of a row gathered into the trailing group (default: the group's label as the lead). */
  single?(o: Ordinal, key: string): RecordingRowOptions;
  /** Heading of the trailing group (default "One recording each"). */
  singlesHead?: (n: number) => string;
  /** Groups above the trailing group at most (the rest join it). */
  maxGroups?: number;
  /** A level above the groups (a group's month, decade, work): consecutive groups with one outer key are nested under it. */
  outer?: OuterGrouping;
}

/** The level above a grouping's groups (C2 nesting, two levels at most). */
export interface OuterGrouping {
  key(groupKey: string): string;
  head(outerKey: string): string;
  id(outerKey: string): string;
  links?(outerKey: string, n: number): string;
}

/** Subheadings inside a group (a speaker's series on a chapter page). */
export interface SubGrouping {
  key(o: Ordinal): string;
  /** Heading HTML of a subgroup. */
  head(key: string): string;
  /** Order of the subgroups inside a group: lower first. */
  rank(key: string): number;
}

/** The sub key of a zichronos.app row in no series: its own subheading, named after the source (`bySeries`). */
export const ZICHRONOS_SUB = 'zichronos';

/** Split a group by series: the largest series first, then zichronos.app's recordings under their own
 * subheading (they have no series; the heading links to the source's hub), rows in no series last. */
export function bySeries(ctx: Ctx, model: Model): SubGrouping {
  return {
    key: (o) => {
      const r = model.rows[o]!;
      return String(r.series_id ?? (r.src === 'zichronos' ? ZICHRONOS_SUB : ''));
    },
    head: (k) => {
      if (k === ZICHRONOS_SUB) return `<a href="/sources/zichronos">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a> <span class="count">zichronos.app</span>`;
      const se = k ? model.seriesById(k) : undefined;
      if (!se) return ctx.ui('Not in a series', 'לא בסדרה');
      return ctx.link(se, ctx.seriesTitle(se, { speaker: se.speaker_id }) || ctx.seriesTitle(se)) + ` <span class="count">${ctx.ui('series', 'סדרה')}</span>`;
    },
    rank: (k) => (k === ZICHRONOS_SUB ? 0 : k ? -(model.seriesById(k)?.count ?? 0) : 1e9),
  };
}

/** A teacher's classes on one chapter or maamar from which on each round he taught it stands apart. */
const ROUNDS_OVER = 10;

/**
 * The teachers who have rounds (`RecordingDetail.round`) of `s` to list one by one among `rows`: two or more, and either more
 * than `ROUNDS_OVER` classes, or a source's series that holds more than one of them, whose title would stand over all.
 */
export function roundSpeakers(model: Model, rows: readonly Ordinal[], s: Subject): Set<SpeakerId> {
  const by = new Map<SpeakerId, { n: number; rounds: Set<string>; series: Map<string, string>; mixed: boolean }>();
  for (const o of rows) {
    const r = model.rows[o]!;
    if (r.speaker_id === null) continue;
    let e = by.get(r.speaker_id);
    if (!e) by.set(r.speaker_id, (e = { n: 0, rounds: new Set(), series: new Map(), mixed: false }));
    e.n++;
    if (r.round?.about !== s.sid) continue;
    e.rounds.add(r.round.key);
    if (r.series_id === null) continue;
    const id = String(r.series_id);
    if ((e.series.get(id) ?? r.round.key) !== r.round.key) e.mixed = true;
    e.series.set(id, r.round.key);
  }
  return new Set([...by].filter(([, e]) => e.rounds.size > 1 && (e.n > ROUNDS_OVER || e.mixed)).map(([id]) => id));
}

/** Split a teacher's group on `s` by the rounds he taught it in, in their order; the rest, and
 * every other teacher's, by series (`bySeries`). */
export function byRound(ctx: Ctx, model: Model, rows: readonly Ordinal[], s: Subject): SubGrouping {
  const series = bySeries(ctx, model);
  const speakers = roundSpeakers(model, rows, s);
  if (!speakers.size) return series;
  const rounds = new Map<string, ClassRound>();
  const PRE = 'round-';
  for (const o of rows) {
    const r = model.rows[o]!.round;
    if (r?.about === s.sid) rounds.set(PRE + r.key, r);
  }
  return {
    key: (o) => {
      const r = model.rows[o]!;
      return r.round?.about === s.sid && speakers.has(r.speaker_id!) ? PRE + r.round.key : series.key(o);
    },
    head: (k) => {
      const r = rounds.get(k);
      return r ? ctx.ui(r.en, r.he) : series.head(k);
    },
    // Below every series: `bySeries` ranks the largest first, by a negative count.
    rank: (k) => {
      const r = rounds.get(k);
      return r ? -1e6 + r.ord : series.rank(k);
    },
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

/** Anchor id of a group of a grouping. */
export const idOf = (g: Grouping, key: string): string => (g.id ? g.id(key) : groupId(key));
/** Id of the trailing group of one-row groups. */
export const SINGLES_ID = 'g-singles';

/** Consecutive runs of one key. */
function runsOf(list: readonly Ordinal[], key: (o: Ordinal) => string): { key: string; rows: Ordinal[] }[] {
  const out: { key: string; rows: Ordinal[] }[] = [];
  for (const o of list) {
    const k = key(o);
    const last = out[out.length - 1];
    if (last && last.key === k) last.rows.push(o);
    else out.push({ key: k, rows: [o] });
  }
  return out;
}

const hoursOf = (model: Model, rows: readonly Ordinal[]): number => Math.round(rows.reduce((s, o) => s + (model.rows[o]!.duration_s ?? 0), 0) / 360) / 10;
/** "25 recordings · 14.2 h" for a group's summary. */
export const groupMeta = (ctx: Ctx, model: Model, rows: readonly Ordinal[]): string => {
  const h = hoursOf(model, rows);
  return recCount(ctx, rows.length) + (h >= 0.1 ? ` · ${ctx.hours(h)}` : '');
};

/** How a grouped list renders on one page. */
export interface ListView {
  /** Row options for every row. */
  opts?: RecordingRowOptions;
  /** Force groups closed or open (default: closed when the page holds more than `TRIGGER` rows in 3+ groups). */
  closed?: boolean;
  /** Heading level of the groups (default 3). */
  level?: 2 | 3;
  /** Base path and page of a paged list (index entries on the other page link across). */
  base?: string;
  page?: number;
}

export interface GroupedBlock {
  /** The groups of the current page (`<div class="groups">`, with "Expand all" when closed). */
  html: string;
  /** One index entry per group, across every page of the list. */
  entries: Entry[];
  /** Groups (`details[data-sec]`, nested ones included) on the current page. */
  groups: number;
  closed: boolean;
}

/**
 * A list already sorted by `sortGrouped`, as collapsible groups (C2) with index entries (C1).
 * `all` is the whole list; the current page (`view.page`, 200 rows a page) is rendered.
 * - groups are `<details data-sec id>`, closed when the page triggers;
 * - one-row groups are never their own group: in an ordered grouping the row stays in place with
 *   the group's label as its lead and its id; otherwise they (and groups beyond `maxGroups`) are
 *   gathered into one trailing group, each row keeping its group's id. "One-row" is by the whole
 *   list: a larger group that a page boundary leaves one row of keeps its own group on that page;
 * - with `g.outer`, consecutive groups are nested under their outer group.
 */
export function groupedBlock(ctx: Ctx, model: Model, all: readonly Ordinal[], g: Grouping, view: ListView = {}): GroupedBlock {
  const page = view.page ?? 1;
  const pages = view.base !== undefined ? pageCount(all.length) : 1;
  const entries: Entry[] = [];
  let html = '';
  let groups = 0;
  let closed = false;
  // Rows per group over the whole list: a page boundary can leave one row of a larger group on a page.
  const sizes = new Map<string, number>();
  for (const o of all) {
    const k = g.key(o);
    sizes.set(k, (sizes.get(k) ?? 0) + 1);
  }
  for (let p = 1; p <= pages; p++) {
    const rows = pages > 1 ? slicePage(all, p) : [...all];
    const here = p === page;
    const r = planPage(ctx, model, rows, g, sizes, view, here, view.base !== undefined && p !== page ? pagePath(view.base, p) : '');
    entries.push(...r.entries);
    if (here) {
      html = r.html;
      groups = r.groups;
      closed = r.closed;
    }
  }
  return { html, entries, groups, closed };
}

function planPage(ctx: Ctx, model: Model, rows: readonly Ordinal[], g: Grouping, sizes: ReadonlyMap<string, number>, view: ListView, render: boolean, prefix: string): GroupedBlock {
  const opts = view.opts ?? {};
  const runs = runsOf(rows, g.key);
  // Closed when the rows and their headings would pass two screens (series subheadings count too).
  const subHeads = g.sub ? runs.reduce((n, r) => { const k = runsOf(r.rows, g.sub!.key).length; return n + (k > 1 ? k : 0); }, 0) : 0;
  const closed = view.closed ?? (rows.length * 33 + runs.length * 60 + subHeads * 30 > 800 && rows.length > 12);
  const level = view.level ?? 3;
  const label = (k: string) => unlink(g.head(k)) || ctx.ui('Other recordings', 'הקלטות נוספות');
  const rowHtml = (o: Ordinal, k: string, extra: RecordingRowOptions = {}, id?: string) => {
    const h = ctx.recordingRow(o, { ...opts, ...(g.row ? g.row(o, k) : {}), ...extra });
    return id ? h.replace('<li class="rec"', `<li class="rec" id="${id}"`) : h;
  };
  // Rows of a group, split under series subheadings when they fall in two or more.
  const body = (run: { key: string; rows: Ordinal[] }) => {
    if (!render) return '';
    const sub = g.sub;
    const parts = sub ? runsOf(run.rows, sub.key) : [run];
    if (!sub || parts.length < 2) return `<ol class="recs">${run.rows.map((o) => rowHtml(o, run.key)).join('')}</ol>`;
    return parts.map((s) => `<div class="sub"><h4 class="sub-h">${sub.head(s.key)}</h4><ol class="recs">${s.rows.map((o) => rowHtml(o, run.key)).join('')}</ol></div>`).join('');
  };
  const entries: Entry[] = [];
  let groups = 0;
  const href = (id: string) => `${prefix}#${id}`;
  // A long group on a closed page opens onto its series (two or more), else onto runs of 25.
  const SPLIT = 25;
  const subSecs = (run: { key: string; rows: Ordinal[] }, id: string): { secs: Sec[]; entries: Entry[] } | null => {
    if (!closed || run.rows.length <= SPLIT) return null;
    const sub = g.sub;
    const parts = sub ? runsOf(run.rows, sub.key) : [];
    const out: Sec[] = [];
    if (sub && parts.length >= 2 && parts.length <= 40) {
      // A series with one recording here is no group of its own: three or more of them share one, at the end.
      const ones = parts.filter((p) => p.key !== '' && p.rows.length === 1);
      const gather = ones.length >= 3;
      for (const p of parts) {
        if (gather && ones.includes(p)) continue;
        const h = sub.head(p.key);
        out.push({ id: `${id}-s${p.key || 'none'}`, label: h.replace(/ <span class="count">.*?<\/span>$/, ''), n: p.rows.length, meta: groupMeta(ctx, model, p.rows), links: linksOf(h), body: render ? `<ol class="recs">${p.rows.map((o) => rowHtml(o, run.key)).join('')}</ol>` : '' });
      }
      if (gather) {
        const rs = ones.flatMap((p) => p.rows);
        out.push({
          id: `${id}-singles`,
          label: ctx.ui(`Series with one recording here (${rs.length})`, `סדרות עם הקלטה אחת כאן (${rs.length})`),
          n: rs.length,
          meta: groupMeta(ctx, model, rs),
          body: render ? `<ol class="recs">${ones.map((p) => rowHtml(p.rows[0]!, run.key, { lead: unlink(sub.head(p.key).replace(/ <span class="count">.*?<\/span>$/, '')) })).join('')}</ol>` : '',
        });
      }
    } else {
      for (let k = 0; k < run.rows.length; k += SPLIT) {
        const part = run.rows.slice(k, k + SPLIT);
        const first = model.rows[part[0]!]!;
        out.push({
          id: `${id}-p${k + 1}`,
          label: ctx.ui(`${k + 1}–${k + part.length}`, `${k + 1}–${k + part.length}`) + (first.title ? ` <span class="sec-first">${ctx.text(first.title, first.l)}</span>` : ''),
          n: part.length,
          meta: groupMeta(ctx, model, part),
          body: render ? `<ol class="recs" start="${k + 1}">${part.map((o) => rowHtml(o, run.key)).join('')}</ol>` : '',
        });
      }
    }
    return { secs: out, entries: out.map((x) => ({ href: href(x.id), label: unlink(x.label.replace(/ <span class="sec-first">.*$/, '')), n: x.n })) };
  };

  // One level of runs as HTML; entries pushed to `into`.
  const level1 = (list: { key: string; rows: Ordinal[] }[], into: Entry[], lv: 2 | 3 | 4, sfx = '', canSplit = false): string => {
    // By the group's size over all pages: the last row of a group cut by a page boundary is not a one-row group.
    const whole = (r: { key: string; rows: Ordinal[] }) => sizes.get(r.key) ?? r.rows.length;
    // Such a group stays its own on both pages, ahead of the `max` cut, so that its entries add up.
    const cut = (r: { key: string; rows: Ordinal[] }) => r.rows.length < whole(r);
    const singles = g.ordered ? [] : list.filter((r) => whole(r) === 1);
    const big = g.ordered ? list : list.filter((r) => whole(r) > 1);
    const max = g.maxGroups ?? 40;
    const gatherAll = !g.ordered && (singles.length >= 3 || big.length > max);
    const kept = gatherAll ? [...big].sort((a, b) => Number(cut(b)) - Number(cut(a)) || whole(b) - whole(a)).slice(0, singles.length ? max - 1 : max) : list;
    const keptSet = new Set(kept);
    const gathered = gatherAll ? list.filter((r) => !keptSet.has(r)) : [];
    let out = '';
    let flat: string[] = [];
    const flush = () => {
      if (flat.length) out += `<ol class="recs">${flat.join('')}</ol>`;
      flat = [];
    };
    for (const run of list) {
      if (!keptSet.has(run)) continue;
      const id = idOf(g, run.key);
      if (run.rows.length === 1 && (g.ordered || !gatherAll)) {
        if (g.ordered) {
          // In place: the row, led by the group's label, carries the group's id.
          into.push({ href: href(id), label: label(run.key), n: 1 });
          if (render) flat.push(rowHtml(run.rows[0]!, run.key, { lead: label(run.key) }, id));
          continue;
        }
      }
      flush();
      const split = canSplit ? subSecs(run, id) : null;
      const links = g.links?.(run.key, run.rows.length) ?? linksOf(g.head(run.key));
      groups += 1 + (split?.secs.length ?? 0);
      // A group on the other page of a paged list is one entry here: its parts are listed in that page's index.
      into.push({ href: href(id), label: label(run.key), n: run.rows.length, ...(split && !prefix ? { kids: split.entries } : {}) });
      if (render)
        // The only group opens onto its closed parts, in a div of their own so that three or more
        // closed ones sit side by side (page.css: a <details> is not a grid container there).
        out += secs(ctx, [{ id, label: g.head(run.key) || label(run.key), n: run.rows.length, meta: groupMeta(ctx, model, run.rows), links, body: split ? `<div class="sec-kids">${secs(ctx, split.secs, { closed, level: Math.min(4, lv + 1) as 3 | 4 })}</div>` : body(run), ...(split && list.length === 1 ? { open: true } : {}) }], { closed, level: lv });
    }
    flush();
    if (gathered.length) {
      const n = gathered.reduce((s, r) => s + r.rows.length, 0);
      const allSingle = gathered.every((r) => r.rows.length === 1);
      groups++;
      const head = g.singlesHead ? g.singlesHead(gathered.length) : allSingle ? ctx.ui(`One recording each (${gathered.length})`, `הקלטה אחת לכל אחד (${gathered.length})`) : ctx.ui(`Others (${gathered.length})`, `אחרים (${gathered.length})`);
      into.push({ href: href(SINGLES_ID + sfx), label: head, n });
      if (render) {
        const rowsH = gathered.flatMap((r) => r.rows.map((o, k) => rowHtml(o, r.key, g.single ? g.single(o, r.key) : { lead: label(r.key) }, k === 0 ? idOf(g, r.key) : undefined)));
        out += secs(ctx, [{ id: SINGLES_ID + sfx, label: head, n, meta: groupMeta(ctx, model, gathered.flatMap((r) => r.rows)), body: `<ol class="recs">${rowsH.join('')}</ol>` }], { closed, level: lv });
      }
    }
    return out;
  };

  let html: string;
  // One outer group on a page (a month page by month) adds nothing: drop the outer level.
  if (g.outer && new Set(runs.map((r) => g.outer!.key(r.key))).size > 1) {
    const outer = g.outer;
    const outs: { key: string; runs: { key: string; rows: Ordinal[] }[] }[] = [];
    // One group per outer key, in order of first appearance (a stray key later joins its group).
    for (const r of runs) {
      const ok = outer.key(r.key);
      const at = outs.find((x) => x.key === ok);
      if (at) at.runs.push(r);
      else outs.push({ key: ok, runs: [r] });
    }
    const none = outs.findIndex((x) => x.key === '');
    if (none >= 0) outs.push(...outs.splice(none, 1));
    html = '';
    for (const o of outs) {
      const n = o.runs.reduce((s, r) => s + r.rows.length, 0);
      const kids: Entry[] = [];
      const id = outer.id(o.key);
      const inner = level1(o.runs, kids, (level + 1) as 3 | 4, `-${id}`);
      groups++;
      entries.push({ href: href(id), label: unlink(outer.head(o.key)), n, ...(prefix ? {} : { kids }) });
      if (render)
        html += secs(ctx, [{ id, label: outer.head(o.key), n, meta: groupMeta(ctx, model, o.runs.flatMap((r) => r.rows)), links: outer.links?.(o.key, n) ?? linksOf(outer.head(o.key)), body: inner }], { closed, level });
    }
  } else html = level1(runs, entries, level, '', true);
  return {
    html: render ? (closed ? `<p class="sec-bar">${expandAll(ctx)}</p>` : '') + `<div class="groups"${rows.length > 50 ? ' data-filter' : ''}>${html}</div>` : '',
    entries,
    groups,
    closed,
  };
}

/** The links of a heading (`<a>` elements), as the group's first line. */
const linksOf = (head: string): string => (head.match(/<a\b[^>]*>.*?<\/a>/g) ?? []).join(' ');

/** A list already sorted by `sortGrouped`, rendered as consecutive groups (C2). Filterable over 50 rows. */
export function groupedList(ctx: Ctx, model: Model, list: readonly Ordinal[], g: Grouping, opts: RecordingRowOptions = {}, view: Omit<ListView, 'opts'> = {}): string {
  if (!list.length) return '';
  return groupedBlock(ctx, model, list, g, { ...view, opts }).html;
}

/** The index for a grouped block: C1 when it has more than `INDEX_OVER` groups (entries counted with their nested ones), else ''. */
export function blockIndex(ctx: Ctx, b: GroupedBlock, o: { force?: boolean; head?: string } = {}): string {
  const n = b.entries.reduce((s, e) => s + 1 + (e.kids?.length ?? 0), 0);
  if (!o.force && n <= INDEX_OVER) return '';
  // Over 40 lines (row 26: was 60), the top level only (letters, decades): their groups name the rest.
  const es = n > 40 && b.entries.length > 1 ? b.entries.map((e) => ({ ...e, kids: [] })) : b.entries;
  return sectionIndex(ctx, es, o.head ? { head: o.head } : {});
}

/**
 * An ordered list (a class's parts, a series) over `TRIGGER` rows as closed runs of 25 (C2) under a
 * part strip (C6): "26–50" with the first part's title. Numbering goes on from `start`. Up to
 * `TRIGGER` rows: one plain numbered list. `cls` is the class of the lists (`recs parts`).
 */
export function orderedChunks(ctx: Ctx, model: Model, list: readonly Ordinal[], o: { start?: number; row?: (o: Ordinal) => RecordingRowOptions; cls?: string; size?: number; id?: string; strip?: boolean } = {}): string {
  const start = o.start ?? 1;
  const cls = o.cls ?? 'recs';
  const row = (x: Ordinal) => ctx.recordingRow(x, o.row ? o.row(x) : {});
  const filt = list.length > 50 ? ' data-filter' : '';
  if (list.length <= 25) return `<ol class="${cls}"${start > 1 ? ` start="${start}"` : ''}${filt}>${list.map(row).join('')}</ol>`;
  const size = o.size ?? 25;
  const pre = o.id ?? 'p';
  const parts: Sec[] = [];
  for (let k = 0; k < list.length; k += size) {
    const part = list.slice(k, k + size);
    const from = start + k;
    const to = from + part.length - 1;
    const first = model.rows[part[0]!]!;
    parts.push({
      id: `${pre}-${from}`,
      label: `${from}–${to}` + (first.title ? ` <span class="sec-first">${ctx.text(first.title, first.l)}</span>` : ''),
      n: part.length,
      meta: groupMeta(ctx, model, part),
      body: `<ol class="${cls}" start="${from}">${part.map(row).join('')}</ol>`,
    });
  }
  return (
    (o.strip === false ? `<p class="sec-bar">${expandAll(ctx)}</p>` : partStrip(ctx, parts.map((p) => ({ from: Number(p.id.slice(pre.length + 1)), to: Number(p.id.slice(pre.length + 1)) + p.n - 1, href: `#${p.id}` })))) +
    `<div class="groups"${filt}>${secs(ctx, parts, { closed: true })}</div>`
  );
}

/** A plain ordered list of recordings (series and folder order). */
export function plainList(ctx: Ctx, list: readonly Ordinal[], opts: (o: Ordinal, k: number) => RecordingRowOptions = () => ({}), start = 1): string {
  if (!list.length) return '';
  return `<ol class="recs"${start > 1 ? ` start="${start}"` : ''}${list.length > 50 ? ' data-filter' : ''}>${list.map((o, k) => ctx.recordingRow(o, opts(o, k))).join('')}</ol>`;
}

/** The Rebbe's own rows, in a list by speaker (a speaker id as text, '' for none): he comes first, never ranked among the teachers. */
export const rebbeKey = (model: Model, k: string): boolean => k !== '' && isRebbe(model.speaker(Number(k)));

/** Breadcrumbs above a speaker's own page. The Rebbe is not under "Speakers", and Sicha Yomi is under the Rebbe. */
export function speakerTrail(ctx: Ctx, model: Model, sp: Speaker | undefined): Crumb[] {
  if (sp?.role === 'rebbe') return [];
  if (sp?.role === 'rebbe_collection') {
    const r = model.speakers.find((x) => x.role === 'rebbe');
    return r ? [{ label: ctx.label(r), href: r.path, name: r.name_en ?? r.name_he ?? `#${r.id}` }] : [];
  }
  return [{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }];
}

/** Group by speaker: the Rebbe first, then largest first, "Speaker not listed" last; the speaker is in the heading, not the rows.
 * On a subject's page (`about`), a speaker with a slice page on it gets a link there as the group's first line. */
export function bySpeaker(ctx: Ctx, model: Model, about?: Subject): Grouping {
  return {
    key: (o) => String(model.index.sp[o] ?? ''),
    head: (k) => {
      const sp = k ? model.speaker(Number(k)) : undefined;
      return sp ? ctx.label(sp) : ctx.ui(...S.noSpeaker);
    },
    links: (k) => {
      const sp = k ? model.speaker(Number(k)) : undefined;
      if (!sp) {
        const u = about && unlistedSlice(model, about);
        return u ? `<a class="slice" href="${ctx.esc(UNLISTED + about.path)}">${sliceLabel(ctx, sliceCount(catalog(model, null), about.i))}</a>` : '';
      }
      const href = about ? sliceHref(model, sp.id, about) : null;
      return ctx.link(sp, ctx.ui('Speaker page', 'דף מגיד השיעור')) + (href ? ` <a class="slice" href="${ctx.esc(href)}">${sliceLabel(ctx, sliceCount(catalog(model, sp.id), about!.i))}</a>` : '');
    },
    id: (k) => `t-${k || 'none'}`,
    rank: (k, n) => (k ? (rebbeKey(model, k) ? -1e9 - n : -n) : 1),
    row: () => ({ speaker: false }),
    single: () => ({ speaker: true }),
    singlesHead: (n) => ctx.ui(`Speakers with one recording (${n})`, `מגידי שיעור עם הקלטה אחת (${n})`),
    sub: about ? byRound(ctx, model, canonical(model, model.bySubject(about.i)), about) : bySeries(ctx, model),
  };
}

/** Anchor id of a subject's group: `y-5739` for a year, `d-03-19` for a day, `m-03` for a month, else `g-<index>`. */
export function subjectId(s: Subject | undefined): string {
  if (!s) return 'g-none';
  const y = /^year:(\d+)$/.exec(s.sid);
  if (y) return `y-${y[1]}`;
  const d = /^cal:(\d\d)-(\d\d)$/.exec(s.sid);
  if (d) return `d-${d[1]}-${d[2]}`;
  const m = /^cal:(\d\d)$/.exec(s.sid);
  if (m) return `m-${m[1]}`;
  return `g-${s.i}`;
}

/** The year of a year subject, or null. */
export const yearOf = (s: Subject | undefined): number | null => {
  const y = s ? /^year:(\d+)$/.exec(s.sid) : null;
  return y ? Number(y[1]) : null;
};

/**
 * The level above subject-keyed groups when there are many: years by decade (`g-y5730`) over 12 year
 * groups, days by month (`g-m03`) over 8 day groups. `keys` are the grouping's keys (subject indexes as strings).
 */
export function subjectOuter(ctx: Ctx, model: Model, keys: readonly string[]): OuterGrouping | undefined {
  const subs = keys.filter(Boolean).map((k) => model.subjects[Number(k)]!);
  if (!subs.length) return undefined;
  // Most keys (80%) must be years or days; the others go to the trailing "not known" / "Other" group.
  const most = (f: (x: Subject) => boolean) => subs.filter(f).length >= 0.8 * subs.length;
  if (subs.length > 12 && most((x) => yearOf(x) !== null)) {
    const dec = (k: string) => {
      const y = k ? yearOf(model.subjects[Number(k)]) : null;
      return y !== null && y !== undefined ? String(Math.floor(y / 10) * 10) : '';
    };
    return {
      key: dec,
      head: (d) => (d ? ctx.ui(`${d}s`, `שנות ה־${d}`) : ctx.ui('Year not known', 'שנה לא ידועה')),
      id: (d) => `g-y${d || 'none'}`,
    };
  }
  if (subs.length > 8 && most((x) => /^cal:\d\d-\d\d$/.test(x.sid))) {
    const month = (k: string) => {
      const sid = k ? model.subjects[Number(k)]!.sid : '';
      return /^cal:\d\d-\d\d$/.test(sid) ? sid.slice(4, 6) : '';
    };
    return {
      key: month,
      head: (m) => {
        const ms = m ? model.subject(`cal:${m}`) : undefined;
        return ms ? ctx.label(ms) : ctx.ui('Other', 'אחר');
      },
      id: (m) => `g-m${m || 'none'}`,
    };
  }
  return undefined;
}

/**
 * Groups of an ordered list by the first letter of their names (Hebrew first), for 40+ groups that
 * neither years nor days divide (a Rebbe's maamarim by opening words). Undefined under 3 letters.
 */
export function letterOuter(ctx: Ctx, model: Model, keys: readonly string[]): OuterGrouping | undefined {
  const subs = keys.filter(Boolean).map((k) => model.subjects[Number(k)]!);
  if (subs.length <= 40) return undefined;
  const first = (s: Subject) => [...(s.label_he || s.label_en || '?').replace(/^[^\p{L}\p{N}]+/u, '')][0]?.toUpperCase() ?? '?';
  const letter = (k: string) => (k ? first(model.subjects[Number(k)]!) : '');
  const n = new Map<string, number>();
  for (const s of subs) n.set(first(s), (n.get(first(s)) ?? 0) + 1);
  // One letter over nearly all of them divides nothing: a sefer's chapters are all "פרק …" but for its introductions.
  if (n.size < 3 || Math.max(...n.values()) > 0.8 * subs.length) return undefined;
  return {
    key: letter,
    head: (l) => (l ? `<bdi lang="${/[\u0590-\u05FF]/.test(l) ? 'he' : 'en'}">${ctx.esc(l)}</bdi>` : ctx.ui('Other', 'אחר')),
    id: (l) => `g-l${l ? l.codePointAt(0) : 'none'}`,
  };
}

/**
 * Groups of an ordered list in runs of ten, for 25+ groups that neither years, days nor first
 * letters divide (a sefer's chapters): "Chapter 1 – Chapter 10". `rank` gives the reading order.
 */
export function rangeOuter(ctx: Ctx, model: Model, keys: readonly string[], rank: (k: string) => number): OuterGrouping | undefined {
  const ks = keys.filter(Boolean).sort((a, b) => rank(a) - rank(b));
  if (ks.length < 25) return undefined;
  const at = new Map(ks.map((k, i) => [k, Math.floor(i / 10)]));
  const name = (k: string | undefined) => (k ? unlink(ctx.label(model.subjects[Number(k)]!)) : '');
  return {
    key: (k) => (k ? String(at.get(k) ?? '') : ''),
    head: (r) => (r ? `${name(ks[Number(r) * 10])} – ${name(ks[Math.min(ks.length, Number(r) * 10 + 10) - 1])}` : ctx.ui('Other', 'אחר')),
    id: (r) => `g-r${r || 'none'}`,
  };
}

/** Leaf entries of an index (nested ones included). */
const leaves = (es: readonly Entry[]): Entry[] => es.flatMap((e) => (e.kids?.length ? leaves(e.kids) : [e]));

/**
 * The index of a grouped block: a calendar grid (C4) when its groups are days, a year grid (C5) when
 * they are 12+ years, else the section index (C1) over `INDEX_OVER` groups. Groups the grid has no cell
 * for (year not known, the trailing group) get a short C1 after it.
 */
export function gridIndex(ctx: Ctx, model: Model, b: GroupedBlock, o: { force?: boolean } = {}): string {
  const all = leaves(b.entries);
  const years = new Map<number, { n: number; href: string; text: string }>();
  const days = new Map<string, Map<number, { n: number; href: string; name: string; text: string }>>();
  for (const e of all) {
    const y = /#y-(\d+)$/.exec(e.href);
    const d = /#d-(\d\d)-(\d\d)$/.exec(e.href);
    if (y) {
      const n = Number(y[1]);
      const ys = model.subject(`year:${n}`);
      years.set(n, { n: e.n, href: e.href, text: ys ? ctx.pick(ys.label_he, ys.label_en) : ctx.ui(String(n), hebYear(n)) });
    } else if (d) {
      let m = days.get(d[1]!);
      if (!m) days.set(d[1]!, (m = new Map()));
      m.set(Number(d[2]), { n: e.n, href: e.href, name: e.label, text: dayText(ctx, Number(d[2])) });
    }
  }
  // Groups the grid does not link to (rows with no year, a year on a day page …) get a short C1 after it.
  const other = (grid: string, head: string) => {
    const linked = new Set([...grid.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&')));
    const left = b.entries.filter((e) => !linked.has(e.href));
    return grid + (left.length ? sectionIndex(ctx, left, { head, id: 'secs-h2' }) : '');
  };
  const dayCount = [...days.values()].reduce((s, m) => s + m.size, 0);
  if (years.size >= 12 && years.size >= all.length - 3) {
    const dec = (d: number) => {
      const ds = b.entries.filter((e) => e.href.endsWith(`#g-y${d}`));
      return ds.find((e) => e.href.startsWith('#')) ?? ds[0] ?? null;
    };
    return other(yearGrid(ctx, years, { decade: dec, label: 'Years' }), ctx.ui('Also', 'עוד'));
  }
  if (dayCount >= 8 && dayCount >= all.length - 3) {
    const MONTHS = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12'];
    const ms = [...days.keys()].sort((a, c) => MONTHS.indexOf(a) - MONTHS.indexOf(c));
    const mLabel = (mm: string) => {
      const s = model.subject(`cal:${mm}`);
      return s ? ctx.label(s) : mm;
    };
    if (ms.length === 1) {
      const mm = ms[0]!;
      return other(monthGrid(ctx, { label: plainText(mLabel(mm)), days: days.get(mm)! }), ctx.ui('Also', 'עוד'));
    }
    const months = ms.map((mm) => {
      const d = days.get(mm)!;
      // The month's group on this page when it has one (a month can run over two pages).
      const ms = b.entries.filter((e) => e.href.endsWith(`#g-m${mm}`));
      const e = ms.find((x) => x.href.startsWith('#')) ?? ms[0];
      return { label: mLabel(mm), n: e ? e.n : [...d.values()].reduce((s, x) => s + x.n, 0), href: e?.href ?? null, days: d };
    });
    return other(yearCalGrid(ctx, months, { label: 'By day' }), ctx.ui('Also', 'עוד'));
  }
  return blockIndex(ctx, b, o);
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
    id: (k) => (k ? subjectId(model.subjects[Number(k)]) : 'g-none'),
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

/** Count of rows per speaker: the Rebbe first, then largest first, speakers only. */
export function speakerCounts(model: Model, list: readonly Ordinal[]): [number, number][] {
  const m = new Map<number, number>();
  for (const o of list) {
    const sp = model.index.sp[o];
    if (sp !== null && sp !== undefined) m.set(sp, (m.get(sp) ?? 0) + 1);
  }
  const r = (id: number) => Number(isRebbe(model.speaker(id)));
  return [...m].sort((a, b) => r(b[0]) - r(a[0]) || b[1] - a[1] || a[0] - b[0]);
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
  /** The list's index (default `gridIndex`). */
  index?: (b: GroupedBlock) => string;
  /** `grouping` groups by speaker (its ids are `t-<id>`): who teaches it is the list's index. */
  bySpeaker?: boolean;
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
  /** zichronos.app's stories about the subject (`STORY_FACETS`, index `src` `zichronos`): listed under their own heading, not in `list`. */
  stories: readonly Ordinal[];
}

/**
 * Facets whose pages list zichronos.app's recordings apart, as stories about the subject (owner decision,
 * pipeline d1-12: a story about Hayom Yom is not a class on it). Days, years and genres keep them in their
 * lists, under the speaker's group with their own subheading (`bySeries`).
 */
export const STORY_FACETS: ReadonlySet<Facet> = new Set<Facet>(['work', 'section', 'piece', 'chumash', 'parsha', 'topic', 'tag', 'person']);

const plans = new WeakMap<Model, Map<SubjectIndex, SubjectPlan>>();

export function subjectPlan(model: Model, s: Subject): SubjectPlan {
  let m = plans.get(model);
  if (!m) plans.set(model, (m = new Map()));
  let p = m.get(s.i);
  if (p) return p;
  const all = canonical(model, model.bySubject(s.i));
  const story = STORY_FACETS.has(s.facet) ? (o: Ordinal) => model.index.src[o] === 'zichronos' : () => false;
  const stories = all.filter(story);
  const list = stories.length ? all.filter((o) => !story(o)) : all;
  const outline = list.length > OUTLINE_OVER;
  const unlisted = outline && unlistedSlice(model, s);
  const rest = outline ? list.filter((o) => (model.index.sp[o] === null ? !unlisted : speakerTarget(model, model.index.sp[o], s) === null)) : list;
  m.set(s.i, (p = { list, outline, rest, stories }));
  return p;
}

/** Where "this speaker on this subject" lives: the slice, the speaker page when the subject is the
 * speaker's whole catalog, or null (fewer than `SLICE_MIN`, no speaker, or a facet without slices). */
export function speakerTarget(model: Model, id: SpeakerId | null | undefined, s: Subject): string | null {
  const sp = model.speaker(id);
  if (!sp) return null;
  const cat = catalog(model, sp.id);
  const n = sliceCount(cat, s.i);
  if (isSlice(cat, s.i)) return slicePath(sp, s);
  return n > 0 && n === cat.rows.length ? sp.path : null;
}

/**
 * Who teaches the subject (C3): one row per speaker, most recordings first, with languages, series and
 * hours. A speaker's row opens his group in the list below when it is there (`entries` of a list
 * grouped by speaker: the table is then the list's index), else his slice of the subject; speakers
 * with one recording share the list's trailing group's row. Without `entries` the table is not an
 * index and a speaker without a slice is plain text.
 */
function whoTeaches(ctx: Ctx, model: Model, s: Subject, list: readonly Ordinal[], entries: readonly Entry[] | null, listed: readonly Ordinal[] = []): string {
  const inList = new Set(listed);
  const by = new Map<number, Ordinal[]>();
  for (const o of list) {
    const k = model.index.sp[o] ?? -1;
    let l = by.get(k);
    if (!l) by.set(k, (l = []));
    l.push(o);
  }
  const href = new Map<string, Entry>();
  // A paged list has a trailing group on each page that holds one: its entries, in page order.
  const singlesAt: Entry[] = [];
  // A speaker whose rows cross a page boundary has a group on each page: its entries, in page order.
  const groupsAt = new Map<string, Entry[]>();
  for (const e of entries ?? []) {
    const m = /#(t-(?:\d+|none)|g-singles)$/.exec(e.href);
    if (m) href.set(m[1]!, e);
    if (m?.[1] === 'g-singles') singlesAt.push(e);
    else if (m) groupsAt.set(m[1]!, [...(groupsAt.get(m[1]!) ?? []), e]);
  }
  const pos = new Map(listed.map((o, i) => [o, i]));
  const hoursOf = (os: readonly Ordinal[]): number => Math.round(os.reduce((t, o) => t + (model.rows[o]!.duration_s ?? 0), 0) / 360) / 10;
  const rows: (Teach & { key: number })[] = [];
  const his = (id: number): boolean => id >= 0 && isRebbe(model.speaker(id));
  let singles: Ordinal[] = [];
  for (const [id, os] of by) {
    const sp = id < 0 ? undefined : model.speaker(id);
    const target = sp ? speakerTarget(model, sp.id, s) : id < 0 && unlistedSlice(model, s) ? UNLISTED + s.path : null;
    const onPage = href.get(`t-${sp ? sp.id : 'none'}`);
    const n = target ? (sp ? sliceCount(catalog(model, sp.id), s.i) : sliceCount(catalog(model, null), s.i)) : os.length;
    // On the page but not as his own group: his row is in the trailing group.
    if (entries && !onPage && (!target || os.some((o) => inList.has(o)))) {
      singles = singles.concat(os);
      continue;
    }
    if (!target && !entries && os.length === 1) {
      singles = singles.concat(os);
      continue;
    }
    const langs = [...new Set(os.map((o) => model.index.l[o]).filter((l): l is NonNullable<typeof l> => !!l))].map((l) => ctx.ui(...(LANG_NAMES[l] ?? [l, l]))).join(', ');
    const series = new Set(os.map((o) => model.rows[o]!.series_id).filter(Boolean)).size;
    // His group is split by a page boundary: one row per page, each counting (and opening) the group on that page.
    const split = sp ? (groupsAt.get(`t-${sp.id}`) ?? []) : [];
    const onPages = [...new Set(os.filter((o) => pos.has(o)).map((o) => Math.floor(pos.get(o)! / PAGE)))].sort((a, b) => a - b);
    if (split.length > 1 && onPages.length === split.length) {
      split.forEach((e, k) => {
        const part = os.filter((o) => pos.has(o) && Math.floor(pos.get(o)! / PAGE) === onPages[k]);
        rows.push({
          key: e.n ?? part.length,
          rebbe: his(id),
          name: (ctx.pick(sp!.name_he, sp!.name_en) || ctx.label(sp!)) + ctx.ui(`, page ${onPages[k]! + 1}`, `, עמוד ${onPages[k]! + 1}`),
          href: e.href,
          langs,
          classes: ctx.count(e.n ?? part.length),
          n: e.n ?? part.length,
          hours: hoursOf(part),
        });
      });
      continue;
    }
    rows.push({
      key: sp ? n : -1,
      rebbe: his(id),
      name: sp ? ctx.pick(sp.name_he, sp.name_en) || ctx.label(sp) : ctx.ui(...S.noSpeaker),
      href: onPage ? onPage.href : target,
      langs,
      classes: series > 1 ? ctx.ui(`${ctx.count(n)} in ${series} series`, `${ctx.count(n)} ב־${series} סדרות`) : ctx.count(n),
      n,
      hours: Math.round(os.reduce((t, o) => t + (model.rows[o]!.duration_s ?? 0), 0) / 360) / 10,
    });
  }
  rows.sort((a, b) => b.key - a.key || b.n - a.n);
  // One row per page's trailing group when the singles fall on two pages (each row counts what its group holds).
  const byPage = new Map<number, Ordinal[]>();
  for (const o of singles) {
    const pg = Math.floor((pos.get(o) ?? listed.length) / PAGE);
    let l = byPage.get(pg);
    if (!l) byPage.set(pg, (l = []));
    l.push(o);
  }
  const parts = singlesAt.length > 1 && byPage.size === singlesAt.length ? [...byPage.entries()].sort((a, b) => a[0] - b[0]).map(([, os]) => os) : [singles];
  parts.forEach((part, k) => {
    if (!part.length) return;
    const e = parts.length > 1 ? singlesAt[k] : href.get('g-singles');
    const nsp = new Set(part.map((o) => model.index.sp[o] ?? -1)).size;
    rows.push({
      key: -2,
      name: ctx.ui(`Speakers with one recording (${nsp})`, `מגידי שיעור עם הקלטה אחת (${nsp})`) + (parts.length > 1 ? ctx.ui(`, page ${k + 1}`, `, עמוד ${k + 1}`) : ''),
      href: e?.href ?? null,
      langs: '',
      classes: ctx.count(part.length),
      n: part.length,
      hours: Math.round(part.reduce((t, o) => t + (model.rows[o]!.duration_s ?? 0), 0) / 360) / 10,
    });
  });
  return whoTable(ctx, rows, { index: !!entries });
}

/** "All in English" and a way to the rest of what is in English, for a page that is entirely in one language. */
export const allInLang = (ctx: Ctx, lang: string): string => {
  const [en, he] = LANG_NAMES[lang]!;
  return `${ctx.ui(`All in ${en}`, `הכול ב${he}`)} · <a href="/languages/${lang}">${ctx.ui(`More in ${en}`, `עוד ב${he}`)}</a>`;
};

/** "By language: Yiddish 4,375 · Hebrew 5,755", each count opening the subject's recordings in that language. */
function byLanguage(ctx: Ctx, model: Model, s: Subject): string {
  const langs = subjectLangs(model, s.i);
  if (!langs.length) return '';
  const body = langs[0]!.all
    ? allInLang(ctx, langs[0]!.lang)
    : `${ctx.ui('By language:', 'לפי שפה:')} ` +
      langs
        .map((x) => {
          const name = ctx.ui(...LANG_NAMES[x.lang]!);
          return `${x.href ? `<a href="${ctx.esc(x.href)}">${name}</a>` : name} <span class="count">${ctx.count(x.n)}</span>`;
        })
        .join(' · ');
  return `<p class="langs">${body}</p>`;
}

/** The shared subject page: heading, aliases, lede, `top` and who teaches it, then the grouped list
 * (closed groups over two screens), or on a large subject only the recordings no speaker slice holds (`subjectPlan`). */
export function renderSubject(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>, spec: SubjectPageSpec = {}): string {
  const s = model.subjects[route.data.item]!;
  const { page, pages } = route.data;
  const base = s.path;
  const plan = subjectPlan(model, s);
  const bySp = plan.outline || !spec.grouping || !!spec.bySpeaker;
  const g: Grouping = spec.grouping && (!plan.outline || spec.bySpeaker) ? spec.grouping : bySpeaker(ctx, model, s);
  const all = sortGrouped(model, plan.outline ? plan.rest : plan.list, g);
  let block = groupedBlock(ctx, model, all, g, { base, page, ...(pages > 1 ? {} : {}) });
  // Under an outline (parts and the speakers' table above it) the speakers' leftovers start closed when
  // they make two groups or more (three before d1-13, as speaker pages) and more than 8 rows: side by side they
  // are one line each, open they pushed big subjects past two screens (check:heights, 2026-12-14).
  if (plan.outline && !block.closed && block.groups >= 2 && all.length > 8) block = groupedBlock(ctx, model, all, g, { base, page, closed: true });
  const aliases = s.aliases.filter((a) => a !== s.label_he && a !== s.label_en).slice(0, 8);
  const who = whoTeaches(ctx, model, s, plan.list, bySp ? block.entries : null, all);
  const index = bySp ? '' : spec.index ? spec.index(block) : gridIndex(ctx, model, block);
  const note = plan.outline
    ? `<p class="note">${ctx.ui(
        `Too many recordings for one list: pick a part or a speaker below. Each speaker opens only his recordings on this.${plan.rest.length ? ` Speakers with fewer than ${sliceMin(model, s.i)} are listed below.` : ''}`,
        `יותר מדי הקלטות לרשימה אחת: בחרו חלק או מגיד שיעור למטה. כל מגיד שיעור פותח רק את הקלטותיו בזה.${plan.rest.length ? ` מגידי שיעור עם פחות מ־${sliceMin(model, s.i)} מופיעים למטה.` : ''}`,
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
    (page === 1 ? byLanguage(ctx, model, s) : '') +
    (aliases.length && page === 1 ? `<p class="count">${ctx.ui('Also called', 'נקרא גם')}: ${aliases.map((a) => ctx.text(a)).join(', ')}</p>` : '') +
    (page === 1 ? aidRows(ctx, model, model.aids.subjects[s.sid]) : '') +
    (spec.nav ?? '') +
    (page === 1 ? note + (spec.top ?? '') : '') +
    (page === 1 || bySp ? section(ctx.ui('Speakers', 'מגידי שיעור'), who) : '') +
    (page === 1 ? storiesBlock(ctx, model, plan.stories, plan.outline) : '') +
    (all.length
      ? `<section><h2>${listHead}${plan.outline ? ` <span class="count">${ctx.count(all.length)}</span>` : ''}${pageNote(ctx, page, pages)}</h2>${pages > 1 ? pagedWhy(ctx) : ''}${index}${block.html}${pager(ctx, base, page, pages)}</section>`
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

/**
 * "Stories about this · Zichronos of the Rebbe": a subject's zichronos.app recordings (`SubjectPlan.stories`),
 * apart from its classes, each with Rabbi Seligson's number; over `TRIGGER` in closed runs of 25.
 * With `fold` (an outlined subject, whose parts and speakers fill the page) the block is one closed
 * fold, its heading and count the summary (check:heights: Torah Or, 2026-12-14).
 */
function storiesBlock(ctx: Ctx, model: Model, stories: readonly Ordinal[], fold = false): string {
  if (!stories.length) return '';
  const sorted = [...stories].sort((a, b) => (model.rows[a]!.zichronos?.feed_order ?? 0) - (model.rows[b]!.zichronos?.feed_order ?? 0) || a - b);
  const lead = (o: Ordinal) => {
    const n = model.rows[o]!.zichronos?.n;
    return n ? ctx.ui(`No. ${ctx.esc(n)}`, `מס׳ ${ctx.esc(n)}`) : '';
  };
  const head = `${ctx.ui('Stories about this', 'סיפורים על זה')} · <a href="/sources/zichronos">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a>`;
  return (
    (fold
      ? `<details class="fold sub-fold" id="stories"><summary><h2>${unlink(head)}</h2> <span class="count">${ctx.count(stories.length)}</span></summary><p class="sec-links"><a href="/sources/zichronos">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a></p>`
      : `<section id="stories"><h2>${head} <span class="count">${ctx.count(stories.length)}</span></h2>`) +
    `<p class="count">${ctx.ui('Stories and insights of the Rebbe told by Reb Michoel Seligson (zichronos.app), filed here by his index; not classes on the text, so not in the list of classes.', 'סיפורים ותובנות על הרבי בסיפורו של ר\' מיכאל זעליגסאן (zichronos.app), מתויקים כאן לפי המפתח שלו; אינם שיעורים על הטקסט, ולכן אינם ברשימת השיעורים.')}</p>` +
    (sorted.length > TRIGGER ? orderedChunks(ctx, model, sorted, { row: (o) => ({ lead: lead(o) }), id: 'st', strip: false }) : `<ol class="recs">${sorted.map((o) => ctx.recordingRow(o, { lead: lead(o) })).join('')}</ol>`) +
    (fold ? `</details>` : `</section>`)
  );
}

/** Routes for every page of each subject (paged on what it lists: `subjectPlan`). */
export function subjectRoutes(model: Model, subjects: readonly Subject[]): Route<Paged<SubjectIndex>>[] {
  return subjects.flatMap((s) => {
    const p = subjectPlan(model, s);
    return pagedRoutes(s.path, s.i, (p.outline ? p.rest : p.list).length);
  });
}

/** Previous / next among siblings (C8), with the position when given ("Day 12 of 300"). */
export function siblingNav(ctx: Ctx, prev: Subject | undefined, next: Subject | undefined, o: { label?: string; at?: [number, number]; what?: readonly [string, string] } = {}): string {
  return sibs(ctx, {
    label: o.label ?? 'Siblings',
    prev: prev ? { href: prev.path, label: ctx.label(prev) } : null,
    next: next ? { href: next.path, label: ctx.label(next) } : null,
    ...(o.at ? { at: o.at } : {}),
    ...(o.what ? { what: o.what } : {}),
  });
}

/** A subject's label as a short grid cell: a numbered section's number (`Subject.n`: "27" / "כז"), else the label. */
export function cellLabel(ctx: Ctx, s: Subject): string {
  return s.n != null ? dayText(ctx, s.n) : ctx.label(s);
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

/** Is this a numbered section (numbered sections form a grid)? `Subject.n`, from the data. */
export const isNumbered = (s: Subject): boolean => s.n != null;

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

/** Every speaker with a count and the page it opens (a language's speakers, `[id, count, href]`; id
 * null: "Speaker not listed", on a line of its own at the end). The Rebbe comes first and apart; over
 * `SPEAKER_BANDS_OVER` speakers the others stand under count bands (100 or more, 10–99, fewer than 10). */
export function speakerChips(ctx: Ctx, model: Model, items: readonly (readonly [SpeakerId | null, number, string])[]): string {
  const chips = (l: typeof items) =>
    l.length
      ? `<ul class="chips">${l
          .map(([id, n, href]) => {
            const sp = model.speaker(id);
            return `<li><a href="${ctx.esc(href)}">${sp ? ctx.pick(sp.name_he, sp.name_en) : ctx.ui(...S.noSpeaker)}</a> <span class="count">${ctx.count(n)}</span></li>`;
          })
          .join('')}</ul>`
      : '';
  const named = items.filter(([id]) => id !== null).sort((a, b) => b[1] - a[1] || a[0]! - b[0]!);
  const his = named.filter(([id]) => isRebbe(model.speaker(id)));
  const teachers = named.filter(([id]) => !isRebbe(model.speaker(id)));
  const unlisted = chips(items.filter(([id]) => id === null));
  if (teachers.length <= SPEAKER_BANDS_OVER) return chips(his) + chips(teachers) + unlisted;
  return (
    chips(his) +
    BANDS.map(([min, label], k) => {
      const max = k ? BANDS[k - 1]![0] : Infinity;
      const l = teachers.filter(([, n]) => n >= min && n < max);
      return l.length ? `<h3>${ctx.ui(...label)} <span class="count">${ctx.ui(`${l.length} speakers`, `${l.length} מגידי שיעור`)}</span></h3>${chips(l)}` : '';
    }).join('') +
    unlisted
  );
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
  /** From how many recordings the speaker has a page on the subject (`sliceMin`). */
  min: (i: SubjectIndex) => number;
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
  m.set(id, (c = { rows, by, min: (i) => sliceMin(model, i) }));
  return c;
}

/** How many of the speaker's recordings are on the subject. */
export const sliceCount = (cat: Catalog, i: SubjectIndex): number => cat.by.get(i)?.length ?? 0;
const mins = new WeakMap<Model, Map<SubjectIndex, number>>();
/** The least a slice may hold where `SLICE_MIN` would leave a subject's page a list of more than two pages. */
const SLICE_FLOOR = 5;

/**
 * From how many recordings a speaker has a page on this subject: `SLICE_MIN`, but fewer where the subject's own page
 * would then list over `LIST_MAX` recordings of speakers without one (no list runs past two pages): the largest number,
 * down to `SLICE_FLOOR`, that brings it under. Farbrengens (2026-12-30): 190 more speakers were read off the titles, most with a few each.
 */
export function sliceMin(model: Model, i: SubjectIndex): number {
  let m = mins.get(model);
  if (!m) mins.set(model, (m = new Map()));
  const known = m.get(i);
  if (known !== undefined) return known;
  const s = model.subjects[i]!;
  const by = new Map<SpeakerId, number>();
  let min = SLICE_MIN;
  const list = SLICE_FACETS.has(s.facet) ? canonical(model, model.bySubject(i)) : [];
  if (list.length > LIST_MAX) {
    const stories = STORY_FACETS.has(s.facet);
    let none = 0;
    for (const o of list) {
      if (stories && model.index.src[o] === 'zichronos') continue;
      const sp = model.index.sp[o];
      if (sp === null || sp === undefined) none++;
      else by.set(sp, (by.get(sp) ?? 0) + 1);
    }
    const left = (k: number) => [...by].reduce((t, [sp, n]) => t + (n < k && n < catalog(model, sp).rows.length ? n : 0), none < SLICE_MIN ? none : 0);
    while (min > SLICE_FLOOR && left(min) > LIST_MAX) min--;
  }
  m.set(i, min);
  return min;
}

/** Does the pair have a page? At least `SLICE_MIN` recordings (`sliceMin`), and not the speaker's whole catalog (that is the speaker page). */
export const isSlice = (cat: Catalog, i: SubjectIndex): boolean => {
  const n = sliceCount(cat, i);
  return n >= cat.min(i) && n < cat.rows.length;
};
/** `/speakers/58-reb-chaim-shalom-deitch/seforim/w/tanya`. */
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
export function groupSeries(list: readonly Series[], key: (s: Series) => string, head: (key: string, series: Series[]) => string, first: (key: string) => boolean = () => false): SeriesGroup[] {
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
    .sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || Number(first(b.key)) - Number(first(a.key)) || sum(b.series) - sum(a.series) || (a.key < b.key ? -1 : 1));
}

/** Groups as a tree: each heading with its series count, its series as chips one level down. With
 * `fold`, over 40 series each group is a closed block ("Tanya · 31 series"). */
export function seriesTree(ctx: Ctx, model: Model, groups: readonly SeriesGroup[], label: (s: Series) => string, o: { fold?: boolean } = {}): string {
  if (!groups.length) return '';
  const nSeries = (n: number) => (n === 1 ? ctx.ui('1 series', 'סדרה אחת') : ctx.ui(`${n} series`, `${n} סדרות`));
  const chips = (g: SeriesGroup) => `<ul class="chips">${g.series.map((s) => `<li>${ctx.link(s, label(s))} <span class="count">${ctx.count(seriesRows(model, s).length)}</span></li>`).join('')}</ul>`;
  const total = groups.reduce((n, g) => n + g.series.length, 0);
  const tree = `<ul class="tree">` + groups.map((g) => `<li>${g.head} <span class="count">${nSeries(g.series.length)}</span>` + chips(g) + `</li>`).join('') + `</ul>`;
  if (o.fold && total > 12 && groups.length > 6)
    // Many seforim: one closed line naming them, the tree inside.
    return `<details class="fold sub-fold"><summary><span class="fold-s">${groups.map((g) => unlink(g.head)).join(', ')}</span> <span class="count">${nSeries(total)}</span></summary>${tree}</details>`;
  if (o.fold && total > 12) return folds(ctx, groups.map((g) => ({ head: g.head, meta: nSeries(g.series.length), body: chips(g) })), { budget: 0 });
  return tree;
}
