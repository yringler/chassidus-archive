/**
 * Browse's "Series order" (`sort=series`): every recording's rank, so a list of any filter reads
 * series by series, each series in its own order. Read from fields only (AGENTS.md: sites never
 * parse text):
 *
 * - Series are ranked by
 *   1. speaker (`Series.speaker_id`), the speaker with the most recordings first, none last;
 *   2. work (`Series.work`) in book order: the `Subject.ord` path from the root (rebbe → work);
 *   3. where the series starts: its first `section_scope` section in book order, a series not
 *      limited to sections (empty scope) first;
 *   4. `series_no` (the source's `Series #n`), unnumbered last;
 *   5. size (`Series.count`), largest first; then `id`.
 * - Inside a series, the series' own order: its position in `Series.r` (the data build's `order`
 *   rule: sections in book order, then `part_no`).
 * - Rows in no series come after the series of their speaker, by their first section in book
 *   order, then `part_no` (`p`), then ordinal.
 *
 * Steps 1–5 rank series in this site; a committed series rank in the data would replace them.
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
  const bySid = new Map(subjects.map((s, i) => [s.sid, i]));
  const sidPath = (sid: string | null | undefined): Path | null => {
    const i = sid == null ? undefined : bySid.get(sid);
    return i === undefined ? null : pathOf(i);
  };

  // 1. speakers by recordings in the index, most first
  const spCount = new Map<number, number>();
  for (let o = 0; o < n; o++) {
    const sp = index.sp[o];
    if (sp != null) spCount.set(sp, (spCount.get(sp) ?? 0) + 1);
  }
  const spRank = new Map([...spCount].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([sp], i) => [sp, i]));
  const spOf = (sp: number | null | undefined): number => (sp == null ? spRank.size : (spRank.get(sp) ?? spRank.size));

  // 2–5. series
  const keyed = series.map((s) => ({
    s,
    sp: spOf(s.speaker_id),
    work: sidPath(s.work),
    start: s.section_scope.length ? s.section_scope.map(sidPath).filter((p): p is Path => p !== null).sort(cmpPath)[0] ?? null : [],
  }));
  keyed.sort(
    (a, b) =>
      a.sp - b.sp ||
      cmpPath(a.work, b.work) ||
      cmpPath(a.start, b.start) ||
      (a.s.series_no ?? Infinity) - (b.s.series_no ?? Infinity) ||
      b.s.count - a.s.count ||
      (a.s.id < b.s.id ? -1 : a.s.id > b.s.id ? 1 : 0),
  );

  // Each row's place: [speaker, series rank, position in series] for rows in a series;
  // [speaker, after every series, …] for the rest, ordered below.
  const sRank = new Uint32Array(n).fill(0xffffffff);
  const pos = new Uint32Array(n);
  keyed.forEach(({ s }, i) => s.r.forEach((o, j) => {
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
