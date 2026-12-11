import { describe, expect, it } from 'vitest';
import { foldParts } from '../../src/views/browse/parts';

describe('foldParts', () => {
  // rows 0–2 are unit 7, row 3 has none, rows 4–5 are unit 9, row 6 is alone in unit 11.
  const unit: Record<number, number | null> = { 0: 7, 1: 7, 2: 7, 3: null, 4: 9, 5: 9, 6: 11 };
  const unitOf = (o: number) => unit[o];
  it('folds each unit of two or more rows at its first row, in list order', () => {
    expect(foldParts([4, 0, 3, 1, 6, 5, 2], unitOf, 'g')).toEqual([
      { key: 'g:9', uid: 9, rows: [4, 5] },
      { key: 'g:7', uid: 7, rows: [0, 1, 2] },
      3,
      6,
    ]);
  });
  it('leaves a group that is one unit as it is', () => {
    expect(foldParts([0, 1, 2], unitOf)).toEqual([0, 1, 2]);
  });
});
