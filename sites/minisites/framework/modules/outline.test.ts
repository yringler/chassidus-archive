/** Long lists: page size, the two-page rule in chunkGroups, outline.ts and series order. */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import { SiteCtx, type PageSpec } from '../../build/context';
import { loadModel } from '../../build/data';
import { FIXTURE_DATA } from '../../build/paths';
import { firstLetter, groupInPlace, inlineHtml, isOutline, level, letterLevel, outlineLevels, outlinePages, renderOutline, splitRows, trailHtml, unsplitLists, type OutlineAt, type OutlinePage, joinSmall } from './outline';
import { bySeries, chunkGroups, LIST_MAX, PAGE_SIZE, seriesOrder } from './util';

const model = loadModel(FIXTURE_DATA);
const ctx = new SiteCtx({ slug: 't', name: { he: 'ט', en: 'T' } } as never, model, [], {}, [], [], { contentDir: '.' });

let seq = 0;
function row(x: Partial<RecordingDetail>): RecordingDetail {
  const base = model.rows[0] as RecordingDetail;
  const o = seq++;
  return { ...base, id: `x${o}`, o, title: 'שיעור', speaker_id: null, series_id: null, cal: [], cal_role: {}, year: [], genre: [], persons: [], work: [], section: [], hm_paths: [], units: [], part_no: null, duration_s: 600, ...x };
}
const many = (n: number, x: Partial<RecordingDetail>) => Array.from({ length: n }, () => row(x));

/** Leaf pages record what they hold. */
function run(rows: RecordingDetail[], levels?: string[], rootMax?: number) {
  const leaves: { rows: RecordingDetail[]; at: OutlineAt }[] = [];
  const pages = outlinePages(ctx, rows, {
    path: '/all/',
    title: { he: 'הכל', en: 'All' },
    ...(levels ? { levels } : {}),
    ...(rootMax !== undefined ? { rootMax } : {}),
    leaf: (rs, at) => {
      leaves.push({ rows: rs, at });
      return [{ path: at.path, vars: at.vars, title: at.title, data: { leaf: rs.length } }];
    },
  });
  return { pages, leaves, outlines: pages.filter((p) => isOutline(p.data)) as (PageSpec & { data: OutlinePage })[] };
}

describe('page size', () => {
  it('is 200, two pages at most', () => {
    expect(PAGE_SIZE).toBe(200);
    expect(LIST_MAX).toBe(400);
  });
});

describe('chunkGroups', () => {
  const w = () => 1000;
  const g = (...ns: number[]) => ns.map((n, i) => ({ group: i, rows: many(n, {}) }));
  it('puts at most 400 rows on at most two pages (a group is split rather than pushed to a third page)', () => {
    for (const ns of [[190, 150, 60], [160, 160, 80], [399], [1, 199, 199, 1], [50, 50, 50, 50, 50, 50, 50, 50]]) {
      const pages = chunkGroups(null, g(...ns), PAGE_SIZE, w);
      expect(pages.length, ns.join(',')).toBeLessThanOrEqual(2);
      expect(pages.flat().reduce((a, c) => a + c.rows.length, 0)).toBe(ns.reduce((a, b) => a + b, 0));
      for (const p of pages) expect(p.reduce((a, c) => a + c.rows.length, 0)).toBeLessThanOrEqual(200);
    }
  });
  it('still moves a group to a fresh page when that costs no page', () => {
    const pages = chunkGroups(null, g(170, 100), PAGE_SIZE, w);
    expect(pages.length).toBe(2);
    expect(pages[0]?.map((c) => c.rows.length)).toEqual([170]);
    expect(pages[1]?.map((c) => [c.rows.length, c.cont])).toEqual([[100, false]]);
  });
  it('gives one empty page for no rows', () => {
    expect(chunkGroups(null, [], PAGE_SIZE, w)).toEqual([[]]);
  });
});

