/** Where a class is at a second of it (framework/shared/follow.ts), which decides everything the text page marks. */
import { describe, expect, it } from 'vitest';
import type { FollowRead } from '@tlt/data/types';
import { shiurId } from '../../framework/modules/follow-text';
import { coverOf, joinPlaces, lineName, marginOf, partNames, placeAt, printed, queueOf, shiurHere, shiurimOf, startIn, startOf, verseLines, whereIn, type FollowClass, type FollowRow } from '../../framework/shared/follow';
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
    expect(placeAt(c, 700)).toEqual({ k: 'away', chapter: 0, back: 900 });
    expect(placeAt({ v: c.v.slice(0, 2), a: c.a }, 700)).toEqual({ k: 'away', chapter: 0, back: null });
    expect(at(905)).toBe('1 reading 0');
  });
  it('depends on the second alone: going back is the same as having been there', () => expect(at(402)).toBe('2 reading 0'));
});

describe('where in a class a chapter is', () => {
  const cls = (w: FollowRow['w'], t: FollowRow['t'], a: FollowRow['a'], on: number | null = w === 'main' ? null : 4): Pick<FollowRow, 'a' | 'w' | 'on' | 't'> => ({ w, t, a, on });
  it('is from its beginning when the class is on it', () => {
    const w = whereIn(cls('main', [[20, 900]], []));
    expect([w, startIn(w)]).toEqual([{ k: 'all' }, null]);
  });
  it('is still from its beginning after a line of another chapter, and later after some minutes of one', () => {
    expect(whereIn(cls('main', [[170, 900]], [[5, 1]]))).toEqual({ k: 'all' });
    const w = whereIn(cls('main', [[720, 900]], [[5, 1]]));
    expect([w, startIn(w)]).toEqual([{ k: 'later', chapter: 1, at: 720 }, 720]);
  });
  it('is later when the class goes on into it, and at first when it is finished there', () => {
    const later = whereIn(cls('runs_on', [[1254, 1690]], [[80, 4]]));
    expect([later, startIn(later)]).toEqual([{ k: 'later', chapter: 4, at: 1254 }, 1254]);
    const until = whereIn(cls('runs_on', [[54, 500], [600, 780]], [[550, 4], [800, 4]]));
    expect([until, startIn(until)]).toEqual([{ k: 'until', chapter: 4, at: 780 }, null]);
  });
});

