/** What the player offers beside a class: notes with their parts, and the page of the Tanya text to follow in. */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import { followHref, onText, partsIn, type FollowIndex } from '../../src/lib/class-aids';

type Zichronos = NonNullable<RecordingDetail['zichronos']>;
const chapters = (n: number) => ({ installments: Array.from({ length: n }, (_, i) => ({ i, at_sec: i * 60 })) }) as unknown as Zichronos;

describe('partsIn', () => {
  it('is known from the row before the parts index is in', () => {
    expect(partsIn({ id: 'a', transcript: true }, null)).toBe(0);
    expect(partsIn({ id: 'a', transcript: true }, { a: 7 })).toBe(7);
  });
  it('is null without notes, and where the bar lists chapters', () => {
    expect(partsIn(null, { a: 7 })).toBeNull();
    expect(partsIn({ id: 'a', transcript: false }, { a: 7 })).toBeNull();
    expect(partsIn({ id: 'a', transcript: true, zichronos: chapters(3) }, { a: 7 })).toBeNull();
    expect(partsIn({ id: 'a', transcript: true, zichronos: chapters(0) }, { a: 7 })).toBe(7);
  });
});

describe('followHref', () => {
  const f: FollowIndex = { pages: ['/tanya/x/1/text/', '/tanya/x/2/text/'], at: { 'y-1': [[100, 1], [500, 0]], none: [] } };
  const at = (t: number, id = 'y-1') => followHref(f, id, t, 'https://c');
  it('is the chapter he is in, and before the first, the one he comes to', () => {
    expect([at(0), at(499), at(507)]).toEqual([
      'https://c/tanya/x/2/text/?with=y-1&t=0',
      'https://c/tanya/x/2/text/?with=y-1&t=490',
      'https://c/tanya/x/1/text/?with=y-1&t=500',
    ]);
  });
  it('is null for a class that cannot be followed, and before the index is in', () => {
    expect([at(5, 'other'), at(5, 'none'), followHref(null, 'y-1', 5, 'https://c')]).toEqual([null, null, null]);
  });
});

it('asks for the text only on Tanya', () => {
  expect([onText({ work: ['work:tanya', 'work:tanya/daily'] }), onText({ work: ['work:torah_or'] }), onText({ work: ['work:hayom_yom'] }), onText(null)]).toEqual([true, true, false, false]);
});
