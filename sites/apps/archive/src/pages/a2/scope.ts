/**
 * Speaker scopes (concept-static.md#speaker--subject-slice-speakersid-slugsubject-path): one speaker
 * (or the "Speaker not listed" pseudo-speaker) narrowed by a chain of subjects or Heichal Menachem
 * folders. The URL is the speaker's path followed by each element's own path:
 * `/speakers/87-the-rebbe/genres/farbrengen/years/5739`, `/speakers/unlisted/genres/niggun/sources/hm/26182`.
 *
 * Up to `LIST_MAX` rows a scope is a list (≤ 2 pages of 200). Above that it is an outline: levels are
 * tried in `LEVELS` order (the last element's own parts, then work, parsha, year, calendar month,
 * topic, person, genre, rebbe, HM folder) and kept while they take rows off the page, until what no
 * linked page holds is at most `PAGE` (one page; before 2026-12-11 `LIST_MAX`, which let a level that
 * took a dozen rows off leave nearly 400 listed inline). A group of `SLICE_MIN` or more links to the page that holds
 * exactly its rows (an existing slice or scope when one has the same rows, else a new, narrower scope);
 * the rest is listed inline. Every count is the number of rows on the page it links to.
 *
 * This folder is not a page module; `pages/speakers.ts` turns the plan into routes.
 */
import type { Facet, Ordinal, SpeakerId, Subject, SubjectIndex } from '@tlt/data/types';
import type { Model } from '../../build/contract';
import { catalog, isSlice, LIST_MAX, PAGE, SLICE_MIN, slicePath, unlistedSlices, UNLISTED } from './list';

/** One step of a scope's chain: a subject, or a Heichal Menachem folder (`/sources/hm/<id>`). */
export type Elem = { k: 's'; i: SubjectIndex } | { k: 'hm'; id: number };
/** What an outline level groups by: the last element's own parts, a facet, or the HM folder. */
export type LevelKind = 'part' | Facet | 'hm';

export interface OutlineGroup {
  key: Elem;
  /** Rows of the scope in the group = rows on the page `href` opens. */
  n: number;
  href: string;
}
export interface OutlineLevel {
  kind: LevelKind;
  groups: OutlineGroup[];
}

export interface Scope {
  /** The speaker, or null for "Speaker not listed". */
  sp: SpeakerId | null;
  chain: Elem[];
  /** Canonical rows, ascending ordinal. */
  rows: Ordinal[];
  path: string;
  /** The scope whose outline created this one (null: a slice the speaker page links). */
  parent: string | null;
  /** Null for a list; the outline levels above `LIST_MAX`. */
  outline: OutlineLevel[] | null;
  /** On an outline: the rows no linked page holds (listed on the page). */
  rest: Ordinal[];
}

/** Levels in the order they are tried. */
export const LEVELS: readonly LevelKind[] = ['part', 'work', 'parsha', 'year', 'calendar', 'topic', 'person', 'genre', 'rebbe', 'hm'];

export const elemKey = (e: Elem): string => (e.k === 's' ? `s${e.i}` : `h${e.id}`);
export const elemPath = (model: Model, e: Elem): string => (e.k === 's' ? model.subjects[e.i]!.path : `/sources/hm/${e.id}`);
export const basePath = (model: Model, sp: SpeakerId | null): string => (sp === null ? UNLISTED : model.speaker(sp)!.path);
export const scopePath = (model: Model, sp: SpeakerId | null, chain: readonly Elem[]): string => basePath(model, sp) + chain.map((e) => elemPath(model, e)).join('');

// ---------------------------------------------------------------------------
// Per-row lookups
// ---------------------------------------------------------------------------

interface RowSets {
  subj: Map<Ordinal, Set<SubjectIndex>>;
  hm: Map<Ordinal, Set<number>>;
  /** Rows under each HM category, copies included, as `/sources/hm/<id>` counts them (sum of direct items below). */
  hmTotal: Map<number, number>;
}
const rowSets = new WeakMap<Model, RowSets>();
function sets(model: Model): RowSets {
  let r = rowSets.get(model);
  if (r) return r;
  const direct = new Map<number, number>();
  for (const row of model.rows) for (const c of row.ids.hm_category_ids) direct.set(c, (direct.get(c) ?? 0) + 1);
  const hmTotal = new Map<number, number>();
  const total = (id: number): number => {
    const known = hmTotal.get(id);
    if (known !== undefined) return known;
    hmTotal.set(id, 0);
    const n = (direct.get(id) ?? 0) + model.hmChildren(id).reduce((s, c) => s + total(c), 0);
    hmTotal.set(id, n);
    return n;
  };
  for (const c of model.hmCategories) total(c.id);
  rowSets.set(model, (r = { subj: new Map(), hm: new Map(), hmTotal }));
  return r;
}

