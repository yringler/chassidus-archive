import { describe, expect, it } from 'vitest';
import { seriesRank } from '../../src/lib/series-order';
import { index, series, subjects } from './fixture';

const rank = seriesRank(index, series, subjects);
const byRank = Array.from({ length: index.n }, (_, o) => o).sort((a, b) => rank[a]! - rank[b]!);

describe('seriesRank', () => {
  it('is a permutation of the ordinals', () => {
    expect(new Set(rank).size).toBe(index.n);
    expect(Math.max(...rank)).toBe(index.n - 1);
  });

  it('keeps each series together, in the order of its r', () => {
    for (const s of series) {
      const mine = s.r.filter((o) => o < index.n);
      if (mine.length < 2) continue;
      const rs = mine.map((o) => rank[o]!);
      expect(rs, s.id).toEqual([...rs].sort((a, b) => a - b));
      // contiguous among rows of the same speaker
      const at = byRank.filter((o) => index.sp[o] === index.sp[mine[0]!]);
      const i = at.indexOf(mine[0]!);
      expect(at.slice(i, i + mine.length), s.id).toEqual(mine);
    }
  });

  it('puts numbered series of one speaker and work in series_no order', () => {
    const groups = new Map<string, typeof series>();
    for (const s of series) {
      if (s.series_no == null || !s.r.length || s.section_scope.length) continue;
      const k = `${s.speaker_id}|${s.work}`;
      (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
    }
    for (const g of groups.values()) {
      const sorted = [...g].sort((a, b) => rank[a.r[0]!]! - rank[b.r[0]!]!);
      expect(sorted.map((s) => s.series_no)).toEqual(sorted.map((s) => s.series_no).sort((a, b) => a! - b!));
    }
  });

  it('puts rows in no series after the series of their speaker', () => {
    for (const sp of new Set(index.sp)) {
      const rows = byRank.filter((o) => index.sp[o] === sp);
      const firstLoose = rows.findIndex((o) => index.se[o] == null);
      if (firstLoose < 0) continue;
      expect(rows.slice(firstLoose).every((o) => index.se[o] == null || !series.some((s) => s.id === index.se[o]))).toBe(true);
    }
  });
});
