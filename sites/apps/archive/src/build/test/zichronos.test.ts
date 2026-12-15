/**
 * zichronos.app in the archive (pipeline d1-11/12): the hub's counting and arrangement (`a2/zichronos.ts`),
 * its pages (`pages/zichronos.ts`), a recording page's parts, and the stories apart on a sefer's page. The
 * fixture has no zichronos rows, so five fixture rows are turned into synthetic ones here.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Ordinal, RecordingDetail, ZichronosFields, ZichronosSubject } from '@tlt/data/types';
import type { Model } from '../contract';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import { bySeries, renderSubject, ZICHRONOS_SUB } from '../../pages/a2/list';
import { zichronos } from '../../pages/a2/zichronos';
import { renderZichronos, zichronosRoutes } from '../../pages/zichronos';
import { renderRecording } from '../../pages/recording';

const SITES = join(import.meta.dirname, '../../../../..');
const base = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const WORK = base.subject('work:kuntresim')!;

const zf = (o: Partial<ZichronosFields>): ZichronosFields => ({
  site_id: 'x', n: null, listing: 'short', desc: null, is_full: false, rebbe_voice: false, spotify_url: null, feed_date: null, feed_order: 1, parts: null,
  installments: [], piece_of: null, same_as: null, year_place: null, subjects: [], subject_cal: [], subject_year: [], subject_topics: [], subject_speakers: [],
  title_heb_years: [], title_greg_years: [], shelf: null, ...o,
});
const yp = (day: number) => ({ month_key: 'tishri', month_name: 'Tishrei', month_order: 1, day, day_order: day, method: 'derived_title_site_rule' as const, cal: `cal:01-${String(day).padStart(2, '0')}` });

// 50 a full recording on 6 Tishrei in two parts, 51 its second part posted on its own (filed on 13 Tishrei),
// 52 a short clip about a sefer with no day, 53 a copy of 52, 54 a Hebrew one with no day.
const Z: Record<number, { id: string; title: string; z: ZichronosFields }> = {
  50: { id: 'z-full', title: 'Full story', z: zf({ n: '10', listing: 'full', is_full: true, feed_order: 3, year_place: yp(6), installments: [
    { i: 1, title: 'Opening', at_sec: 0, end_sec: 300, pieces: [], piece_method: null },
    { i: 2, title: 'The second story', at_sec: 300, end_sec: 600, pieces: ['z-piece'], piece_method: 'derived_exact_at' },
  ] }) },
  51: { id: 'z-piece', title: 'Second story alone', z: zf({ n: '11', listing: 'in_full', feed_order: 4, year_place: yp(13), piece_of: { id: 'z-full', at_sec: 300, installment: 2, method: 'derived_exact_at' } }) },
  52: { id: 'z-short', title: 'About the kuntres', z: zf({ n: '12', listing: 'short', feed_order: 1, subjects: [7], subject_topics: [WORK.sid] }) },
  53: { id: 'z-copy', title: 'About the kuntres', z: zf({ listing: 'same_as', feed_order: 5, same_as: 'z-short' }) },
  54: { id: 'z-he', title: 'בעברית', z: zf({ n: '4-he', listing: 'hebrew', feed_order: 2 }) },
};
const rows: RecordingDetail[] = base.rows.map((r) => {
  const x = Z[r.o];
  return x ? { ...r, id: x.id, title: x.title, src: 'zichronos', series_id: null, units: [], cluster: null, canonical: true, speaker_id: 98, work: r.o === 52 ? [WORK.sid] : [], zichronos: x.z } : r;
});
const n = base.index.n;
const index = {
  ...base.index,
  id: rows.map((r) => r.id),
  src: base.index.src.map((s, o) => (Z[o] ? 'zichronos' : s)),
  f: base.index.f.map((f, o) => (o === 52 ? [WORK.i] : Z[o] ? [] : f)),
  c: base.index.c.map((c, o) => (Z[o] ? null : c)),
  dup: Array.from({ length: n }, (_, o) => (o === 53 ? 1 : 0)),
  pc: Array.from({ length: n }, (_, o) => (o === 51 ? 50 : null)),
} as Model['index'];
const subjects: ZichronosSubject[] = [
  { key: 7, no: 1, name: 'Kuntresim', kind: 'topic', month_key: null, month_name: null, day: null, end_month_key: null, end_day: null, heb_year: null, heb_year_end: null,
    calendar_method: null, cal: [], cal_method: null, year: [], year_method: null, topics: [WORK.sid], topic_speakers: [], topic_method: 'hand_topic_table',
    refs: [{ pos: 1, n: '12', label: 'overview, 3 minutes', id: 'z-short', o: 52, label_parts: [], label_minutes: 3, label_heb_years: [] }] },
];
const byId = new Map(rows.map((r) => [r.id, r]));
const model: Model = {
  ...base,
  rows,
  index,
  zichronosSubjects: subjects,
  recording: (id) => (typeof id === 'number' ? rows[id] : byId.get(id)),
  bySubject: (i) => (i === WORK.i ? [...base.bySubject(i).filter((o) => !Z[o]), 52].sort((a, b) => a - b) : base.bySubject(i).filter((o) => !Z[o] || (o === 52 && i === WORK.i))),
};
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((k) => [k, `/assets/${k}`]));
const ctx = createCtx(model, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
const strip = (h: string) => h.replace(/<t-h>.*?<\/t-h>/g, '');
const render = (path: string) => {
  const r = zichronosRoutes(model).find((x) => x.path === path);
  if (!r) throw new Error(`no route ${path}`);
  return strip(renderZichronos(model, ctx, r.path, r.data));
};

describe('the hub counts each recording once, in one place', () => {
  const z = zichronos(model);
  it('leaves out copies and pieces, places listed rows by day or by listing', () => {
    expect(z.all).toEqual([50, 51, 52, 53, 54]);
    expect(z.counted).toEqual([50, 52, 54]);
    expect(z.inYear).toBe(1);
    expect(z.months.map((m) => [m.key, m.path, m.days.map((d) => [d.order, d.rows, d.inside])])).toEqual([['tishri', '/sources/zichronos/year/tishri', [[6, [50], []], [13, [], [51]]]]]);
    expect(z.rest).toEqual({ full: [], short: [52], hebrew: [54] });
    expect(z.unlisted).toEqual([]);
    expect(z.pieces.get(50)).toEqual([51]);
  });
  it('has a page per month, listing and index subject', () => {
    expect(zichronosRoutes(model).map((r) => r.path)).toEqual([
      '/sources/zichronos', '/sources/zichronos/year', '/sources/zichronos/year/tishri', '/sources/zichronos/short', '/sources/zichronos/hebrew',
      '/sources/zichronos/subjects', '/sources/zichronos/subjects/7',
    ]);
    expect(zichronosRoutes(base)).toEqual([]);
  });
});

describe('hub pages', () => {
  it('the hub links each way in with the count of what it opens', () => {
    const h = render('/sources/zichronos');
    expect(h).toMatch(/href="\/sources\/zichronos\/year">.*?<\/a> <span class="count">1<\/span>/);
    expect(h).toMatch(/href="\/sources\/zichronos\/short">.*?<\/a> <span class="count">1<\/span>/);
    expect(h).not.toContain('href="/sources/zichronos/full"');
  });
  it('a month lists a day’s recordings with their parts, and a piece filed on another day as "also inside"', () => {
    const h = render('/sources/zichronos/year/tishri');
    expect(h).toContain('id="d-6"');
    expect(h).toMatch(/No\. 10<\/t-e><\/span> <a href="\/r\/z-full">/);
    expect(h).toMatch(/<details class="z-in"><summary><span><t-e>2 parts<\/t-e> · <t-e>1 also posted on their own<\/t-e>/);
    expect(h).toContain('href="/r/z-full?t=300"');
    expect(h).toMatch(/id="d-13".*Also inside a longer recording.*href="\/r\/z-piece".*href="\/r\/z-full\?t=300"/s);
    // Only counted rows are `li.rec`: the piece is a plain item, so the day's count is its rows.
    expect(h.match(/<li class="rec"/g)?.length).toBe(1);
  });
  it('a subject page lists its references with the index’s label', () => {
    const h = render('/sources/zichronos/subjects/7');
    expect(h).toMatch(/No\. 12<\/t-e> <span class="z-label"><bdi[^>]*>overview, 3 minutes<\/bdi><\/span>/);
    expect(h).toContain(`href="${WORK.path}"`);
  });
});

describe('a zichronos recording page', () => {
  it('lists the parts with times that seek the player, and the index subjects', () => {
    const h = strip(renderRecording(model, ctx, rows[50]!, '/r/z-full'));
    expect(h).toContain('data-seek="300" data-rec="z-full"');
    expect(h).toContain('href="/r/z-piece"');
    expect(h).toMatch(/Through the year<\/t-e><\/dt><dd><a href="\/sources\/zichronos\/year\/tishri#d-6">/);
    expect(h).toMatch(/aria-label="Breadcrumb".*href="\/sources\/zichronos".*href="\/sources\/zichronos\/year\/tishri"/s);
  });
  it('a piece says which full recording it is inside, from where, with breadcrumbs through it', () => {
    const h = strip(renderRecording(model, ctx, rows[51]!, '/r/z-piece'));
    expect(h).toMatch(/Also inside a full recording<\/t-e>: <a href="\/r\/z-full">.*?href="\/r\/z-full\?t=300"><bdi dir="ltr">5:00<\/bdi>.*?part 2 of 2/);
    expect(h).toMatch(/href="\/sources\/zichronos\/year\/tishri".*href="\/r\/z-full"/s);
  });
  it('a copy points at the recording it repeats', () => {
    expect(strip(renderRecording(model, ctx, rows[53]!, '/r/z-copy'))).toMatch(/second time.*href="\/r\/z-short"/);
  });
});

describe('stories apart from classes', () => {
  it('a sefer page lists zichronos rows under their own heading, not among its classes', () => {
    const route = { path: WORK.path, data: { item: WORK.i, page: 1, pages: 1 } };
    const h = strip(renderSubject(model, ctx, route));
    const at = h.indexOf('id="stories"');
    expect(at).toBeGreaterThan(0);
    expect(h.match(/href="\/r\/z-short"/g)?.length).toBe(1);
    expect(h.indexOf('href="/r/z-short"')).toBeGreaterThan(at);
  });
  it('in a speaker’s group, zichronos rows get their own subheading', () => {
    const sub = bySeries(ctx, model);
    expect(sub.key(52 as Ordinal)).toBe(ZICHRONOS_SUB);
    expect(sub.head(ZICHRONOS_SUB)).toContain('href="/sources/zichronos"');
  });
});
