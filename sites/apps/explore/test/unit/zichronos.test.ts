/**
 * zichronos.app in explore (pipeline d1-11): pieces folded where their full recording is listed
 * (index `pc`), the same way in Browse's engine and the speaker page's outline counts; the player's
 * chapters (installments); the Stories view's order of Rabbi Seligson's index and its day filter.
 * The fixture has no zichronos rows, so rows of it are given `pc` here.
 */
import { describe, expect, it } from 'vitest';
import { buildFacets } from '@tlt/data-client';
import type { RecordingIndex, Subject, ZichronosSubject } from '@tlt/data/types';
import { browseHref, readBrowse, slugMap } from '../../src/lib/browse';
import { chapterAt, chaptersOf, pieceStart } from '../../src/lib/chapters';
import { runQuery, type EngineState } from '../../src/lib/query';
import { buildLook, facts, folded, planList, type Sel } from '../../src/views/speaker/model';
import { calKey, daySubjects, storyFilter, subjectsOf } from '../../src/views/stories/model';
import { index, subjects } from './fixture';

const bySid = new Map(subjects.map((s) => [s.sid, s]));
const sid = (s: string) => bySid.get(s)!;
const state = (x: RecordingIndex): EngineState => ({ index: x, fx: buildFacets(x, subjects.map((s) => s.facet)), titles: [], order: new Uint32Array(), rank: new Uint32Array() });
// Some rows of the fixture given index `pc` (`{ piece: full }`).
const withPc = (pairs: Record<number, number>, base: RecordingIndex = index): RecordingIndex => ({ ...base, pc: Array.from({ length: base.n }, (_, o) => pairs[o] ?? null) });

describe('Browse folds pieces whose full recording is in the result', () => {
  const x = withPc({ 1: 0, 3: 2 });
  const st = state(x);
  const maamar = sid('genre:maamar').i;

  it('hides the piece only when the full recording is listed too', () => {
    const plain = runQuery(state(index), { filter: { genre: [maamar] }, limit: 1000 });
    const got = runQuery(st, { filter: { genre: [maamar] }, limit: 1000 });
    expect(plain.rows).toContain(1); // rows 0 and 1 are both maamarim
    expect(got.rows).not.toContain(1);
    expect(got.total).toBe(plain.total - 1);
    expect(got.folded).toEqual([1]); // Browse's groups list it where its full recording is not
    // Row 3 (calendar 09-06) is inside row 2, which lacks that day: the day lists it.
    const day = runQuery(st, { filter: { calendar: [sid('cal:09-06').i] }, limit: 100 });
    expect(day.rows).toContain(3);
    // With copies shown, nothing is folded.
    expect(runQuery(st, { filter: { genre: [maamar] }, canonical: false, limit: 0 }).total).toBe(runQuery(state(index), { filter: { genre: [maamar] }, canonical: false, limit: 0 }).total);
  });

  it('every facet count is what choosing that value returns', () => {
    for (const filter of [{}, { sp: [8] }, { genre: [maamar] }]) {
      const r = runQuery(st, { filter, limit: 0, counts: ['calendar', 'genre', 'sp', 'parsha'] });
      for (const g of ['calendar', 'genre', 'sp', 'parsha'] as const)
        for (const [v, n] of r.counts[g] ?? []) {
          if (!n) continue;
          const f = { ...filter, [g]: [v] };
          expect(runQuery(st, { filter: f, limit: 0 }).total, `${JSON.stringify(filter)} ${g}=${v}`).toBe(n);
        }
    }
  });
});