describe('a shiur', () => {
  /** `h`: its shiur; `ps`: the paragraphs it reads. */
  const q = (id: string, h: string, ps: number[], o: Partial<FollowClass> = {}): FollowClass => ({
    h, w: 'main', x: null, n: null, on: null, a: [], t: [], v: ps.map((p, i) => [i * 10, i * 10 + 5, p, []]),
    r: { id, sp: Number(h.split('.')[1]), p: { u: id, m: '' } } as unknown as RowData, ...o,
  });
  const ids = (l: readonly FollowClass[]): string => l.map((c) => c.r.id).join('');
  const over = { w: 'runs_on' as const };
  const all = [q('b', 'sp.1.r.x', [3, 4], { n: 2 }), q('a', 'sp.1.r.x', [1, 2], { n: 1 }), q('z', 'sp.1.r.x', [1], over), q('d', 'sp.1.r.y', [2, 3]), q('c', 'sp.1.r.y', [1]), q('e', 'sp.2', [1, 2, 3, 4], { rb: true }), q('f', 'sp.3', [1], over)];
  const units = new Map([1, 2, 3, 4].map((p) => [p, p]));
  const list = shiurimOf(all);

  it('is a teacher and the time he taught it; with no teacher known, a series or the class itself', () => {
    const r = { id: 'c-1', speaker_id: 58, series_id: 's1' } as unknown as Parameters<typeof shiurId>[0];
    expect([shiurId({ ...r, round: { key: '5773-5774' } } as typeof r), shiurId(r), shiurId({ ...r, speaker_id: null }), shiurId({ ...r, speaker_id: null, series_id: null })])
      .toEqual(['sp.58.r.5773-5774', 'sp.58', 'x.s1', 'x.c-1']);
  });
  it('has its parts by number, or by where they begin, and those of another chapter apart', () => {
    expect(list.map((s) => [s.id, ids(s.parts), ids(s.over)])).toEqual([['sp.1.r.x', 'ab', 'z'], ['sp.1.r.y', 'cd', ''], ['sp.2', 'e', ''], ['sp.3', '', 'f']]);
    expect([partNames(list[0]!), partNames(list[1]!)]).toEqual([[1, 2], [1, 2]]);
    expect(partNames({ parts: [{ n: 2 }, { n: 3 }] })).toEqual([2, 3]);
  });
  it('plays on with its own parts, and never with another year of the same teacher', () => {
    expect(['a', 'd', 'z', 'f'].map((id) => ids(queueOf(all, all.find((c) => c.r.id === id)!)))).toEqual(['ab', 'cd', 'zab', 'f']);
  });
  it('says how much of the text it reads', () => expect(list.map((s) => coverOf(s, units))).toEqual([1, 0.75, 1, 0]));
  it('is kept on another chapter, or else its teacher, or else the fullest that is not the Rebbe\'s', () => {
    const here = (b: Parameters<typeof shiurHere>[2]): string | undefined => shiurHere(list, units, b)?.id;
    expect([here({ h: 'sp.1.r.y', sp: 1 }), here({ h: 'sp.1.r.old', sp: 1 }), here({ h: 'sp.9', sp: 9 }), here({ h: 'x.s', sp: null }), here(null)])
      .toEqual(['sp.1.r.y', 'sp.1.r.x', 'sp.1.r.x', 'sp.1.r.x', 'sp.1.r.x']);
    expect(shiurHere([list[2]!], units, null)?.id).toBe('sp.2');
  });
  it('starts at the part heard last, else after the last one finished, else at the first', () => {
    const parts = [q('a', 'h', [1]), q('b', 'h', [2]), q('c', 'h', [3])];
    const go = (left: Record<string, number>, done: string, recent: string[] = []): string => {
      const s = startOf(parts, (c) => left[c.r.id] ?? 0, (c) => done.includes(c.r.id), recent);
      return `${s?.c.r.id}${s?.from}`;
    };
    expect([go({}, ''), go({ a: 5, b: 7 }, '', ['x', 'a', 'b']), go({ a: 5, b: 7 }, ''), go({}, 'ab'), go({}, 'abc')]).toEqual(['a0', 'a5', 'b7', 'c0', 'a0']);
  });
});

describe('the text from the Worker', () => {
  const row = (u: string | null): FollowRow => ({ h: 'sp.1', n: null, r: { p: u === null ? null : { u, m: 'audio/mpeg' } } as RowData, x: null, a: [], w: 'main', on: null, t: [] });
  it('gives a class its places by the file that was timed, and leaves out one with none', () => {
    const text = { classes: [{ qid: 'q', lang: 'he' as const, audio_url: 'a.mp3', audio_sha256: 'x', visits: [{ s: 1, e: 9, p: 3, reads: [[1, 9, 0, 4] as FollowRead] }] }] };
    expect(joinPlaces([row('a.mp3'), row('b.mp3'), row(null)], text).map((c) => c.v)).toEqual([[[1, 9, 3, [[1, 9, 0, 4]]]]]);
  });
  it('begins a new line of print where the text says so, and every character keeps its place', () => {
    expect([printed({ text: 'אבגד הוז' }), printed({ text: 'חטיכ למ', breaks: [5] })]).toEqual(['אבגד הוז', 'חטיכ\nלמ']);
  });
});

describe('a chapter of verses', () => {
  const lines = verseLines([1, 4], 5);
  it('has the comments of a verse after it, from the numbers of the verses alone', () => {
    expect(lines).toEqual([{ p: 1, verse: 1 }, { p: 2, verse: 1, by: 'rashi' }, { p: 3, verse: 1, by: 'rashi' }, { p: 4, verse: 2 }, { p: 5, verse: 2, by: 'rashi' }]);
  });
  it('names a line by its verse, and a line of another text by its number', () => {
    expect([lineName(lines[3]!, 0), lineName(lines[4]!, 0), lineName(lines[4]!, 1), lineName({ p: 7 }, 0)]).toEqual(['Verse 2', 'Verse 2, Rashi', 'פסוק 2, רש״י', 'Paragraph 7']);
  });
  it('puts the commentator\'s name by his first comment on a verse only', () => {
    expect(lines.map((l, i) => marginOf(l, lines[i - 1]))).toEqual(['1', 'רש״י', '·', '2', 'רש״י']);
  });
});
