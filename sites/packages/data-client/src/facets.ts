/**
 * Facet engine over `recordings/index.json` (docs/concept-interactive.md, Browse): one row set
 * per facet value, a filter is an AND across groups of ORs within a group, and counts for every
 * value are computed with that value's own group left out of the filter (so choosing a value
 * does not zero its siblings).
 */
import type { Facet, RecordingIndex } from '@tlt/data/types';
import { Bitset } from './bitset';

/**
 * Facet groups. A subject value goes into its facet's group when `subjectFacet` is given to
 * `buildFacets`, else into `f`. The others: `sp` speaker id, `l` language, `src`, `se` series,
 * `dur` duration bucket (index into `DURATION_BUCKETS`), `canonical` (1 = the `c` column is
 * null), `pl` playable, `copy` (1 = the row is in a tier-A cluster: it has `c`, or another row
 * points at it).
 */
export type FacetGroup = Facet | 'f' | 'sp' | 'l' | 'src' | 'se' | 'dur' | 'canonical' | 'pl' | 'copy';
export type FacetValue = string | number;
/** Selected values per group; an absent or empty group does not filter. */
export type Filter = Partial<Record<FacetGroup, readonly FacetValue[]>>;

/** Upper bounds in seconds of the six duration buckets (the last is open). */
export const DURATION_BUCKETS: readonly number[] = [600, 1200, 1800, 2700, 3600, Infinity];

export function durationBucket(seconds: number): number {
  let i = 0;
  while (seconds >= DURATION_BUCKETS[i]!) i++;
  return i;
}

interface ValueRows {
  /** Ordinals, ascending. */
  rows: Uint32Array;
  bits?: Bitset;
}

/**
 * A zichronos piece (index `pc`, pipeline d1-11) and its full recording, with the values both rows
 * have in each group: folding the piece away inside a value's rows needs both to carry the value.
 */
export interface PieceFold {
  o: number;
  full: number;
  shared: Map<FacetGroup, FacetValue[]>;
}

export interface FacetIndex {
  n: number;
  groups: Map<FacetGroup, Map<FacetValue, ValueRows>>;
  /** Every row with index `pc` set (empty in builds without the column). */
  pieces: PieceFold[];
}

export function buildFacets(index: RecordingIndex, subjectFacet?: readonly Facet[]): FacetIndex {
  const n = index.n;
  const acc = new Map<FacetGroup, Map<FacetValue, number[]>>();
  const put = (g: FacetGroup, v: FacetValue | null | undefined, o: number) => {
    if (v === null || v === undefined) return;
    let m = acc.get(g);
    if (!m) acc.set(g, (m = new Map()));
    const l = m.get(v);
    if (l) l.push(o);
    else m.set(v, [o]);
  };
  const inCluster = new Uint8Array(n);
  for (let o = 0; o < n; o++) {
    const c = index.c[o];
    if (c !== null && c !== undefined) inCluster[o] = inCluster[c] = 1;
  }
  for (let o = 0; o < n; o++) {
    for (const s of index.f[o] ?? []) put(subjectFacet ? (subjectFacet[s] ?? 'f') : 'f', s, o);
    put('sp', index.sp[o], o);
    put('l', index.l[o], o);
    put('src', index.src[o], o);
    put('se', index.se[o], o);
    const d = index.d[o];
    if (d !== null && d !== undefined) put('dur', durationBucket(d), o);
    // 'canonical' = counted: not a cluster copy and not a teacher-file duplicate (`dup`, d1-4).
    put('canonical', index.c[o] == null && !index.dup?.[o] ? 1 : 0, o);
    put('pl', index.pl[o], o);
    put('copy', inCluster[o], o);
  }
  const groups: FacetIndex['groups'] = new Map();
  for (const [g, m] of acc) {
    const out = new Map<FacetValue, ValueRows>();
    for (const [v, l] of m) out.set(v, { rows: Uint32Array.from(l) });
    groups.set(g, out);
  }
  const pieces: PieceFold[] = [];
  const pc = index.pc;
  if (pc) {
    // The values of one row per group, as `put` filed them above.
    const valuesOf = (o: number): Map<FacetGroup, FacetValue[]> => {
      const m = new Map<FacetGroup, FacetValue[]>();
      const one = (g: FacetGroup, v: FacetValue | null | undefined) => {
        if (v === null || v === undefined) return;
        const l = m.get(g);
        if (l) l.push(v);
        else m.set(g, [v]);
      };
      for (const s of index.f[o] ?? []) one(subjectFacet ? (subjectFacet[s] ?? 'f') : 'f', s);
      one('sp', index.sp[o]);
      one('l', index.l[o]);
      one('src', index.src[o]);
      one('se', index.se[o]);
      const d = index.d[o];
      if (d !== null && d !== undefined) one('dur', durationBucket(d));
      one('canonical', index.c[o] == null && !index.dup?.[o] ? 1 : 0);
      one('pl', index.pl[o]);
      one('copy', inCluster[o]);
      return m;
    };
    for (let o = 0; o < n; o++) {
      const full = pc[o];
      if (full === null || full === undefined) continue;
      const a = valuesOf(o);
      const b = valuesOf(full);
      const shared = new Map<FacetGroup, FacetValue[]>();
      for (const [g, vs] of a) {
        const both = vs.filter((v) => b.get(g)?.includes(v));
        if (both.length) shared.set(g, both);
      }
      pieces.push({ o, full, shared });
    }
  }
  return { n, groups, pieces };
}

