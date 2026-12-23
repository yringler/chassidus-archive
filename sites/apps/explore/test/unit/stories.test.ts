import { describe, expect, it } from 'vitest';
import { TOLD_MOST, bySeries } from '../../src/views/stories/model';

const some = (n: number, id: string) => Array.from({ length: n }, () => ({ id }));

describe('one teller’s stories', () => {
  it('stay one list while they fit', () => {
    expect(bySeries(some(TOLD_MOST, 'a'), () => 'x').map((g) => g.list.length)).toEqual([TOLD_MOST]);
    expect(bySeries([], () => null)).toEqual([]);
  });
  it('are divided by series, a long series into parts, and those of none come last', () => {
    const all = [...some(50, 'none'), ...some(20, 'b'), ...some(60, 'a')];
    const g = bySeries(all, (id) => (id === 'none' ? null : id));
    expect(g.map((x) => [x.se, x.part, x.of, x.list.length])).toEqual([['a', 1, 2, 40], ['a', 2, 2, 20], ['b', 1, 1, 20], [null, 1, 2, 40], [null, 2, 2, 10]]);
    expect(new Set(g.map((x) => x.key)).size).toBe(g.length);
  });
});