describe('outline', () => {
  it('leaves a list of 400 rows or fewer to the module', () => {
    const r = run(many(400, { cal: ['cal:01-01'] }));
    expect(r.outlines.length).toBe(0);
    expect(r.leaves.length).toBe(1);
    expect(r.leaves[0]?.at.path).toBe('/all/');
  });

  it('splits by the first level that splits; counts equal the rows on the linked page', () => {
    // One speaker (does not split), 3 months of 150, 5 rows in Teves (inline), 3 undated (inline).
    const rows = [
      ...many(150, { speaker_id: 8, cal: ['cal:01-05'] }),
      ...many(150, { speaker_id: 8, cal: ['cal:03-19'] }),
      ...many(150, { speaker_id: 8, cal: ['cal:07-15'] }),
      ...many(5, { speaker_id: 8, cal: ['cal:04-10'] }),
      ...many(3, { speaker_id: 8 }),
    ];
    const r = run(rows);
    expect(r.outlines.length).toBe(1);
    const o = r.outlines[0]!.data;
    expect(o.level).toBe('month');
    expect(o.entries.map((e) => [e.key, e.count])).toEqual([['01', 150], ['03', 150], ['07', 150]]);
    for (const e of o.entries) {
      const leaf = r.leaves.find((l) => ctx.base + l.at.path === e.href);
      expect(leaf?.rows.length).toBe(e.count);
      expect(leaf?.at.keys).toEqual({ month: e.key });
      expect(leaf?.at.trail.map((c) => c.href)).toEqual(['/t/all/']);
    }
    expect(o.chunks.map((c) => [c.group.key, c.rows.length])).toEqual([['04', 5], [null, 3]]);
    expect(o.paging.pages).toBe(1);
    const html = renderOutline(ctx, r.outlines[0]!);
    expect(html).toContain('href="/t/all/03/"');
    expect(html).toContain('ms-outline-list');
    // Machine keys for the client's "today" marks: the level on the list, the key on each entry.
    expect(html).toContain('<ul class="ms-index ms-outline-list" data-level="month">');
    expect(html).toContain('<li data-k="03"><a href="/t/all/03/">');
  });

  it('honours the levels it is given and recurses into a child over 400', () => {
    const rows = [
      ...many(300, { cal: ['cal:03-19'] }),
      ...many(250, { cal: ['cal:03-20'] }),
      ...many(100, { cal: ['cal:07-15'] }),
    ];
    const r = run(rows, ['month', 'day']);
    const root = r.outlines.find((p) => p.path === '/all/')!.data;
    expect(root.entries.map((e) => [e.key, e.count])).toEqual([['03', 550], ['07', 100]]);
    const kislev = r.outlines.find((p) => p.path === '/all/03/')!.data;
    expect(kislev.level).toBe('day');
    expect(kislev.entries.map((e) => [e.href, e.count])).toEqual([['/t/all/03/03-19/', 300], ['/t/all/03/03-20/', 250]]);
    expect(kislev.at.trail.length).toBe(1);
    expect(r.leaves.find((l) => l.at.path === '/all/03/03-19/')?.at.keys).toEqual({ month: '03', day: '03-19' });
  });

  it('gives loose rows over 400 a page of their own', () => {
    // Two years of 250 and 450 rows with no year: the 450 cannot stay inline.
    const rows = [...many(250, { year: ['year:5740'] }), ...many(250, { year: ['year:5750'] }), ...many(450, { genre: ['genre:farbrengen'] })];
    const r = run(rows, ['year', 'genre']);
    const root = r.outlines.find((p) => p.path === '/all/')!.data;
    expect(root.level).toBe('year');
    expect(root.entries.map((e) => [e.key, e.count, e.href])).toEqual([['5740', 250, '/t/all/5740/'], ['5750', 250, '/t/all/5750/'], [null, 450, '/t/all/other/']]);
    expect(root.chunks.length).toBe(0);
    expect(r.leaves.find((l) => l.at.path === '/all/other/')?.rows.length).toBe(450);
  });

  it('pages inline rows on at most two pages (a level under half the rows still splits when the rest fits)', () => {
    // 380 rows in groups of 5 (all inline) and two groups of 100: the outline page holds 380 rows.
    const days = Array.from({ length: 76 }, (_, i) => `cal:0${1 + (i % 9)}-${String(1 + Math.floor(i / 9)).padStart(2, '0')}`);
    const rows = [...many(100, { cal: ['cal:10-01'] }), ...many(100, { cal: ['cal:10-02'] }), ...days.flatMap((d) => many(5, { cal: [d] }))];
    const r = run(rows, ['day']);
    const roots = r.outlines.filter((p) => p.data.at.path === '/all/');
    expect(roots.map((p) => p.path)).toEqual(['/all/', '/all/page/2/']);
    expect(roots.flatMap((p) => p.data.chunks.flatMap((c) => c.rows)).length).toBe(380);
  });

  it('stamps fields onto every outline page (for site modules that read a wrapped module\'s data)', () => {
    const rows = [...many(300, { cal: ['cal:03-19'] }), ...many(300, { cal: ['cal:03-20'] })];
    const pages = outlinePages(ctx, rows, { path: '/x/', title: { he: 'x', en: 'x' }, levels: ['day'], stamp: { sid: 'cal:03-19', key: 'k' }, leaf: () => [] });
    expect(pages[0]?.data).toMatchObject({ kind: 'outline', sid: 'cal:03-19', key: 'k' });
  });

  it('falls back to the plain list, flagged unsplit (note + build report), when nothing splits', () => {
    const r = run(many(500, { speaker_id: 8 }), ['speaker']);
    expect(r.outlines.length).toBe(0);
    expect(r.leaves[0]?.rows.length).toBe(500);
    expect(r.leaves[0]?.at.unsplit).toBe(true);
    expect(trailHtml(ctx, [], true)).toContain('ms-unsplit');
    expect(trailHtml(ctx, [])).toBe('');
    expect(unsplitLists(ctx)).toContainEqual({ path: '/all/', rows: 500 });
  });

  it('rootMax outlines a short top list; the pages under it and an unsplittable list stay plain', () => {
    const r = run([...many(30, { speaker_id: 8 }), ...many(25, { speaker_id: 9 })], ['speaker'], 0);
    expect(r.outlines.length).toBe(1);
    expect(r.outlines[0]?.data.entries.map((e) => e.count)).toEqual([30, 25]);
    expect(r.leaves.map((l) => [l.rows.length, l.at.unsplit ?? false])).toEqual([[30, false], [25, false]]);
    const flat = run(many(50, { speaker_id: 8 }), ['speaker'], 0);
    expect(flat.outlines.length).toBe(0);
    expect(flat.leaves[0]?.at.unsplit).toBeUndefined();
  });

  it('orders series by number, not by size (the level, its inline groups and bySeries with ctx)', () => {
    const ord = seriesOrder(ctx);
    expect(['s10', 's2', 's1'].sort(ord)).toEqual(['s1', 's2', 's10']);
    expect(level(ctx, 'series').order?.('s10', 's2')).toBeGreaterThan(0);
    const rows = [...many(3, { series_id: 's10' }), ...many(1, { series_id: 's2' }), ...many(2, { series_id: null })];
    expect(bySeries(rows, ctx).map(([k]) => k)).toEqual(['s2', 's10', null]);
    expect(bySeries(rows).map(([k]) => k)).toEqual(['s10', 's2', null]);
  });

  it('splitRows needs two groups of ten holding half the rows (or leaving at most max)', () => {
    const lv = [level(ctx, 'year')];
    expect(splitRows([...many(10, { year: ['year:5740'] }), ...many(10, { year: ['year:5741'] }), ...many(25, {})], lv, { max: 20 })).toBeNull();
    expect(splitRows([...many(10, { year: ['year:5740'] }), ...many(9, { year: ['year:5741'] }), ...many(5, {})], lv)).toBeNull();
    // Under half, but a later level covering half wins over the fallback.
    const mixed = [...many(10, { year: ['year:5740'], genre: ['genre:sicha'] }), ...many(10, { year: ['year:5741'], genre: ['genre:sicha'] }), ...many(25, { genre: ['genre:farbrengen'] })];
    expect(splitRows(mixed, [level(ctx, 'year'), level(ctx, 'genre')])?.level.name).toBe('genre');
    expect(splitRows(mixed, [level(ctx, 'year')])?.level.name).toBe('year');
    const s = splitRows([...many(10, { year: ['year:5740'] }), ...many(10, { year: ['year:5741'] }), ...many(20, {})], lv);
    expect(s?.groups.map((g) => g.key)).toEqual(['5740', '5741']);
    expect(s?.inline.map((g) => [g.key, g.rows.length])).toEqual([[null, 20]]);
  });

  it('reads the outline param, with href links to existing pages', () => {
    const lv = outlineLevels(ctx, { outline: ['month', { level: 'day', href: '/d/:key/' }] });
    expect(lv.map((l) => l.name)).toEqual(['month', 'day']);
    expect(lv[1]?.href?.('03-19', [])).toBe('/t/d/03-19/');
    expect(outlineLevels(ctx, {}, ['year']).map((l) => l.name)).toEqual(['year']);
    expect(() => outlineLevels(ctx, { outline: ['nope'] })).toThrow();
    expect(() => outlineLevels(ctx, { outline: [{ level: 'day', href: '/d/' }] })).toThrow();
    // A linked entry makes no child page.
    const rows = [...many(300, { cal: ['cal:03-19'] }), ...many(300, { cal: ['cal:03-20'] })];
    const leaves: string[] = [];
    const pages = outlinePages(ctx, rows, { path: '/x/', title: { he: 'x', en: 'x' }, levels: lv.slice(1), leaf: (rs, at) => (leaves.push(at.path), []) });
    expect(leaves).toEqual([]);
    expect((pages[0]?.data as OutlinePage).entries.map((e) => e.href)).toEqual(['/t/d/03-19/', '/t/d/03-20/']);
  });

  it('over twenty small series: those of six or fewer share one group, before the untagged, no row lost', () => {
    const inline = [...Array.from({ length: 18 }, (_, i) => ({ key: `s${i}`, rows: many(7, {}) })), ...Array.from({ length: 4 }, (_, i) => ({ key: `t${i}`, rows: many(2, {}) })), { key: null, rows: many(3, {}) }];
    const j = joinSmall(inline);
    expect(j.length).toBe(20);
    expect(j.slice(-2).map((g) => [g.key, g.rows.length])).toEqual([['~few', 8], [null, 3]]);
    const short = inline.slice(5);
    expect(joinSmall(short)).toBe(short);
  });

  it('letters fold final forms and slug in ASCII', () => {
    expect(firstLetter('"ךלך')).toBe('כ');
    expect(firstLetter('  abc')).toBe('A');
    expect(firstLetter('123')).toBeNull();
    const l = letterLevel((r) => r.title);
    expect(l.slug('ש')).toBe('shin');
    expect(['ת', 'א', 'B'].sort(l.order)).toEqual(['א', 'ת', 'B']);
  });

  it('every built-in level has keys, labels and ASCII slugs', () => {
    const r = row({ speaker_id: 8, series_id: '717', cal: ['cal:03-19'], year: ['year:5739'], genre: ['genre:farbrengen'], section: ['sec:tanya/likkutei_amarim:27'], work: ['work:tanya'], hm_paths: [[1, 2]], drive: { playlists: [{ pn: 68, name: 'History' }] } as unknown as NonNullable<RecordingDetail['drive']> });
    for (const name of ['month', 'day', 'decade', 'year', 'speaker', 'series', 'part', 'book', 'sefer', 'album', 'playlist', 'genre', 'letter']) {
      const lv = level(ctx, name);
      const ks = lv.keys(r);
      expect(ks.length, name).toBeGreaterThan(0);
      for (const k of ks) {
        expect(lv.slug(k), name).toMatch(/^[a-z0-9-]+$/);
        expect(lv.label(k), name).not.toBe('');
      }
    }
    expect(level(ctx, 'book').keys(r)).toEqual(['work:tanya/likkutei_amarim']);
    expect(level(ctx, 'decade').keys(r)).toEqual(['5730']);
  });
});

