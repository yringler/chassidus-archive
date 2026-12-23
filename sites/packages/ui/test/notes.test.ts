import { describe, expect, it } from 'vitest';
import type { NoteMoment, NoteSection } from '@tlt/data/types';
import { groupOutline, onlyIn, placeMoments, sectionAt } from '../src/notes';

const sec = (s: number, e = s + 100): NoteSection => ({ s, e, kind: 'explanation', title: ['t', 'כ'], gist: null });
const mom = (s: number): NoteMoment => ({ s, e: s + 5, kind: 'story', title: ['t', 'כ'], gist: null, teaches: null, answer: null, extent: null, basis: null, alone: true, hedged: false });
const long = Array.from({ length: 21 }, (_, i) => sec(i * 400));

describe('class notes', () => {
  it('puts a moment in the section it starts in, and one before the first section in the first', () => {
    const outline = [sec(10), sec(200)];
    const { inside, loose } = placeMoments({ outline, moments: [mom(5), mom(150), mom(200)] });
    expect(outline.map((o) => inside.get(o)?.length)).toEqual([2, 1]);
    expect(loose).toEqual([]);
    expect(placeMoments({ outline: [], moments: [mom(5)] }).loose).toHaveLength(1);
  });
  it('groups only a long outline: by class when it holds several, else by hour', () => {
    expect(groupOutline({ outline: long.slice(0, 20), sessions: [] })).toHaveLength(1);
    expect(groupOutline({ outline: long, sessions: [] }).map((g) => g.head?.[0])).toEqual(['Hour 1', 'Hour 2', 'Hour 3']);
    expect(groupOutline({ outline: long, sessions: [0, 4000] }).map((g) => [g.head?.[0], g.list.length])).toEqual([['Class 1', 10], ['Class 2', 11]]);
  });
  it('finds the part being heard, and none before the first', () => {
    const o = [sec(10), sec(200)];
    expect(sectionAt(o, 5)).toBeNull();
    expect(sectionAt(o, 199)).toBe(o[0]);
    expect(sectionAt(o, 200)).toBe(o[1]);
  });
  it('says when only one language is there', () => {
    expect(onlyIn({ langs: ['en', 'he'] })).toBeNull();
    expect(onlyIn({ langs: ['he'] })?.[0]).toBe('In Hebrew only for now.');
  });
});
