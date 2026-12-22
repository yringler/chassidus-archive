/**
 * reb-shlomo-kaplan helpers (replans 2026-12): tracks and their labels, the sefer a course sits on, rows in
 * no course (talks with no work; a sefer's loose rows), and the farbrengen grid (occasion × year). Synthetic
 * rows over the fixture: the fixture has none of his courses.
 */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel, type Model } from '../../../build/data';
import { FIXTURE_DATA } from '../../../build/paths';
import { farbDay, farbYear, loose, talks, trackLabel, trackRows, workOfRows, works, yearSpan, type Course, type Row } from '../modules/lib';
import { farbGrid } from '../modules/farbrengens';

const base = loadModel(FIXTURE_DATA);
const proto = base.rows[0] as RecordingDetail;
const date = (y: number | null) => (y === null ? null : { taught_year: y, recorded_date: null, recorded_cal: null, precision: 'hebrew_year', method: 'title_year', ceiling: null, ceiling_method: null }) as RecordingDetail['class_date'];
function row(o: number, x: Partial<RecordingDetail>): Row {
  return { ...proto, id: `k${o}`, o: 1e6 + o, play: null, series_id: null, course: null, work: [], section: [], parsha: [], cal: [], genre: [], class_date: date(null), ...x } as Row;
}

const LA = 'work:tanya/likkutei_amarim';
const sefRoute = { path: '/sefarim/', module: 'site:sefarim', params: { works: [{ work: 'work:torah_or', key: 'torah-or' }, { work: LA, key: 'likkutei-amarim' }] } } as unknown as RouteConfig;
function ctxOf(rows: Row[]): SiteCtx {
  const m: Model = { ...base, rows: [...base.rows, ...rows] };
  return new SiteCtx({ slug: 'reb-shlomo-kaplan' } as never, m, rows, { cycle: new Map() }, [], [sefRoute], { contentDir: '.' });
}

describe('yearSpan', () => {
  it('gives one year, a range, or null', () => {
    expect(yearSpan([5779])?.[0]).toBe('5779');
    expect(yearSpan([5775, 5776, 5779])?.[0]).toBe('5775–5779');
    expect(yearSpan([])).toBeNull();
  });
});

describe('trackLabel', () => {
  const ctx = ctxOf([]);
  it('is the language alone when the course has one track in it', () => {
    const a = [row(1, { l: 'yi', class_date: date(5779) })];
    expect(trackLabel(ctx, 'lyi', a, new Map([['lyi', a]])).en).toBe('Yiddish');
  });
  it('names two tracks of one language by the years taught where those differ', () => {
    const a = [row(1, { l: 'yi', series_id: 's1', class_date: date(5776) })];
    const b = [row(2, { l: 'yi', series_id: 's2', class_date: date(5779) }), row(3, { l: 'yi', series_id: 's2', class_date: date(5780) })];
    const all = new Map([['ss1', a], ['ss2', b]]);
    expect(trackLabel(ctx, 'ss1', a, all).en).toBe('Yiddish, 5776');
    expect(trackLabel(ctx, 'ss2', b, all).en).toBe('Yiddish, 5779–5780');
  });
  it('falls back to "another run" when the years do not tell the tracks apart', () => {
    const a = [row(1, { l: 'en', series_id: 's1' })];
    const b = [row(2, { l: 'en', series_id: 's2' })];
    const all = new Map([['ss1', a], ['ss2', b]]);
    expect(trackLabel(ctx, 'ss1', a, all).en).toBe('English, another run');
  });
});

describe('tracks', () => {
  const many = (o: number, n: number, x: Partial<RecordingDetail>) => Array.from({ length: n }, (_, i) => row(o + i, { part_no: i + 1, series_pos: i + 1, ...x }));
  it('names two runs of one year by their source', () => {
    const a = [row(1, { l: 'yi', src: 'hm', series_id: 's1', class_date: date(5782) })];
    const b = [row(2, { l: 'yi', src: 'ytchassidus', series_id: 's2', class_date: date(5782) })];
    const all = new Map([['ss1', a], ['ss2', b]]);
    expect(trackLabel(ctxOf([]), 'ss1', a, all).en).toBe('Yiddish, 5782, Heichal Menachem');
    expect(trackLabel(ctxOf([]), 'ss2', b, all).en).toBe('Yiddish, 5782, YouTube');
  });
  it('splits a language by series only when it has more than four recordings', () => {
    const few = [...many(1, 2, { l: 'yi', series_id: 's1' }), ...many(5, 2, { l: 'yi', series_id: 's2' })];
    expect([...trackRows(few).keys()]).toEqual(['lyi']);
    const more = [...many(1, 3, { l: 'yi', series_id: 's1' }), ...many(5, 2, { l: 'yi', series_id: 's2' })];
    expect([...trackRows(more).keys()]).toEqual(['ss1', 'ss2']);
  });
  it('makes a series in two languages a track in each', () => {
    const rs = [...many(1, 5, { l: 'en', series_id: 's1' }), ...many(10, 5, { l: 'yi', series_id: 's1' })];
    expect([...trackRows(rs).keys()]).toEqual(['ss1-en', 'ss1-yi']);
  });
  it('keeps the playlist order when session numbers repeat (two texts in one playlist)', () => {
    const rs = [1, 1, 2, 2, 3].map((p, i) => row(i, { l: 'en', series_id: 's1', part_no: p, series_pos: [1, 4, 2, 5, 3][i] as number }));
    expect(trackRows(rs).get('ss1')?.map((r) => r.id)).toEqual(['k0', 'k2', 'k4', 'k1', 'k3']);
  });
});

