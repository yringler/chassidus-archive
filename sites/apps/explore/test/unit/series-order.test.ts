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

  it('orders series by series_ord when the data has it', () => {
    // The fixture predates series_ord (d1-9): give one speaker's series a rank, reversed.
    const sp = series.find((s) => s.r.length && s.speaker_id != null)!.speaker_id;
    const mine = series.filter((s) => s.speaker_id === sp && s.r.some((o) => o < index.n));
    const ranked = series.map((s) => {
      const i = mine.indexOf(s);
      return i < 0 ? s : { ...s, series_ord: mine.length - i };
    });
    expect(mine.length).toBeGreaterThan(1);
    const r = seriesRank(index, ranked, subjects);
    const firsts = mine.map((s) => r[s.r.find((o) => o < index.n)!]!);
    expect(firsts).toEqual([...firsts].sort((a, b) => b - a));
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
