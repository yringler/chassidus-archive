/**
 * The query engine as a pure function over the index (runs in the worker; unit-tested in Node).
 */
import { Bitset, counts as facetCounts, searchRecordings, select, type FacetIndex, type Filter } from '@tlt/data-client';
import type { RecordingIndex } from '@tlt/data/types';
import type { Query, QueryResult } from './engine-protocol';

export interface EngineState {
  index: RecordingIndex;
  fx: FacetIndex;
  /** Normalized titles by ordinal. */
  titles: string[];
  /** Ordinals sorted by title (collator order). */
  order: Uint32Array;
}

export function runQuery(s: EngineState, q: Query, all: true): Uint32Array;
export function runQuery(s: EngineState, q: Query, all?: false): QueryResult;
export function runQuery(s: EngineState, q: Query, all = false): QueryResult | Uint32Array {
  const t0 = performance.now();
  const { index, fx, titles } = s;
  const filter: Filter = { ...(q.filter ?? {}) };
  if (q.canonical ?? true) filter.canonical = [1];
  const text = q.text?.trim() ?? '';

  let base: Bitset | null = null;
  let ranked: number[] | null = null;
  if (text) {
    const hits = searchRecordings(index, titles, text, { limit: Infinity });
    base = Bitset.of(index.n, hits.ordinals);
    ranked = hits.ordinals;
  }
  const rows = select(fx, filter, base);
  if (all) return Uint32Array.from(rows.toArray());

  const sort = q.sort ?? (ranked ? 'relevance' : 'ordinal');
  let list: number[];
  if (sort === 'relevance' && ranked) list = ranked.filter((o) => rows.has(o));
  else if (sort === 'title') list = Array.from(s.order).filter((o) => rows.has(o));
  else {
    list = rows.toArray();
    if (sort === 'duration') list.sort((a, b) => (index.d[a] ?? 0) - (index.d[b] ?? 0) || a - b);
    else if (sort === 'part')
      list.sort(
        (a, b) =>
          String(index.se[a] ?? '￿').localeCompare(String(index.se[b] ?? '￿')) ||
          (index.p[a] ?? Infinity) - (index.p[b] ?? Infinity) ||
          a - b,
      );
  }
  if (q.desc) list.reverse();
  const offset = q.offset ?? 0;
  const limit = q.limit ?? 100;

  const out: QueryResult = { total: list.length, rows: list.slice(offset, offset + limit), counts: {}, ms: 0 };
  if (q.counts) {
    const groups = q.counts === true ? undefined : q.counts;
    const c = facetCounts(fx, filter, base, groups);
    for (const [g, m] of c) if (g !== 'canonical' || !(q.canonical ?? true)) out.counts[g] = [...m];
  }
  out.ms = performance.now() - t0;
  return out;
}
