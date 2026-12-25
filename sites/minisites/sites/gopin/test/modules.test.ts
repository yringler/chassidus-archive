/**
 * gopin site modules over the fixture (replan 2026-12): runs (course / chasidut.net series / none),
 * a pass as a course, the two columns with a block for rows with no language, and `/farbrengens/`
 * (by year, one group per `event.key`, rows with no event as "Other farbrengens"). The fixture has no
 * chasidut rows, so those here are synthetic copies of a fixture row.
 */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail, Series } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel, type Model } from '../../../build/data';
import { FIXTURE_DATA } from '../../../build/paths';
import farbrengens, { farbYears } from '../modules/farbrengens';
import { inyanRows } from '../modules/inyanim';
import { byClass, columnsHtml, courses, farbAnchor, partX, runs } from '../modules/lib';
import { sectionMaamar } from '../modules/samachvav';

const base = loadModel(FIXTURE_DATA);
const proto = base.rows[0] as RecordingDetail;
const n = base.rows.length;
const none = { work: [], section: [], cal: [], genre: [], topics: [], units: [], series_ids: [], cal_role: {} } as Partial<RecordingDetail>;
const yearOf = (taught_year: number) => ({ class_date: { taught_year, recorded_date: null, recorded_cal: null, precision: 'hebrew_year', method: 'title_year', ceiling: null, ceiling_method: null } }) as Partial<RecordingDetail>;

function row(i: number, x: Partial<RecordingDetail>): RecordingDetail {
  return { ...proto, ...none, id: `g${i}`, o: n + i, src: 'chasidut', play: null, cluster: null, canonical: true, ...x } as RecordingDetail;
}

const ser = { ...(base.series.values().next().value as Series), id: 'c-test', src: 'chasidut', kind: 'series', shape: 'course', name: 'מאמרי חסידות / המשך', label: 'מאמרי חסידות / המשך', lang: 'yi', series_method: null, r: [] } as unknown as Series;
const farb = (i: number, x: Partial<RecordingDetail>) => row(i, { genre: ['genre:farbrengen'], ...x });
const extra = [
  // a chasidut.net series of three classes (no course), Yiddish, stated years 5773 and 5779
  row(1, { l: 'yi', series_id: 'c-test', series_pos: 2, ...yearOf(5779) }),
  row(2, { l: 'yi', series_id: 'c-test', series_pos: 1, ...yearOf(5773) }),
  row(3, { l: 'yi', series_id: 'c-test', series_pos: 3 }),
  // a pass (no series course)
  row(4, { l: 'he', work: ['work:tanya'], pass: { key: 'work:tanya:40:5773', year: 5773, pos: 2, method: 'section_restart' }, course: { id: 77, method: 'pass' } }),
  row(5, { l: 'he', work: ['work:tanya'], pass: { key: 'work:tanya:40:5773', year: 5773, pos: 1, method: 'section_restart' }, course: { id: 77, method: 'pass' } }),
  // farbrengens: one event in two parts (no language), one more in another year, one with no event
  farb(6, { l: null, event: { key: '40:cal:07-11:5773', method: 'occasion_year' }, part_no: 2, ...yearOf(5773) }),
  farb(7, { l: null, event: { key: '40:cal:07-11:5773', method: 'occasion_year' }, part_no: 1, ...yearOf(5773) }),
  farb(8, { l: 'yi', event: { key: '40:cal:03-19:5774', method: 'occasion_year' }, ...yearOf(5774) }),
  farb(9, { l: 'yi', src: 'hm', ...yearOf(5773) }),
  // a Yiddish class in no course and no chasidut series
  row(10, { l: 'yi', src: 'hm', series_id: null }),
];
const m: Model = { ...base, rows: [...base.rows, ...extra], series: new Map([...base.series, ['c-test', ser]]) };
const fRoute = { path: '/farbrengens/', module: 'site:farbrengens', title: { he: 'התוועדויות', en: 'Farbrengens' } } as unknown as RouteConfig;
const ctx = new SiteCtx({ slug: 'gopin', name: { he: 'ג', en: 'G' } } as never, m, extra, { cycle: new Map() }, [], [fRoute], { contentDir: '.' });

describe('gopin runs and courses', () => {
  it('a pass is a course, its rows in pass order, named by its work and year; a chasidut series is not', () => {
    const cs = courses(ctx);
    expect(cs.map((c) => c.id)).toEqual(['p77']);
    expect(cs[0]!.rows.map((r) => r.id)).toEqual(['g5', 'g4']);
    expect(cs[0]!.pass).toEqual({ key: 'work:tanya:40:5773', year: 5773 });
    expect(cs[0]!.lang).toBe('he');
  });
  it('splits rows into runs: the course, then the chasidut.net series, then rows in neither', () => {
    const rs = runs(ctx, extra.filter((r) => !r.genre.length));
    expect(rs.map((x) => x.key)).toEqual(['cp77', 'sc-test', '-']);
    expect(rs[1]!.series?.id).toBe('c-test');
  });
});