describe('speaker page: pieces of the same speaker are folded, counts still equal Browse', () => {
  // Every row one speaker's; row 0 (calendar 07-21) is a piece of row 2 (no calendar), row 1 of row 0's
  // neighbour 4, so the outline's calendar entries must count row 0 as Browse lists it.
  const x = withPc({ 0: 2, 1: 4 }, { ...index, sp: index.sp.map(() => 1) });
  const look = buildLook(subjects);
  const st = state(x);
  const sm = slugMap(subjects);
  const none: Sel = { rebbe: null, work: null, from: null, to: null };
  const rows = facts(x, look, 1);

  it('leaves the pieces out of the facts and keeps them aside', () => {
    expect(rows.some((f) => f.o === 0 || f.o === 1)).toBe(false);
    expect(folded(x, look, 1).map((p) => [p.f.o, p.full.o])).toEqual([[0, 2], [1, 4]]);
    // A piece inside another speaker's recording is its own fact.
    const y = withPc({ 0: 2 }, { ...index, sp: index.sp.map((_, o) => (o === 2 ? 2 : 1)) });
    expect(facts(y, look, 1).some((f) => f.o === 0)).toBe(true);
  });

  it('outline counts equal Browse with the fold', () => {
    const fold = folded(x, look, 1);
    for (const limit of [5, 10, 20]) {
      const p = planList(x, look, rows, none, limit, fold);
      for (const sec of p.sections)
        for (const e of sec.entries) {
          if (sec.level === 'page') continue;
          const q = new URL('http://x' + browseHref({ filter: { sp: [1], [sec.level]: [e.v] } }, sm)).searchParams;
          expect(runQuery(st, { filter: readBrowse(q, sm).filter, limit: 0 }).total, `${limit} ${sec.level}=${e.v}`).toBe(e.n);
        }
    }
  });
});

describe('player chapters', () => {
  const ins = [
    { i: 1, title: 'a', at_sec: 0, end_sec: 60, pieces: [], piece_method: null },
    { i: 2, title: 'b', at_sec: 60, end_sec: 300, pieces: ['z-x'], piece_method: 'derived_exact_at' as const },
    { i: 3, title: 'c', at_sec: 300, end_sec: 400, pieces: [], piece_method: null },
  ];
  it('finds the chapter at the playhead', () => {
    expect(chapterAt(ins, 0)).toBe(0);
    expect(chapterAt(ins, 59)).toBe(0);
    expect(chapterAt(ins, 60)).toBe(1);
    expect(chapterAt(ins, 1000)).toBe(2);
    expect(chapterAt(ins.slice(1), 10)).toBe(-1);
    expect(chapterAt([], 10)).toBe(-1);
  });
  it('reads installments and a piece’s place in its full recording', () => {
    const z = { installments: ins, piece_of: null } as never;
    expect(chaptersOf({ zichronos: z })).toBe(ins);
    expect(chaptersOf({})).toEqual([]);
    expect(pieceStart({ zichronos: { installments: [], piece_of: { id: 'z-a', at_sec: 75, installment: 2, method: 'derived_exact_at' } } as never })).toEqual({ id: 'z-a', at: 75, installment: 2 });
    expect(pieceStart({ zichronos: { installments: [], piece_of: { id: 'z-a', at_sec: null, installment: null, method: null } } as never })).toBeNull();
  });
});

describe('stories: Rabbi Seligson’s index', () => {
  const z = (no: number, kind: ZichronosSubject['kind'], cal: string[], heb_year: number | null = null): ZichronosSubject =>
    ({ key: 1000 + no, no, name: `s${no}`, kind, cal, year: [], heb_year, refs: [] }) as unknown as ZichronosSubject;
  const look = (s: string): Subject | undefined => bySid.get(s);

  it('orders dates and occasions by the calendar, Adar I before Adar, named periods last', () => {
    const list = [z(1, 'date', ['cal:06-14']), z(2, 'date', ['cal:13-14']), z(3, 'date', ['cal:bein_hametzarim']), z(4, 'date', ['cal:01-06']), z(5, 'date', ['cal:05-10']), z(6, 'date', []), z(7, 'date', ['cal:03'])];
    expect(subjectsOf(list, 'date', look).map((s) => s.no)).toEqual([4, 7, 5, 2, 1, 3, 6]);
    expect(calKey(z(8, 'month', ['cal:03']), look)).toEqual([0, 3, 0]);
  });

  it('orders years by year and topics by the index', () => {
    const list = [z(3, 'year', [], 5741), z(1, 'year', [], 5712), z(9, 'topic', []), z(2, 'topic', [])];
    expect(subjectsOf(list, 'year', look).map((s) => s.no)).toEqual([1, 3]);
    expect(subjectsOf(list, 'topic', look).map((s) => s.no)).toEqual([2, 9]);
  });

  it('a day’s stories: its date and named days, zichronos rows only', () => {
    const subs = daySubjects({ cal: 'cal:01-06', named: ['cal:shabbos_shuva', 'cal:01-06', 'cal:nothing'] }, look);
    expect(subs.map((s) => s.sid)).toEqual(['cal:01-06', 'cal:shabbos_shuva']);
    expect(storyFilter(subs)).toEqual({ calendar: [sid('cal:01-06').i, sid('cal:shabbos_shuva').i], src: ['zichronos'] });
  });
});
