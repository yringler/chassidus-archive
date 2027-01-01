/** `hebrewClasses`: a Hebrew class for each Tanya Yomi portion (../src/tanya-class.ts). Everything here is invented. */
import { describe, expect, it } from 'vitest';
import { hebrewClasses } from '../src/tanya-class';
import type { FollowChapter, RecordingDetail, TanyaYomiPortion } from '../src/types';

const visits = (...l: [s: number, e: number, p: number][]) => l.map(([s, e, p]) => ({ s, e, p }));
const chapter = (sid: string, paras: number, classes: Record<number, ReturnType<typeof visits>>, role: 'main' | 'runs_on' = 'main'): FollowChapter =>
  ({ book: 'tanya', sec: sid, sids: [sid], paras, classes: Object.entries(classes).map(([o, v]) => ({ o: Number(o), role, visits: v })) }) as unknown as FollowChapter;
const rec = (o: number, speaker_id: number, duration_s: number, l = 'he'): RecordingDetail => ({ o, speaker_id, duration_s, l }) as unknown as RecordingDetail;
const portion = (tyid: number, from: string, until: string | null, part: string, sid: string | null = 'c1'): TanyaYomiPortion =>
  ({ tyid, from, until, chapters: [{ sid, unit: '', part }] }) as unknown as TanyaYomiPortion;

describe('hebrewClasses', () => {
  it('takes the class that reads every paragraph and has least besides, from where the portion begins in it', () => {
    const c = chapter('c1', 6, { 0: visits([10, 50, 1], [60, 900, 2], [950, 2000, 4]), 1: visits([300, 400, 4], [700, 800, 3], [810, 1000, 4]), 2: visits([5, 200, 3], [210, 500, 4]) });
    const got = hebrewClasses([portion(1, 'LA 1:1', 'LA 1:3', 'start'), portion(2, 'LA 1:3', 'LA 1:5', 'middle')], [c], [rec(0, 7, 2100), rec(1, 7, 4000), rec(2, 7, 520)]);
    expect(got.get(1)).toEqual({ o: 0, s: 0, e: 900 }); // it begins at 10 seconds: heard from the start
    expect(got.get(2)).toEqual({ o: 2, s: 0, e: 500 });
    const only = hebrewClasses([portion(2, 'LA 1:3', 'LA 1:5', 'middle')], [c], [rec(1, 7, 4000)]);
    expect(only.get(2)).toEqual({ o: 1, s: 700, e: 1000 }); // what he read at 300 was a look ahead
  });
  it('keeps to the teacher who is on the most portions', () => {
    const c = chapter('c1', 4, { 0: visits([0, 300, 1], [300, 600, 2]), 1: visits([0, 300, 3], [300, 600, 4]), 2: visits([0, 200, 1], [200, 400, 2]) });
    const got = hebrewClasses([portion(1, 'LA 1:1', 'LA 1:3', 'start'), portion(2, 'LA 1:3', 'LA 2:1', 'end')], [c], [rec(0, 9, 900), rec(1, 9, 900), rec(2, 3, 400)]);
    expect([got.get(1)?.o, got.get(2)?.o]).toEqual([0, 1]);
  });
  it('gives none in another language, in a class that only runs on into it, one that reads too little, or with no text', () => {
    const p = [portion(1, 'LA 1:1', 'LA 2:1', 'whole')];
    const full = { 0: visits([0, 300, 1], [300, 600, 2]) };
    expect(hebrewClasses(p, [chapter('c1', 2, full)], [rec(0, 9, 900, 'yi')]).size).toBe(0);
    expect(hebrewClasses(p, [chapter('c1', 2, full, 'runs_on')], [rec(0, 9, 900)]).size).toBe(0);
    expect(hebrewClasses(p, [chapter('c1', 5, full)], [rec(0, 9, 900)]).size).toBe(0);
    expect(hebrewClasses([portion(1, 'LA, Title Page 1', null, 'whole', null)], [chapter('c1', 2, full)], [rec(0, 9, 900)]).size).toBe(0);
  });
});