describe('inlineHtml', () => {
  const ids = [...model.series.keys()].slice(0, 9);
  const groups = (rows: RecordingDetail[]) => (inlineHtml(ctx, [{ group: { key: null, label: 'x', count: rows.length }, rows, start: 0, cont: false }]).match(/<summary/g) ?? []).length;
  it('a long group: eight or more series of one row share one group, no row lost', () => {
    expect(ids.length).toBe(9);
    const rows = [...ids.slice(0, 8).flatMap((id) => many(1, { series_id: id })), ...many(5, { series_id: ids[8] as string }), ...many(40, {})];
    const html = inlineHtml(ctx, [{ group: { key: null, label: 'x', count: rows.length }, rows, start: 0, cont: false }]);
    expect(html).toContain('One recording each');
    for (const r of rows) expect(html).toContain(r.id);
    expect(groups(rows)).toBe(4); // the group itself, the series of five, the singles, the rest
  });
  it('a dozen headings of one row each: neighbours share one heading, no row lost', () => {
    const chunk = (key: string | null, rows: RecordingDetail[]) => ({ group: { key, label: `L${key}`, count: rows.length }, rows, start: 0, cont: false });
    const cs = [chunk('a', many(1, {})), chunk('b', many(3, {})), ...Array.from({ length: 11 }, (_, i) => chunk(String(i), many(1, {})))];
    const html = inlineHtml(ctx, cs);
    expect(html.match(/<summary/g)).toHaveLength(3);
    expect(html).toContain('L0 – L10');
    for (const c of cs) for (const r of c.rows) expect(html).toContain(r.id);
    expect(inlineHtml(ctx, cs.slice(0, 9)).match(/<summary/g)).toHaveLength(9);
  });
  it('fewer keep a group each', () => {
    expect(groups([...ids.slice(0, 7).flatMap((id) => many(1, { series_id: id })), ...many(40, {})])).toBe(9);
  });
});

