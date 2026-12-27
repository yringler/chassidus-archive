/** The rounds a teacher taught a chapter in (`RecordingDetail.round`), on the chapter's page and on his slice of it. */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ClassRound, isRebbe, type Ordinal, type RecordingDetail } from '@tlt/data/types';
import type { Model } from '../contract';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import { byRound, roundSpeakers, sortGrouped } from '../../pages/a2/list';
import { splitRows } from '../../pages/a2/scope-view';

const SITES = join(import.meta.dirname, '../../../../..');
const base = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const WORK = base.subject('work:kuntresim')!;
const TEACHER = base.speakers.find((s) => !isRebbe(s))!.id;

const round = (key: string, year: number | null, ord: number): ClassRound =>
  ({ key, about: WORK.sid, no: null, ord, he: key, en: key, year, method: year ? 'taught_year' : 'source' });

/** The fixture's first rows as one teacher's, each of a round, in the series given (null: none). */
function lay(of: readonly (readonly [ClassRound | undefined, number | null])[]) {
  const rows = base.rows.map((r, i): RecordingDetail => {
    const x = of[i];
    if (!x) return r;
    const { round: _, ...rest } = r;
    return { ...rest, speaker_id: TEACHER, series_id: x[1] as RecordingDetail['series_id'], src: 'hm', units: [], ...(x[0] ? { round: x[0] } : {}) };
  });
  const sp = base.index.sp.map((s, i) => (of[i] ? TEACHER : s));
  const model: Model = { ...base, rows, index: { ...base.index, sp } };
  const ctx = createCtx(model, { urls: new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`])), snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
  return { model, ctx, list: of.map((_, i) => i as Ordinal) };
}
const [A, B, SITE] = [round('5773-5774', 5773, 1), round('5778', 5778, 2), round('chasidut-net', null, 3)];

describe('rounds', () => {
  it('a short list in tidy series keeps its series', () => {
    const { model, list } = lay([[A, 1], [A, 1], [B, 2], [B, 2]]);
    expect(roundSpeakers(model, list, WORK).size).toBe(0);
  });
  it('a series that holds two rounds is split, however short', () => {
    const { model, list } = lay([[A, 1], [B, 1]]);
    expect([...roundSpeakers(model, list, WORK)]).toEqual([TEACHER]);
  });
  it('a round of something else does not count', () => {
    const { model, list } = lay([[A, 1], [{ ...B, about: 'work:other' as ClassRound['about'] }, 1]]);
    expect(roundSpeakers(model, list, WORK).size).toBe(0);
  });
  it('a long list goes by round: in their order, then what is in no round', () => {
    const { model, ctx, list } = lay([...Array(5).fill([SITE, 1]), ...Array(4).fill([B, 1]), ...Array(3).fill([A, 2]), [undefined, null]]);
    const sub = byRound(ctx, model, list, WORK);
    const sorted = sortGrouped(model, list, { key: () => 'x', head: () => '', sub });
    expect([...new Set(sorted.map((o) => sub.head(sub.key(o)).replace(/<[^>]+>/g, ' ').trim().split(/\s+/)[0]))]).toEqual(['5773-5774', '5778', 'chasidut-net', 'Not']);
  });
  it('is how a teacher’s own page of the chapter is grouped', () => {
    const { model, ctx, list } = lay([...Array(6).fill([B, 1]), ...Array(6).fill([A, 1])]);
    const g = splitRows(ctx, model, list, WORK, () => null);
    expect(new Set(sortGrouped(model, list, g).map((o) => g.key(o)))).toEqual(new Set(['round-5773-5774', 'round-5778']));
    expect(g.id!('round-5778')).toBe('g-round-5778');
  });
});