describe('gopin columnsHtml', () => {
  const html = columnsHtml(ctx, extra, { farbrengens: true });
  it('lists the rows with no language below the columns, not in a track', () => {
    const at = html.indexOf('gp-col-none');
    expect(at).toBeGreaterThan(html.indexOf('data-l="yi"'));
    expect(html.slice(at)).toContain('data-id="g6"');
    expect(html.slice(0, at)).not.toContain('data-id="g6"');
  });
  it('gives a column of two runs a subheading or group per run, the series in its order with its years', () => {
    const yi = html.slice(html.indexOf('class="gp-col" data-l="yi"'), html.indexOf('class="gp-col" data-l="he"'));
    expect(yi).toContain('id="r-yi-sc-test"');
    expect(yi).toContain('5773–5779');
    expect(yi.indexOf('data-id="g2"')).toBeLessThan(yi.indexOf('data-id="g1"'));
  });
  it('puts the farbrengens last, each linking to its place on /farbrengens/', () => {
    expect(html).toContain(`/gopin/farbrengens/5774/#${farbAnchor(extra[7]!)}`);
  });
});

describe('gopin /farbrengens/', () => {
  it('groups by year, one farbrengen per event key, parts by part_no, rows with no event as other farbrengens', () => {
    const ys = farbYears(ctx);
    expect(ys.map((y) => y.year)).toEqual([5773, 5774]);
    const y73 = ys[0]!;
    expect(y73.farbs.map((f) => f.event)).toEqual([true, false]);
    expect(y73.farbs[0]!.rows.map((r) => r.id)).toEqual(['g7', 'g6']);
    expect(y73.farbs[1]!.rows.map((r) => r.id)).toEqual(['g9']);
  });
  it('a page a year holds every farbrengen row once, each farbrengen with its anchor; the index links the years', () => {
    const yRoute = { ...fRoute, path: '/farbrengens/:year/' } as unknown as RouteConfig;
    const pages = farbrengens.pages(yRoute, ctx);
    expect(pages.map((p) => p.path)).toEqual(['/farbrengens/5773/', '/farbrengens/5774/']);
    const html = pages.map((p) => farbrengens.render(p, yRoute, ctx)).join('');
    for (const r of extra.filter((x) => x.genre.length)) expect(html.match(new RegExp(`data-id="${r.id}"`, 'g'))?.length).toBe(1);
    expect(html).toContain(`id="${farbAnchor(extra[5]!)}"`);
    expect(farbrengens.render(farbrengens.pages(fRoute, ctx)[0]!, fRoute, ctx)).toContain('href="/gopin/farbrengens/5774/"');
    // A farbrengen of parts has a heading; one recording is its row alone.
    expect(html.match(/<h3 class="gp-farb-h">/g)?.length).toBe(2);
  });
  it('leaves farbrengens out of the topics', () => {
    expect(inyanRows(ctx).some((r) => r.genre.includes('genre:farbrengen'))).toBe(false);
  });
});

describe('gopin: the channel classes on a maamar of the hemshech', () => {
  const S = 'sec:hemshech_samach_vav:hachodesh';
  const at = (maamar: string | null) => ({ hemshech: { hemshech: 'samach-vav', maamar, method: 'section' } }) as unknown as Partial<RecordingDetail>;
  it('a section names the maamar its other rows are placed at, unless they name two', () => {
    const rows = [row(20, { section: [S], ...at('hachodesh') }), row(21, { section: [S] }), row(22, { section: ['sec:x'], ...at('a') }), row(23, { section: ['sec:x'], ...at('b') })];
    expect([...sectionMaamar(rows, 'samach-vav')]).toEqual([[S, 'hachodesh']]);
  });
  it('rows in no class and no series on one maamar are a class, per language, in part order with the source part numbers', () => {
    const c = { course: { id: 5, method: 'piece' } } as Partial<RecordingDetail>;
    const rows = [row(30, { l: 'yi', part_no: 7, series_id: null, ...c }), row(31, { l: 'yi', part_no: 5, series_id: null, ...c }), row(32, { l: 'he', part_no: 6, series_id: null, ...c })];
    const cx = new SiteCtx({ slug: 'gopin' } as never, { ...base, rows: [...base.rows, ...rows] }, rows, { cycle: new Map() }, [], [], { contentDir: '.' });
    const got = byClass(cx, rows);
    expect(got.map((g) => [g.k.key, g.rows.map((r) => r.id)])).toEqual([['d5-yi', ['g31', 'g30']], ['rg32', ['g32']]]);
    expect(partX(got[0]!.k, rows[0]!)?.[0]).toBe('Part 7');
  });
});
