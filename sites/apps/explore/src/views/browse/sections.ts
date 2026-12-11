/**
 * Browse in Series order (`sort=series`): the list in sections, one per series.
 *
 * The engine returns rows series by series (`lib/series-order.ts`), so each series is one run of
 * rows with the same `se` (the index's series column). Rows in no series form runs too, one per
 * speaker (they follow that speaker's series). A run of more than `FOLD_OVER` rows is collapsed
 * under its heading until the reader opens it; a shorter one is a heading with its rows.
 */
import type { SeriesId } from '@tlt/data/types';

/** A series with more rows than this is collapsed under its heading. */
export const FOLD_OVER = 3;

export interface Run {
  /** Unique within one list (the caller's prefix, the run's place and its series). */
  key: string;
  se: SeriesId | null;
  rows: number[];
}

/** The rows split into runs of one series (or of no series), in the list's order. */
export function seriesRuns(rows: readonly number[], seOf: (o: number) => SeriesId | null | undefined, prefix = ''): Run[] {
  const out: Run[] = [];
  let cur: Run | null = null;
  for (const o of rows) {
    const se = seOf(o) ?? null;
    if (!cur || cur.se !== se) {
      cur = { key: `${prefix}:s${out.length}:${se ?? '-'}`, se, rows: [] };
      out.push(cur);
    }
    cur.rows.push(o);
  }
  return out;
}