/**
 * Leaves out of `rows` (in place) every zichronos piece whose full recording `rows` also holds
 * (data-layer.md#zichronos: a list that shows each recording once reaches the piece from its full
 * recording). The same rule as the archive's `canonical()` lists and the headline totals.
 */
export function foldPieces(fx: FacetIndex, rows: Bitset): Bitset {
  const out: number[] = [];
  for (const p of fx.pieces) if (rows.has(p.o) && rows.has(p.full)) out.push(p.o);
  for (const o of out) rows.delete(o);
  return rows;
}

function bits(fx: FacetIndex, vr: ValueRows): Bitset {
  return (vr.bits ??= Bitset.of(fx.n, vr.rows));
}

/** Rows of one group's selection (an OR), or null when the group does not filter. */
function groupBits(fx: FacetIndex, g: FacetGroup, values: readonly FacetValue[] | undefined): Bitset | null {
  if (!values || values.length === 0) return null;
  const m = fx.groups.get(g);
  const out = new Bitset(fx.n);
  for (const v of values) {
    const vr = m?.get(v);
    if (vr) out.or(bits(fx, vr));
  }
  return out;
}

/**
 * The rows that pass `filter` (and `base`, e.g. a text search's rows, when given);
 * every row when nothing filters. `except` leaves one group out.
 */
export function select(fx: FacetIndex, filter: Filter, base?: Bitset | null, except?: FacetGroup): Bitset {
  const out = base ? base.clone() : Bitset.all(fx.n);
  for (const g of Object.keys(filter) as FacetGroup[]) {
    if (g === except) continue;
    const b = groupBits(fx, g, filter[g]);
    if (b) out.and(b);
  }
  return out;
}

/** Rows of `rows` that `vr` also has. */
function countIn(fx: FacetIndex, rows: Bitset, vr: ValueRows): number {
  if (vr.rows.length < rows.w.length) {
    let c = 0;
    for (let i = 0; i < vr.rows.length; i++) if (rows.has(vr.rows[i]!)) c++;
    return c;
  }
  return rows.andCount(bits(fx, vr));
}

/**
 * Live counts: for each group (all, or `only`), each value's rows among those passing
 * the filter with that group left out. `fold` leaves out zichronos pieces as `foldPieces` does.
 */
export function counts(
  fx: FacetIndex,
  filter: Filter,
  base?: Bitset | null,
  only?: readonly FacetGroup[],
  opts: { fold?: boolean } = {},
): Map<FacetGroup, Map<FacetValue, number>> {
  const out = new Map<FacetGroup, Map<FacetValue, number>>();
  let shared: Bitset | null = null;
  for (const g of only ?? fx.groups.keys()) {
    const m = fx.groups.get(g);
    if (!m) continue;
    const active = (filter[g]?.length ?? 0) > 0;
    const rows = active ? select(fx, filter, base, g) : (shared ??= select(fx, filter, base));
    const c = new Map<FacetValue, number>();
    for (const [v, vr] of m) c.set(v, countIn(fx, rows, vr));
    // With `fold`, each value counts what selecting it would list (`foldPieces`): a piece drops out
    // where its full recording is among the rows and carries the same value.
    if (opts.fold)
      for (const p of fx.pieces) {
        if (!rows.has(p.o) || !rows.has(p.full)) continue;
        for (const v of p.shared.get(g) ?? []) c.set(v, c.get(v)! - 1);
      }
    out.set(g, c);
  }
  return out;
}