describe('groupInPlace', () => {
  it('keeps a small group of an ordered level in its place, not under "Not in any of these"', () => {
    // Derech Chaim: chapter 1 has two classes, chapters 3 and 4 more; chapter 1 still comes first.
    const y40 = many(2, { year: ['year:5740'] });
    const y41 = many(4, { year: ['year:5741'] });
    const y42 = many(4, { year: ['year:5742'] });
    const none = many(1, {});
    const gs = groupInPlace(ctx, [...y41, ...none, ...y42, ...y40], [level(ctx, 'year')]);
    expect(gs?.map((g) => [g.key, g.rows.length])).toEqual([['5740', 2], ['5741', 4], ['5742', 4], [null, 1]]);
  });

  it('merges a dozen ordered groups of one row each into runs, and keeps them when they hold more', () => {
    const years = (n: number) => Array.from({ length: 13 }, (_, i) => many(i < 2 ? 4 : n, { year: [`year:${5740 + i}`] })).flat();
    expect(groupInPlace(ctx, years(1), [level(ctx, 'year')])?.map((g) => g.rows.length)).toEqual([10, 9]);
    expect(groupInPlace(ctx, years(2), [level(ctx, 'year')])).toHaveLength(13);
  });

  it('still puts small groups of an unordered level in the trailing group', () => {
    const gs = groupInPlace(ctx, [...many(4, { speaker_id: 1 }), ...many(4, { speaker_id: 2 }), ...many(2, { speaker_id: 3 })], [level(ctx, 'speaker')]);
    expect(gs?.map((g) => [g.key, g.rows.length])).toEqual([['1', 4], ['2', 4], [null, 2]]);
  });
});
