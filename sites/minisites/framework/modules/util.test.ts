/** sortInClass: the parts of several classes of one series stay together, in the series' order. */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import { loadModel } from '../../build/data';
import { FIXTURE_DATA } from '../../build/paths';
import { apart, bySpeaker, sortInClass } from './util';

const model = loadModel(FIXTURE_DATA);
let seq = 0;
function row(x: Partial<RecordingDetail>): RecordingDetail {
  // The fixture row's own series_pos is dropped: a row without one is part of what is tested.
  const { series_pos: _pos, ...base } = model.rows[0] as RecordingDetail;
  const o = seq++;
  return { ...base, id: `x${o}`, o, series_id: 's1', units: [], part_no: null, ...x };
}

describe('sortInClass', () => {
  it('keeps each class of a series whole, by series_pos (Derech Chaim: chapter 1 parts, then chapter 2)', () => {
    // Recording order (o) and part numbers alone would interleave: 1.1, 2.1, 1.2, 2.2.
    const c2p1 = row({ units: [{ uid: 2, ord: 1 }] as RecordingDetail['units'], part_no: 1, series_pos: 3 });
    const c1p1 = row({ units: [{ uid: 1, ord: 1 }] as RecordingDetail['units'], part_no: 1, series_pos: 1 });
    const c2p2 = row({ units: [{ uid: 2, ord: 2 }] as RecordingDetail['units'], part_no: 2, series_pos: 4 });
    const c1p2 = row({ units: [{ uid: 1, ord: 2 }] as RecordingDetail['units'], part_no: 2, series_pos: 2 });
    expect(sortInClass([c2p1, c2p2, c1p2, c1p1]).map((r) => r.id)).toEqual([c1p1, c1p2, c2p1, c2p2].map((r) => r.id));
  });

  it('groups by series first, and falls back to part_no, then ordinal, without series_pos', () => {
    const b = row({ series_id: 's2', series_pos: 1 });
    const a2 = row({ part_no: 2 });
    const a1 = row({ part_no: 1 });
    expect(sortInClass([b, a2, a1]).map((r) => r.id)).toEqual([a1, a2, b].map((r) => r.id));
  });
});

describe('bySpeaker and apart: the Rebbe is not ranked among the teachers', () => {
  const rows = [
    row({ speaker_id: null }), row({ speaker_id: null }), row({ speaker_id: null }),
    row({ speaker_id: 5 }), row({ speaker_id: 6 }), row({ speaker_id: 6 }),
    row({ speaker_id: 87, rebbe_speaks: true }),
  ];
  it('puts him first, then the teachers by count, then rows with no speaker', () => {
    expect(bySpeaker(rows).map(([id]) => id)).toEqual([87, 6, 5, null]);
  });
  it('splits his rows from the teachers', () => {
    const { rebbe, teachers } = apart(rows);
    expect(rebbe.map(([id]) => id)).toEqual([87]);
    expect(teachers.map(([id]) => id)).toEqual([6, 5, null]);
  });
});
