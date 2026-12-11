import { describe, expect, it } from 'vitest';
import { seriesRuns } from '../../src/views/browse/sections';

describe('seriesRuns', () => {
  const se: Record<number, string | null> = { 1: 'a', 2: 'a', 3: null, 4: null, 5: 'b', 6: 'a' };
  it('splits the list where the series changes, keeping the order', () => {
    const runs = seriesRuns([1, 2, 3, 4, 5, 6], (o) => se[o], 'p');
    expect(runs.map((r) => [r.se, r.rows])).toEqual([['a', [1, 2]], [null, [3, 4]], ['b', [5]], ['a', [6]]]);
    expect(new Set(runs.map((r) => r.key)).size).toBe(4);
  });
  it('gives an empty list no runs', () => expect(seriesRuns([], () => null)).toEqual([]));
});
