/**
 * Browse's "Series order" (`sort=series`): every recording's rank, so a list of any filter reads
 * series by series, each series in its own order. Read from fields only (AGENTS.md: sites never
 * parse text):
 *
 * - Series by `Series.series_ord`, the data's rank (unified `series/`, pipeline d1-9: speaker, work
 *   and start section in book order, `series_no`, size; `../../../../unified/docs/series-order.md`).
 *   Series without one (teacher folders; builds before d1-9) follow, by speaker, `series_no`, size.
 * - Speakers in the order of their first ranked series; speakers with none after, most recordings first.
 * - Inside a series, its own order: its position in `Series.r` (the data build's `order` rule:
 *   sections in book order, then `part_no`).
 * - Rows in no series come after the series of their speaker, by their first section in book
 *   order, then `part_no` (`p`), then ordinal.
 */
import type { RecordingIndex, Series, Subject } from '@tlt/data/types';

type Path = readonly number[];

/** -1 / 0 / 1 for two `ord` paths; a prefix (the shorter, broader path) comes first. */
function cmpPath(a: Path | null, b: Path | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return a.length - b.length;
}

/** `rank[o]`: position of ordinal `o` in Series order (0 first). */
export function seriesRank(index: RecordingIndex, series: readonly Series[], subjects: readonly Subject[]): Uint32Array {
  const n = index.n;
  // Book-order path of a subject (memoized): its ancestors' and its own `ord`.
  const paths = new Map<number, Path>();
  const pathOf = (i: number): Path => {
    let p = paths.get(i);
    if (p) return p;
    const s = subjects[i]!;
    p = s.parent === null ? [s.ord] : [...pathOf(s.parent), s.ord];
    paths.set(i, p);
    return p;
  };

  // Speakers: by their best `series_ord`, then by recordings in the index.
  const spCount = new Map<number, number>();
  for (let o = 0; o < n; o++) {
    const sp = index.sp[o];
    if (sp != null) spCount.set(sp, (spCount.get(sp) ?? 0) + 1);
  }
  const spBest = new Map<number, number>();
  for (const s of series)
    if (s.speaker_id != null && s.series_ord != null) spBest.set(s.speaker_id, Math.min(spBest.get(s.speaker_id) ?? Infinity, s.series_ord));
  const spRank = new Map(
    [...spCount]
      .sort((a, b) => (spBest.get(a[0]) ?? Infinity) - (spBest.get(b[0]) ?? Infinity) || b[1] - a[1] || a[0] - b[0])
      .map(([sp], i) => [sp, i]),
  );
  const spOf = (sp: number | null | undefined): number => (sp == null ? spRank.size : (spRank.get(sp) ?? spRank.size));

  // Series: the data's rank, then (unranked) speaker, series_no, size, id.
  const keyed = [...series].sort(
    (a, b) =>
      (a.series_ord ?? Infinity) - (b.series_ord ?? Infinity) ||
      spOf(a.speaker_id) - spOf(b.speaker_id) ||
      (a.series_no ?? Infinity) - (b.series_no ?? Infinity) ||
      b.count - a.count ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  // Each row's place: [speaker, series rank, position in series] for rows in a series;
  // [speaker, after every series, …] for the rest, ordered below.
  const sRank = new Uint32Array(n).fill(0xffffffff);
  const pos = new Uint32Array(n);
  keyed.forEach((s, i) => s.r.forEach((o, j) => {
    if (o < n && sRank[o] === 0xffffffff) {
      sRank[o] = i;
      pos[o] = j;
    }
  }));
  const loose = new Map<number, Path | null>();
  const sectionOf = (o: number): Path | null => {
    if (!loose.has(o)) {
      let best: Path | null = null;
      for (const i of index.f[o] ?? []) if (subjects[i]?.facet === 'section' && cmpPath(pathOf(i), best) < 0) best = pathOf(i);
      loose.set(o, best);
    }
    return loose.get(o)!;
  };
  const order = Uint32Array.from({ length: n }, (_, o) => o).sort(
    (a, b) =>
      spOf(index.sp[a]) - spOf(index.sp[b]) ||
      sRank[a]! - sRank[b]! ||
      pos[a]! - pos[b]! ||
      (sRank[a] === 0xffffffff ? cmpPath(sectionOf(a), sectionOf(b)) || (index.p[a] ?? Infinity) - (index.p[b] ?? Infinity) : 0) ||
      a - b,
  );
  const rank = new Uint32Array(n);
  order.forEach((o, i) => (rank[o] = i));
  return rank;
}