/** Every subject a row is under (its tags and their ancestors). */
export function rowSubjects(model: Model, o: Ordinal): Set<SubjectIndex> {
  const m = sets(model).subj;
  let s = m.get(o);
  if (!s) {
    s = new Set();
    for (const i of model.index.f[o]!) for (const a of model.ancestors(i)) s.add(a.i);
    m.set(o, s);
  }
  return s;
}

/** Every HM category a row is filed under, with their ancestors. */
export function rowFolders(model: Model, o: Ordinal): Set<number> {
  const m = sets(model).hm;
  let s = m.get(o);
  if (!s) {
    s = new Set(model.rows[o]!.hm_paths.flat());
    m.set(o, s);
  }
  return s;
}

export const under = (model: Model, o: Ordinal, e: Elem): boolean => (e.k === 's' ? rowSubjects(model, o).has(e.i) : rowFolders(model, o).has(e.id));

/** The keys of a row on a level (a row can be in two groups: two works, two days). */
export function levelKeys(model: Model, o: Ordinal, kind: LevelKind, last: Elem | undefined): Elem[] {
  if (kind === 'part') {
    if (!last) return [];
    if (last.k === 's') return [...rowSubjects(model, o)].filter((a) => model.subjects[a]!.parent === last.i).map((i) => ({ k: 's', i }));
    return [...rowFolders(model, o)].filter((id) => model.hmCategory(id)?.parent === last.id).map((id) => ({ k: 'hm', id }));
  }
  if (kind === 'hm') {
    // The deepest folder of each of the row's HM paths that has a page of its own (a node with children).
    const out = new Set<number>();
    for (const p of model.rows[o]!.hm_paths)
      for (let k = p.length - 1; k >= 0; k--)
        if (model.hmChildren(p[k]!).length) {
          out.add(p[k]!);
          break;
        }
    return [...out].map((id) => ({ k: 'hm', id }));
  }
  // The topmost subject of the facet (a month, not its day; a whole work, not its part).
  const out: Elem[] = [];
  for (const a of rowSubjects(model, o)) {
    const s = model.subjects[a]!;
    if (s.facet !== kind) continue;
    const p = s.parent === null ? undefined : model.subjects[s.parent];
    if (!p || p.facet !== kind) out.push({ k: 's', i: a });
  }
  return out;
}

// ---------------------------------------------------------------------------
// The plan: every scope page of every speaker
// ---------------------------------------------------------------------------

export interface ScopePlan {
  /** Every scope page by path: the slices the speaker page links to, then the narrower ones. */
  scopes: Map<string, Scope>;
  /** Per speaker (`-1`: unlisted), the page holding exactly a set of rows (`rowsKey`). */
  pages: Map<number, Map<string, string>>;
}

const rowsKey = (rows: readonly Ordinal[]): string => [...rows].sort((a, b) => a - b).join(',');
const plans = new WeakMap<Model, ScopePlan>();

/** The page (of this speaker) that holds exactly these rows, or null. */
export function pageOf(model: Model, sp: SpeakerId | null, rows: readonly Ordinal[]): string | null {
  return scopePlan(model).pages.get(sp ?? -1)?.get(rowsKey(rows)) ?? null;
}

