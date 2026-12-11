/** Tanya Yomi helpers, on synthetic data (the committed fixture has no `calendar/tanya-yomi.json`). */
import { describe, expect, it } from 'vitest';
import type { TanyaYomi, TanyaYomiPortion } from '@tlt/data/types';
import { byCycle, chapterName, cycleText, partText, portionMap, portionsOf } from '../../src/lib/tanya';

const P = (tyid: number, cycle: 'regular' | 'leap', ord: number, chapters: TanyaYomiPortion['chapters'], r: number[]): TanyaYomiPortion => ({
  tyid,
  cycle,
  ord,
  cal: [`cal:02-${String(ord).padStart(2, '0')}`],
  from: 'x',
  until: null,
  chapters,
  r,
});
const IK26 = 'sec:tanya/igeres_hakodesh:26';
const IK27 = 'sec:tanya/igeres_hakodesh:27';
const ty: TanyaYomi = {
  portions: [
    P(2347, 'leap', 347, [{ sid: IK26, unit: 'IK 26', part: 'end' }, { sid: IK27, unit: 'IK 27', part: 'start' }], [7, 8]),
    P(1318, 'regular', 318, [{ sid: IK26, unit: 'IK 26', part: 'end' }, { sid: IK27, unit: 'IK 27', part: 'start' }], [5, 6]),
    P(1317, 'regular', 317, [{ sid: IK26, unit: 'IK 26', part: 'middle' }], [3]),
    P(2346, 'leap', 346, [{ sid: IK26, unit: 'IK 26', part: 'middle' }], [1, 2]),
  ],
  by_sid: { [IK26]: [1317, 1318, 2346, 2347], [IK27]: [1318, 2347] },
};
const m = portionMap(ty);

describe('portionsOf', () => {
  it('lists the portions that cover a chapter, from by_sid', () => {
    expect(portionsOf(ty, m, IK27).map((p) => p.tyid)).toEqual([1318, 2347]);
  });
  it('gives nothing for a chapter outside the schedule or with no file', () => {
    expect(portionsOf(ty, m, 'sec:rambam/x:1')).toEqual([]);
    expect(portionsOf(null, m, IK26)).toEqual([]);
  });
});

describe('byCycle', () => {
  it('groups regular then leap, each in schedule order, counting recordings', () => {
    const g = byCycle(portionsOf(ty, m, IK26));
    expect(g.map((x) => [x.cycle, x.portions.map((p) => p.tyid), x.rows])).toEqual([
      ['regular', [1317, 1318], 3],
      ['leap', [2346, 2347], 4],
    ]);
  });
  it('leaves out an empty cycle', () => {
    expect(byCycle([ty.portions[0]!]).map((x) => x.cycle)).toEqual(['leap']);
  });
});

describe('labels', () => {
  it('words the part before the chapter in both languages', () => {
    expect(partText('middle', 'IK 26', 'en')).toBe('Middle of IK 26');
    expect(partText('whole', 'LA 5', 'en')).toBe('The whole of LA 5');
    expect(partText('start', 'פרק ה', 'he')).toBe('תחילת פרק ה');
    expect(partText('end', 'פרק ה', 'he')).toBe('סוף פרק ה');
  });
  it('names the cycles', () => {
    expect(cycleText('regular', 'en')).toBe('Regular year');
    expect(cycleText('leap', 'he')).toBe('שנה מעוברת');
  });
});

describe('chapterName', () => {
  const ik = { label_en: 'Igeres HaKodesh', label_he: 'אגרת הקודש' };
  it('puts the work before the chapter, using the number where English has no label', () => {
    expect(chapterName({ label_en: null, label_he: 'פרק כז', n: 27 }, ik, 'en')).toBe('Igeres HaKodesh 27');
    expect(chapterName({ label_en: null, label_he: 'פרק כז', n: 27 }, ik, 'he')).toBe('אגרת הקודש פרק כז');
    expect(chapterName({ label_en: 'Chapter 5', label_he: 'פרק ה', n: 5 }, { label_en: 'Likkutei Amarim', label_he: null }, 'en')).toBe('Likkutei Amarim Chapter 5');
  });
  it('keeps a front-matter label as it is', () => {
    expect(chapterName({ label_en: null, label_he: 'שער בלאט', n: null }, undefined, 'en')).toBe('שער בלאט');
  });
});
