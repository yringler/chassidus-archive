import { describe, expect, it } from 'vitest';
import type { Model } from '../contract';
import { classOrder } from '../../pages/a2/list';

/** Rows 0-3 are one class in two parts and two loose rows; 4-7 are a series of videos in no class. */
const series = { id: 's', r: [6, 4, 7, 5] };
const unit = (ord: number) => [{ uid: 1, ord }];
const rows = [
  { units: unit(2), series_id: null, part_no: 2 },
  { units: [], series_id: null, part_no: null },
  { units: [], series_id: null, part_no: null },
  { units: unit(1), series_id: null, part_no: 1 },
  { units: [], series_id: 's', part_no: 2 },
  { units: [], series_id: 's', part_no: null },
  { units: [], series_id: 's', part_no: 1 },
  { units: [], series_id: 's', part_no: 3 },
  { units: [], series_id: 'gone', part_no: 1 },
];
const model = { rows, unit: () => ({ r: [0, 3] }), seriesById: (id: string) => (id === 's' ? series : undefined) } as unknown as Model;

describe('classOrder', () => {
  it('keeps the parts of a class together, and a series in no class in its own order', () => {
    expect(rows.map((_, i) => i).sort((a, b) => classOrder(model, a, b))).toEqual([3, 0, 1, 2, 6, 4, 7, 5, 8]);
  });
});