export function scopePlan(model: Model): ScopePlan {
  let plan = plans.get(model);
  if (plan) return plan;
  const scopes = new Map<string, Scope>();
  const pages = new Map<number, Map<string, string>>();
  plan = { scopes, pages };
  plans.set(model, plan);
  const reg = (sp: SpeakerId | null, rows: readonly Ordinal[], path: string) => {
    let m = pages.get(sp ?? -1);
    if (!m) pages.set(sp ?? -1, (m = new Map()));
    const k = rowsKey(rows);
    if (!m.has(k)) m.set(k, path);
  };
  const queue: Scope[] = [];
  const add = (sc: Scope) => {
    scopes.set(sc.path, sc);
    reg(sc.sp, sc.rows, sc.path);
    queue.push(sc);
  };

  // 1. What exists already: speaker pages and every slice (speakers.ts `slicesOf`), then the unlisted slices.
  for (const sp of model.speakers) {
    if (sp.recordings <= 0) continue;
    const cat = catalog(model, sp.id);
    reg(sp.id, cat.rows, sp.path);
    for (const [i, rows] of cat.by)
      if (isSlice(cat, i)) add({ sp: sp.id, chain: [{ k: 's', i }], rows: [...rows], path: slicePath(sp, model.subjects[i]!), parent: null, outline: null, rest: [] });
  }
  const un = catalog(model, null);
  for (const s of unlistedSlices(model)) add({ sp: null, chain: [{ k: 's', i: s.i }], rows: [...un.by.get(s.i)!], path: UNLISTED + s.path, parent: null, outline: null, rest: [] });

  // 2. Outline every scope over LIST_MAX; narrower scopes join the queue.
  for (let q = 0; q < queue.length; q++) {
    const sc = queue[q]!;
    if (sc.rows.length <= LIST_MAX) continue;
    const { levels, rest } = outlineOf(model, sc);
    sc.outline = levels.map((lv) => ({
      kind: lv.kind,
      groups: lv.groups.map((g) => {
        let href = pages.get(sc.sp ?? -1)?.get(rowsKey(g.rows)) ?? null;
        // A Heichal Menachem folder holding exactly these rows opens its own page.
        if (!href && g.key.k === 'hm' && sets(model).hmTotal.get(g.key.id) === g.rows.length) href = `/sources/hm/${g.key.id}`;
        if (!href) {
          const chain = lv.kind === 'part' ? [...sc.chain.slice(0, -1), g.key] : [...sc.chain, g.key];
          href = scopePath(model, sc.sp, chain);
          if (scopes.has(href)) throw new Error(`scope ${href}: two row sets for one path`);
          add({ sp: sc.sp, chain, rows: g.rows, path: href, parent: sc.path, outline: null, rest: [] });
        }
        return { key: g.key, n: g.rows.length, href };
      }),
    }));
    sc.rest = rest;
  }
  return plan;
}

/** The levels of a scope's outline (each group's rows), and the rows no group holds. */
function outlineOf(model: Model, sc: Scope): { levels: { kind: LevelKind; groups: { key: Elem; rows: Ordinal[] }[] }[]; rest: Ordinal[] } {
  const last = sc.chain[sc.chain.length - 1];
  const taken = new Set<Facet>(sc.chain.flatMap((e) => (e.k === 's' ? [model.subjects[e.i]!.facet] : [])));
  const hasHm = sc.chain.some((e) => e.k === 'hm');
  const levels: { kind: LevelKind; groups: { key: Elem; rows: Ordinal[] }[] }[] = [];
  let rest = sc.rows;
  for (const kind of LEVELS) {
    if (rest.length <= PAGE) break;
    if (kind === 'hm' ? hasHm : kind !== 'part' && taken.has(kind)) continue;
    const groups = new Map<string, { key: Elem; rows: Ordinal[] }>();
    for (const o of sc.rows)
      for (const key of levelKeys(model, o, kind, last)) {
        const k = elemKey(key);
        let g = groups.get(k);
        if (!g) groups.set(k, (g = { key, rows: [] }));
        g.rows.push(o);
      }
    // A group of at least SLICE_MIN that is not the whole scope gets a page.
    const linked = [...groups.values()].filter((g) => g.rows.length >= SLICE_MIN && g.rows.length < sc.rows.length);
    if (!linked.length) continue;
    const held = new Set<Ordinal>(linked.flatMap((g) => g.rows));
    const left = rest.filter((o) => !held.has(o));
    if (left.length === rest.length) continue;
    levels.push({ kind, groups: linked });
    rest = left;
  }
  return { levels, rest };
}

/** The subjects of a scope's chain (HM folders left out). */
export const chainSubjects = (model: Model, sc: Scope): Subject[] => sc.chain.flatMap((e) => (e.k === 's' ? [model.subjects[e.i]!] : []));
