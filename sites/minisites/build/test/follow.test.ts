/** Where a class is at a second of it (framework/shared/follow.ts), which decides everything the text page marks. */
import { describe, expect, it } from 'vitest';
import type { FollowRead } from '@tlt/data/types';
import { joinPlaces, placeAt, printed, type FollowClass, type FollowRow } from '../../framework/shared/follow';
import type { RowData } from '../../framework/shared/row';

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
  it('has no place at any second in a class with none', () => expect(placeAt({ v: [], a: [] }, 50)).toEqual({ k: 'unmarked' }));
  it('depends on the second alone: going back is the same as having been there', () => expect(at(402)).toBe('2 reading 0'));
});

describe('the text from the Worker', () => {
  const row = (u: string | null): FollowRow => ({ r: { p: u === null ? null : { u, m: 'audio/mpeg' } } as RowData, x: null, a: [] });
  it('gives a class its places by the file that was timed, and leaves out one with none', () => {
    const text = { classes: [{ qid: 'q', lang: 'he' as const, audio_url: 'a.mp3', audio_sha256: 'x', visits: [{ s: 1, e: 9, p: 3, reads: [[1, 9, 0, 4] as FollowRead] }] }] };
    expect(joinPlaces([row('a.mp3'), row('b.mp3'), row(null)], text).map((c) => c.v)).toEqual([[[1, 9, 3, [[1, 9, 0, 4]]]]]);
  });
  it('keeps a class that is known to have no place', () => expect(joinPlaces([{ ...row('b.mp3'), u: true }], { classes: [] }).map((c) => c.v)).toEqual([[]]));
  it('begins a new line of print where the text says so, and every character keeps its place', () => {
    expect([printed({ text: 'אבגד הוז' }), printed({ text: 'חטיכ למ', breaks: [5] })]).toEqual(['אבגד הוז', 'חטיכ\nלמ']);
  });
});
