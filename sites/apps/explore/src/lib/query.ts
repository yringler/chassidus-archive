/**
 * The query engine as a pure function over the index (runs in the worker; unit-tested in Node).
 */
import { Bitset, counts as facetCounts, foldPieces, searchRecordings, select, type FacetIndex, type Filter } from '@tlt/data-client';
import type { RecordingIndex } from '@tlt/data/types';
import type { Query, QueryResult } from './engine-protocol';

export interface EngineState {
  index: RecordingIndex;
  fx: FacetIndex;
  /** Normalized titles by ordinal. */
  titles: string[];
  /** Ordinals sorted by title (collator order). */
  order: Uint32Array;
  /** Each ordinal's place in Series order (`series-order.ts`). */
  rank: Uint32Array;
}

export function runQuery(s: EngineState, q: Query, all: true): Uint32Array;
export function runQuery(s: EngineState, q: Query, all?: false): QueryResult;
export function runQuery(s: EngineState, q: Query, all = false): QueryResult | Uint32Array {
  const t0 = performance.now();
  const { index, fx, titles } = s;
  const filter: Filter = { ...(q.filter ?? {}) };
  // Default: each recording once, as the archive lists it: no copies or duplicates (`canonical`),
  // and no zichronos piece whose full recording is in the result too (`foldPieces`, index `pc`).
  const once = q.canonical ?? true;
  if (once) filter.canonical = [1];
  const text = q.text?.trim() ?? '';

  let base: Bitset | null = null;
  let ranked: number[] | null = null;
  if (text) {
    const hits = searchRecordings(index, titles, text, { limit: Infinity });
    base = Bitset.of(index.n, hits.ordinals);
    ranked = hits.ordinals;
  }
  const rows = select(fx, filter, base);
  // The pieces the fold leaves out, for a grouped list: one whose group its full recording is not in
  // comes back when that group is chosen, so it belongs to that group (Browse's `groups`).
  const folded = once ? fx.pieces.filter((p) => rows.has(p.o) && rows.has(p.full)).map((p) => p.o) : [];
  if (once) foldPieces(fx, rows);
  if (all) return Uint32Array.from(rows.toArray());

  const sort = q.sort ?? (ranked ? 'relevance' : 'series');
  let list: number[];
  if (sort === 'relevance' && ranked) list = ranked.filter((o) => rows.has(o));
  else if (sort === 'title') list = Array.from(s.order).filter((o) => rows.has(o));
  else {
    list = rows.toArray();
    if (sort === 'duration') list.sort((a, b) => (index.d[a] ?? 0) - (index.d[b] ?? 0) || a - b);
    else list.sort((a, b) => s.rank[a]! - s.rank[b]!);
  }
  if (q.desc) list.reverse();
  const offset = q.offset ?? 0;
  const limit = q.limit ?? 100;

  const out: QueryResult = { total: list.length, rows: list.slice(offset, offset + limit), counts: {}, ms: 0 };
  if (folded.length) out.folded = folded;
  if (q.counts) {
    const groups = q.counts === true ? undefined : q.counts;
    const c = facetCounts(fx, filter, base, groups, { fold: once });
    for (const [g, m] of c) if (g !== 'canonical' || !once) out.counts[g] = [...m];
  }
  out.ms = performance.now() - t0;
  return out;
}