describe('the sefer of a course with no work in courses.json', () => {
  const route = { ...sefRoute, params: { works: [...(sefRoute.params as { works: object[] }).works, { work: 'more:maamarim', key: 'more', genre: 'genre:maamar', title: { en: 'More', he: 'עוד' } }] } } as unknown as RouteConfig;
  const ws = works(new SiteCtx({ slug: 'reb-shlomo-kaplan' } as never, base, [], { cycle: new Map() }, [], [route], { contentDir: '.' }));
  it('is the one all its rows name, else the entry for their genre, else none', () => {
    expect(workOfRows(ws, [row(1, { work: ['work:torah_or'] }), row(2, { work: ['work:torah_or'] })])).toBe('work:torah_or');
    expect(workOfRows(ws, [row(1, { genre: ['genre:maamar'] })])).toBe('more:maamarim');
    expect(workOfRows(ws, [row(1, { genre: ['genre:maamar'], work: ['work:rambam'] })])).toBeNull();
    expect(workOfRows(ws, [row(1, {})])).toBeNull();
  });
});

describe('rows in no course', () => {
  const rows = [
    row(1, { course: { id: 1, method: 'piece' }, work: ['work:torah_or'] }),
    row(2, { work: [LA, 'work:tanya'], section: ['sec:tanya/likkutei_amarim:13'] }),
    row(3, {}),
    row(4, { genre: ['genre:ideas'], cal: ['cal:07-15'] }),
  ];
  const ctx = ctxOf(rows);
  it('a row with no course and no work is a talk; one with a listed work is loose on that sefer', () => {
    expect(talks(ctx).map((r) => r.id)).toEqual(['k3', 'k4']);
    expect([...loose(ctx).entries()].map(([w, rs]) => [w, rs.map((r) => r.id)])).toEqual([[LA, ['k2']]]);
  });
  it('fails the build on a row in no course whose work no sefer page lists', () => {
    const bad = ctxOf([row(5, { work: ['work:derech_mitzvosecha'] })]);
    expect(() => loose(bad)).toThrow(/no listed sefer/);
  });
});

describe('farbrengen grid', () => {
  const farb = (id: number, day: string | null, year: number | null, parts = 1): Course => ({
    id, key: `c-${id}`, rule: 'event', subject: null, tracks: [], label: { en: String(id), he: String(id) }, work: null, farbrengen: true, group: null, missing: [], ord: id,
    taught: year ? [year] : [],
    rows: Array.from({ length: parts }, (_, i) => row(id * 10 + i, { genre: ['genre:farbrengen'], cal: day ? [day.slice(0, 6), day] : [], class_date: date(year) })),
  });
  const cs = [farb(1, 'cal:01-15', 5776), farb(2, 'cal:01-15', 5779, 3), farb(3, 'cal:10-12', 5777), farb(4, 'cal:10-12', null), farb(5, null, 5778)];
  it('reads the occasion from the first day sid and the year from class_date', () => {
    expect(farbDay(cs[1] as Course)).toBe('cal:01-15');
    expect(farbYear(cs[1] as Course)).toBe(5779);
    expect(farbYear(cs[3] as Course)).toBeNull();
  });
  it('has a column for every year from first to last, then "not given", and the farbrengens with no day last', () => {
    const g = farbGrid(cs);
    expect(g.years).toEqual([5776, 5777, 5778, 5779, 0]);
    expect(g.days).toEqual(['cal:01-15', 'cal:10-12', '']);
    expect(g.cell.get('cal:01-15|5779')?.map((c) => c.id)).toEqual([2]);
    expect(g.cell.get('cal:10-12|0')?.map((c) => c.id)).toEqual([4]);
    // Every farbrengen is in exactly one cell.
    expect([...g.cell.values()].flat().length).toBe(cs.length);
  });
});
