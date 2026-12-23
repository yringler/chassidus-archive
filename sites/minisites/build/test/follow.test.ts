/** Where a class is at a second of it (framework/shared/follow.ts), which decides everything the text page marks. */
import { describe, expect, it } from 'vitest';
import { placeAt, type FollowClass } from '../../framework/shared/follow';

const c: Pick<FollowClass, 'v' | 'a'> = {
  v: [[100, 130, 1, [[100, 110, 0, 20], [120, 130, 20, 40]]], [400, 410, 2, [[400, 410, 0, 9]]], [900, 910, 1, [[900, 910, 0, 20]]]],
  a: [[600, 0]],
};
const at = (s: number): string => {
  const x = placeAt(c, s);
  return x.k === 'here' ? `${x.p} ${x.how} ${x.read[2]}` : x.k;
};

describe('placeAt', () => {
  it('has no place before the first reading, and says when that is', () => expect(placeAt(c, 50)).toEqual({ k: 'before', first: 100 }));
  it('marks the words being read', () => {
    expect(at(105)).toBe('1 reading 0');
    expect(at(125)).toBe('1 reading 20');
  });
  it('keeps the words last read while he talks, then only the paragraph', () => {
    expect(at(180)).toBe('1 recent 20');
    expect(at(390)).toBe('1 old 20');
  });
  it('leaves the page for another chapter, and comes back to a paragraph read before', () => {
    expect(placeAt(c, 700)).toEqual({ k: 'away', chapter: 0 });
    expect(at(905)).toBe('1 reading 0');
  });
  it('depends on the second alone: going back is the same as having been there', () => expect(at(402)).toBe('2 reading 0'));
});
