/** `portionClasses`: each teacher's class on each Tanya Yomi portion (../src/tanya-class.ts). Everything here is invented. */
import { describe, expect, it } from 'vitest';
import { portionClasses } from '../src/tanya-class';
import type { FollowChapter, RecordingDetail, TanyaYomiPortion } from '../src/types';

const visits = (...l: [s: number, e: number, p: number][]) => l.map(([s, e, p]) => ({ s, e, p }));
const chapter = (n: number, paras: number, classes: Record<number, ReturnType<typeof visits>>, role: 'main' | 'runs_on' = 'main'): FollowChapter =>
  ({ book: 'tanya', n, sec: `c${n}`, sids: [`c${n}`], paras, classes: Object.entries(classes).map(([o, v]) => ({ o: Number(o), role, visits: v })) }) as unknown as FollowChapter;
const rec = (o: number, speaker_id: number | null, duration_s: number, l = 'he', more = {}): RecordingDetail => ({ o, speaker_id, duration_s, l, ...more }) as unknown as RecordingDetail;
const portion = (tyid: number, from: string, until: string | null, part: string, r: number[] = [], sid: string | null = 'c1'): TanyaYomiPortion =>
  ({ tyid, from, until, r, chapters: [{ sid, unit: '', part }] }) as unknown as TanyaYomiPortion;
const whole = (r: number[] = []) => portion(1, 'LA 1:1', 'LA 2:1', 'whole', r);

describe('portionClasses: where a class starts and stops', () => {
  const at = (v: ReturnType<typeof visits>, length = 4000) => portionClasses([portion(2, 'LA 1:3', 'LA 1:5', 'middle')], [chapter(1, 6, { 0: v })], [rec(0, 7, length)]).get(2)?.classes[0];
  it('stops where the class goes on to the next portion, not at the last words read', () => {
    expect(at(visits([10, 600, 1], [700, 800, 3], [810, 1000, 4], [1500, 1600, 5]))).toEqual({ o: 0, s: 700, e: 1500 });
  });
  it('takes no notice of a look ahead, or back', () => {
    expect(at(visits([10, 600, 1], [610, 615, 3], [620, 690, 2], [700, 800, 3], [805, 810, 5], [820, 1000, 4], [1500, 1600, 5], [1700, 1710, 4]))).toEqual({ o: 0, s: 700, e: 1500 });
  });
  it('plays from the start, and to the end, when those are near', () => {
    expect(at(visits([60, 800, 3], [810, 1000, 4]), 1900)).toEqual({ o: 0, s: 0, e: 1900 });
    expect(at(visits([60, 800, 3], [810, 1000, 4], [1850, 1890, 5]), 1900)).toEqual({ o: 0, s: 0, e: 1900 });
  });
  it('sees the next chapter as what comes after', () => {
    const c = [chapter(1, 2, { 0: visits([0, 300, 1], [300, 600, 2]) }), chapter(2, 2, { 0: visits([900, 1500, 1]) }, 'runs_on')];
    expect(portionClasses([whole()], c, [rec(0, 7, 4000)]).get(1)?.classes).toEqual([{ o: 0, s: 0, e: 900 }]);
  });
});

describe('portionClasses: which classes', () => {
  const full = visits([0, 300, 1], [300, 600, 2]);
  const classes = (rows: RecordingDetail[], v = Object.fromEntries(rows.map((r) => [r.o, full])), r: number[] = []) => portionClasses([whole(r)], [chapter(1, 2, v)], rows).get(1);
  it('gives one for each teacher and language, the one that reads most with the least besides, Yiddish first', () => {
    const got = classes([rec(0, 7, 2000), rec(1, 7, 900), rec(2, 7, 700), rec(3, 7, 700, 'yi'), rec(4, 8, 700, 'en')], { 0: full, 1: full, 2: visits([0, 600, 1]), 3: full, 4: full });
    expect(got?.classes.map((c) => c.o)).toEqual([3, 1, 4]);
    expect(got?.he?.o).toBe(1);
  });
  it("leaves out the day's own teacher in that language, one with no name, the Rebbe, and a class that passes through", () => {
    expect(classes([rec(0, 7, 900, 'en'), rec(1, 7, 900, 'en'), rec(2, null, 900), rec(3, 87, 900, 'yi', { rebbe_speaks: true })], undefined, [1])?.classes).toEqual([]);
    expect(classes([rec(0, 7, 4000)], { 0: visits([1000, 1040, 1], [1040, 1060, 2], [1080, 2000, 2]) })?.classes.length).toBe(1);
    expect(portionClasses([portion(1, 'LA 1:1', 'LA 1:2', 'start')], [chapter(1, 2, { 0: visits([1000, 1040, 1], [1050, 2000, 2]) })], [rec(0, 7, 4000, 'yi')]).get(1)?.classes).toEqual([]);
  });
  it('keeps the Hebrew class for the few lines to the teacher who is on the most portions', () => {
    const c = chapter(1, 4, { 0: visits([0, 300, 1], [300, 600, 2]), 1: visits([0, 300, 3], [300, 600, 4]), 2: visits([0, 200, 1], [200, 400, 2]) });
    const got = portionClasses([portion(1, 'LA 1:1', 'LA 1:3', 'start'), portion(2, 'LA 1:3', 'LA 2:1', 'end')], [c], [rec(0, 9, 900), rec(1, 9, 900), rec(2, 3, 400)]);
    expect([got.get(1)?.he?.o, got.get(2)?.he?.o]).toEqual([0, 1]);
    expect(got.get(1)?.classes.map((x) => x.o)).toEqual([0, 2]);
  });
  it('gives none in a class that only runs on into it, one that reads too little, or with no text', () => {
    expect(portionClasses([whole()], [chapter(1, 2, { 0: full }, 'runs_on')], [rec(0, 9, 900)]).get(1)).toEqual({ classes: [] });
    expect(portionClasses([whole()], [chapter(1, 5, { 0: full })], [rec(0, 9, 900)]).get(1)).toEqual({ classes: [] });
    expect(portionClasses([portion(1, 'LA, Title Page 1', null, 'whole', [], null)], [chapter(1, 2, { 0: full })], [rec(0, 9, 900)]).get(1)).toEqual({ classes: [] });
    expect(classes([rec(0, 9, 900, 'yi')])?.he).toBeUndefined();
  });
});
