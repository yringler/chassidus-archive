/** REQUESTS.md batch 2: select `like`, course order, events, today rules, ctx.file, client hooks. */
import { Window } from 'happy-dom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LuachDay, RecordingDetail, Series } from '@tlt/data/types';
import worker, { inIsrael, targetFor } from '../../src/worker';
import { SiteCtx } from '../context';
import type { Model } from '../data';
import { deriveCycle, deriveDays, deriveEvents } from '../derive';
import { DATE_SCRIPT } from '../layout';
import { FIXTURE_DATA } from '../paths';
import { loadModel } from '../data';
import { compile, globMatch, select, validateExpr } from '../select';
import { sectionOrder } from '../../framework/modules/course/index';

const model = loadModel(FIXTURE_DATA);
const env = { cycle: deriveCycle(model) };

/** A detail row with only what a test sets. */
function row(o: number, x: Partial<RecordingDetail>): RecordingDetail {
  const base = model.rows[0] as RecordingDetail;
  return { ...base, id: `t${o}`, o, speaker_id: null, cal: [], cal_role: {}, year: [], hm_paths: [], units: [], part_no: null, section: [], duration_s: 600, ...x };
}

describe('select: like', () => {
  it('matches a glob on a scalar column and never matches null', () => {
    expect(() => validateExpr({ like: ['piece_sid', 'piece:none:*'] })).not.toThrow();
    expect(() => validateExpr({ like: ['work', 'x*'] })).toThrow();
    expect(globMatch('piece:none:*')('piece:none:abc')).toBe(true);
    expect(globMatch('piece:none:*')('piece:87:none')).toBe(false);
    expect(globMatch('*:none:*')('piece:none:x')).toBe(true);
    expect(globMatch('a.b')('axb')).toBe(false);
    const p = compile({ like: ['piece_sid', 'piece:none:*'] });
    expect(p(row(1, { piece_sid: 'piece:none:x' }))).toBe(true);
    expect(p(row(2, { piece_sid: null }))).toBe(false);
    // "piece set and not piece:none:…" (maamarim's selection) = has a piece minus the none rows.
    const set = select(model.rows, { not: { eq: ['piece_sid', null] } } as never, env).length;
    const none = select(model.rows, { like: ['piece_sid', 'piece:none:*'] } as never, env).length;
    const spec = select(model.rows, { all: [{ not: { eq: ['piece_sid', null] } }, { not: { like: ['piece_sid', 'piece:none:*'] } }] } as never, env).length;
    expect(spec).toBe(set - none);
  });
});

describe('course order: section', () => {
  it('plays a chapter-by-chapter series in chapter order, front matter first, source order within a chapter', () => {
    const rows = [
      row(0, { section: ['sec:tanya/likkutei_amarim:10'] }),
      row(1, { section: ['sec:tanya/likkutei_amarim:6'] }),
      row(2, { section: [] }),
      row(3, { section: ['sec:tanya/likkutei_amarim:6'] }),
      row(4, { section: ['sec:tanya/likkutei_amarim:hakdama'] }),
    ];
    const subj = (sid: string) => ({ sid, ord: sid.endsWith('hakdama') ? 1 : 50 });
    const ctx = { model: { rows }, subject: subj } as unknown as SiteCtx;
    const s = { id: 'x', work: 'work:tanya/likkutei_amarim', r: [0, 1, 2, 3, 4] } as unknown as Series;
    // 2 has no section and keeps the rank of the row before it (6).
    expect(sectionOrder(ctx, s)).toEqual([4, 1, 2, 3, 0]);
    const loose = { ...s, r: [2, 4] } as Series;
    expect(sectionOrder(ctx, loose)).toEqual([2, 4]); // under half numbered: unchanged
  });
});

describe('events (the farbrengen rule)', () => {
  const ev = (rows: RecordingDetail[]) => deriveEvents(rows, model);
  it('keeps month-only and dateless rows', () => {
    const e = ev([
      row(1, { speaker_id: 5, cal: ['cal:03'], cal_role: { 'cal:03': 'occasion' }, year: ['year:5750'] }),
      row(2, { speaker_id: 5, year: ['year:5750'] }),
    ]);
    expect(e).toHaveLength(2);
    expect(e.find((x) => x.month === '03')?.key).toBe('5750-03-5');
    expect(e.find((x) => x.cal === '')?.key).toBe('5750-x-5');
  });
  it('groups a speaker-less evening by its set of HM leaves and its whole date set; numbers clashes', () => {
    const d = { cal: ['cal:03-19'], cal_role: { 'cal:03-19': 'occasion' as const }, year: ['year:5740'] };
    const e = ev([
      row(1, { ...d, hm_paths: [[1, 10], [2, 20]] }),
      row(2, { ...d, hm_paths: [[2, 20], [1, 10]] }),
      row(3, { ...d, speaker_id: 9 }),
      row(4, { ...d, cal: ['cal:03-19', 'cal:03-20'], speaker_id: 9 }),
    ]);
    expect(e.map((x) => [x.key, x.rows.length])).toEqual([['5740-03-19-9', 1], ['5740-03-19-9-2', 1], ['5740-03-19-c10', 2]]);
  });
  it('reads event.key first: keyed rows join their event whatever their dates; parts by part_no, then series_pos', () => {
    const d = { cal: ['cal:03-19'], cal_role: { 'cal:03-19': 'occasion' as const }, year: ['year:5776'] };
    const k = (key: string, method: 'occasion_year' | 'occasion_upload_day' = 'occasion_year') => ({ event: { key, method } });
    const e = ev([
      row(1, { ...d, speaker_id: 47, part_no: 2, ...k('47:cal:03-19:5776') }),
      row(2, { ...d, cal: [], speaker_id: 47, part_no: 1, ...k('47:cal:03-19:5776') }),
      // Two speaker-less evenings with keys of their own stay apart (the old rule would merge them).
      row(3, { ...d, series_pos: 2, ...k('0:cal:03-19:5776:2015-12-01', 'occasion_upload_day') }),
      row(4, { ...d, series_pos: 1, ...k('0:cal:03-19:5776:2015-12-09', 'occasion_upload_day') }),
      // Unkeyed HM parts of one speaker, date and year keep the HM rule: one evening.
      row(5, { ...d, speaker_id: 41, part_no: 1, hm_paths: [[1, 10]] }),
      row(6, { ...d, speaker_id: 41, part_no: 2, hm_paths: [[1, 10]] }),
    ]);
    const by = (id: string) => e.find((x) => x.rows.some((r) => r.id === id));
    expect(by('t1')?.rows.map((r) => r.id)).toEqual(['t2', 't1']);
    expect(by('t1')?.days).toEqual(['cal:03-19']);
    expect(by('t3')).not.toBe(by('t4'));
    expect(by('t5')?.rows.map((r) => r.id)).toEqual(['t5', 't6']);
    expect(e).toHaveLength(4);
  });
  it('2026-12-26: rows with no key, no date and no year join only the rows of their series; a row in no series stands alone', () => {
    const e = ev([
      row(1, { speaker_id: 7, series_id: 'd-a', part_no: 1 }),
      row(2, { speaker_id: 7, series_id: 'd-a', part_no: 2 }),
      row(3, { speaker_id: 7 }),
      row(4, { speaker_id: 7 }),
      // a year is enough for the old rule
      row(5, { speaker_id: 7, year: ['year:5780'] }),
      row(6, { speaker_id: 7, year: ['year:5780'] }),
    ]);
    const by = (id: string) => e.find((x) => x.rows.some((r) => r.id === id));
    expect(by('t1')?.rows.map((r) => r.id)).toEqual(['t1', 't2']);
    expect(by('t3')).not.toBe(by('t4'));
    expect(by('t5')?.rows.map((r) => r.id)).toEqual(['t5', 't6']);
    expect(e).toHaveLength(4);
  });
});

describe('today: occasion_min and multi-day yom tov', () => {
  const days = model.luach.days.filter((d) => d.d >= '2026-12-01' && d.d <= '2026-12-25') as LuachDay[];
  const fake = (min: Record<string, number>): Model => ({ ...model, luach: { ...model.luach, days }, counts: { ...model.counts, cal: Object.fromEntries(Object.entries(min).map(([k, v]) => [k, { occasion: v, delivered: 0, both: 0 }])) } });
  it('a day inside Chanukah goes to Chanukah, not the next fast', () => {
    const m = fake({ 'cal:03-25': 30, 'cal:04-10': 30 });
    const at = (d: string) => deriveDays(m, 5).find((x) => x.d === d)?.next_occ?.sid;
    expect(at('2026-12-10')).toBe('cal:03-25'); // 30 Kislev
    expect(at('2026-12-12')).toBe('cal:03-25'); // 2 Teves, last day
    expect(at('2026-12-13')).toBe('cal:04-10'); // after Chanukah
    expect(deriveDays(m, 5, { holidays: false }).find((x) => x.d === '2026-12-10')?.next_occ?.sid).toBe('cal:04-10');
  });
  it('uses the site threshold', () => {
    const m = fake({ 'cal:03-25': 10, 'cal:04-10': 30 });
    expect(deriveDays(m, 5).find((x) => x.d === '2026-12-20')?.next_occ?.sid).toBe('cal:04-10');
    expect(deriveDays(m, 20).find((x) => x.d === '2026-12-10')?.next_occ?.sid).toBe('cal:04-10');
  });
});

describe('worker: p_il', () => {
  const t = { from: '2026-12-01', to: '2026-12-02', p: ['/parsha/a/', '/parsha/b/'], p_il: ['/parsha/a/', '/parsha/c/'] };
  it('picks Israel by country or zone, with an override', async () => {
    expect(inIsrael('IL', 'UTC')).toBe(true);
    expect(inIsrael('US', 'Asia/Jerusalem')).toBe(true);
    expect(inIsrael('US', 'America/New_York')).toBe(false);
    expect(targetFor(t, '2026-12-02', true)).toBe('/parsha/c/');
    expect(targetFor({ ...t, p_il: undefined } as never, '2026-12-02', true)).toBe('/parsha/b/');
    const assets = { fetch: async (r: Request | string) => new URL(typeof r === 'string' ? r : r.url).pathname === '/parsha/_/data/today.json' ? new Response(JSON.stringify(t)) : new Response('', { status: 404 }) };
    const go = async (q: string, cf?: object) => {
      const req = new Request(`https://x.test/parsha/today?date=2026-12-02&hour=9${q}`);
      if (cf) Object.defineProperty(req, 'cf', { value: cf });
      return (await worker.fetch(req, { ASSETS: assets })).headers.get('location');
    };
    expect(await go('')).toBe('https://x.test/parsha/b/');
    expect(await go('', { country: 'IL' })).toBe('https://x.test/parsha/c/');
    expect(await go('&tz=Asia/Jerusalem')).toBe('https://x.test/parsha/c/');
    expect(await go('&il=0', { country: 'IL' })).toBe('https://x.test/parsha/b/');
  });
});

describe('ctx.file and ctx.alternate', () => {
  it('accepts site-relative non-HTML files once and registers head links', () => {
    const ctx = new SiteCtx({ slug: 'g' } as never, model, [], env, [], [], { contentDir: '.' });
    expect(ctx.file('/feed.xml', '<rss/>')).toBe('/g/feed.xml');
    expect(ctx.file('/s/x/feed.xml', '<rss/>')).toBe('/g/s/x/feed.xml');
    expect(() => ctx.file('/feed.xml', 'again')).toThrow();
    for (const bad of ['feed.xml', '/a/../b.xml', '/x.html', '/_/data/x.json', '/noext', '/A.xml']) expect(() => ctx.file(bad, '')).toThrow();
    ctx.alternate('/feed.xml', 'application/rss+xml', { en: 'Feed', he: 'פיד' });
    ctx.alternate('/feed.xml', 'application/rss+xml', { en: 'Feed', he: 'פיד' });
    expect(ctx.alternates).toEqual([{ href: '/g/feed.xml', type: 'application/rss+xml', title: { en: 'Feed', he: 'פיד' } }]);
  });
});

describe('pre-paint local date', () => {
  afterAll(() => vi.useRealTimers());
  const run = (iso: string) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(iso));
    const attrs: Record<string, string> = {};
    new Function('document', DATE_SCRIPT)({ documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } });
    return attrs;
  };
  it('sets the Hebrew month in the data numbering, rolling over at 18:00', () => {
    expect(run('2026-12-10T12:00:00')).toEqual({ 'data-month': '03', 'data-cal': '03-30' });
    expect(run('2026-12-10T19:00:00')).toEqual({ 'data-month': '04', 'data-cal': '04-01' });
    expect(run('2027-02-10T12:00:00')['data-month']).toBe('13'); // Adar I
    expect(run('2027-03-23T12:00:00')).toEqual({ 'data-month': '06', 'data-cal': '06-14' }); // Purim, Adar II
    expect(run('2027-08-12T12:00:00')['data-month']).toBe('11'); // Av
  });
});

describe('client hooks', () => {
  let h: typeof import('../../framework/client/hooks');
  let w: Window;
  beforeAll(async () => {
    w = new Window({ url: 'https://x.test/s/' });
    w.document.documentElement.setAttribute('data-site', 's');
    Object.assign(globalThis, { document: w.document, localStorage: w.localStorage, HTMLElement: w.HTMLElement, customElements: w.customElements, sessionStorage: w.sessionStorage });
    h = await import('../../framework/client/hooks');
  });
  afterAll(() => w.close());

  it('duration ranges', () => {
    expect(h.inRange('600', '')).toBe(true);
    expect(h.inRange('600', '-1200')).toBe(true);
    expect(h.inRange('1200', '-1200')).toBe(false);
    expect(h.inRange('3000', '2400-5400')).toBe(true);
    expect(h.inRange('6000', '5400-')).toBe(true);
    expect(h.inRange('', '5400-')).toBe(false);
  });
  it('shuffle keeps a run together in page order', () => {
    const mk = (id: string, run?: string) => {
      const li = w.document.createElement('li');
      li.setAttribute('data-id', id);
      if (run) li.setAttribute('data-ms-run', run);
      return li as unknown as Element;
    };
    const rows = [mk('a', 's1'), mk('b'), mk('c', 's1'), mk('d', 's1'), mk('e')];
    for (let k = 0; k < 20; k++) {
      let x = k * 0.137;
      const ids = h.shuffleRuns(rows, () => (x = (x + 0.618) % 1)).map((r) => r.getAttribute('data-id')).join('');
      expect(ids).toMatch(/acd/);
      expect(ids.length).toBe(5);
    }
  });
  it('countdowns', () => {
    expect(h.countdown('2026-12-10', '2026-12-10')).toEqual({ k: 'cdToday', n: 0 });
    expect(h.countdown('2026-12-10', '2026-12-11')).toEqual({ k: 'cdTomorrow', n: 1 });
    expect(h.countdown('2026-12-10', '2026-12-22')).toEqual({ k: 'cdIn', n: 12 });
    expect(h.countdown('2026-12-10', '2026-12-07')).toEqual({ k: 'cdAgo', n: 3 });
    expect(h.countdown('2026-12-10', 'soon')).toBeNull();
    const t = w.document.createElement('time');
    t.setAttribute('data-ms-countdown', '');
    t.setAttribute('datetime', '2026-12-22');
    t.textContent = '22 Dec';
    w.document.body.append(t);
    h.initCountdowns(w.document as unknown as Document, '2026-12-10');
    expect(t.querySelector('.ui-en')?.textContent).toBe('in 12 days');
    expect(t.title).toBe('22 Dec');
  });
  it('random pick plays an item with rows, else follows its link', () => {
    const box = w.document.createElement('div');
    box.innerHTML = '<ul><li><a href="/s/a/">a</a></li><li hidden><a href="/s/b/">b</a></li></ul><button data-ms-random-go>go</button>';
    let clicked = '';
    box.querySelector('a')?.addEventListener('click', (e) => { e.preventDefault(); clicked = 'a'; });
    const it = h.pickRandom(box as unknown as Element, () => { throw new Error('no rows'); }, () => 0.99);
    expect(it?.textContent).toBe('a');
    expect(clicked).toBe('a');
    const q = w.document.createElement('div');
    q.innerHTML = '<div data-ms-random-item><ul><li class="ms-row" data-id="1"></li><li class="ms-row" data-id="2"></li></ul></div>';
    let played: string[] = [];
    h.pickRandom(q as unknown as Element, (rows) => (played = rows.map((r) => r.getAttribute('data-id') ?? '')));
    expect(played).toEqual(['1', '2']);
  });
  it('progress: shards, hours, id groups, next up', () => {
    const done = new Set(['a', 'c']);
    const is = (id: string) => done.has(id);
    expect(h.readIds(['a', 'b'])).toEqual({ ids: ['a', 'b'], d: null });
    expect(h.readIds({ ids: ['a', 'b'], d: [60, 120] })).toEqual({ ids: ['a', 'b'], d: [60, 120] });
    expect(h.readIds({ p: [['a'], ['b']], d: [1, 2] }).ids).toEqual(['a', 'b']);
    expect(h.heardOf(['a', 'b', 'c'], [3600, 7200, 1800], is)).toEqual({ have: 5400, total: 12600 });
    expect(h.heardOf(['a', 'b', 'c'], null, is)).toEqual({ have: 2, total: 3 });
    expect(h.groupsHeard([['a', 'x'], ['b'], ['c']], is)).toBe(2);
    expect(h.nextUp([['a', 'c'], ['b', 'd']], is)).toEqual({ id: 'b', page: 2, at: 3 });
    expect(h.nextUp([['a', 'c']], is)).toBeNull();
    expect(h.pageUrl('/s/c/1/', 1)).toBe('/s/c/1/');
    expect(h.pageUrl('/s/c/1/', 3)).toBe('/s/c/1/page/3/');
  });
  it('progress file: the series format, merge without unmarking, same store keys', () => {
    localStorage.setItem('tlt:ms:s:done:x1', '1');
    localStorage.setItem('tlt:ms:s:pos:x2', '90');
    const f = h.exportProgress(new Date('2026-12-10T00:00:00Z'));
    expect(f).toMatchObject({ format: 'tlt-minisite-progress', version: 1, site: 's', done: ['x1'], pos: { x2: 90 } });
    const added = h.importProgress({ format: 'tlt-minisite-progress', version: 1, done: ['x1', 'x3', '../bad'], pos: { x2: 10, x4: 30 } });
    expect(added).toBe(1);
    expect(localStorage.getItem('tlt:ms:s:done:x3')).toBe('1');
    expect(localStorage.getItem('tlt:ms:s:done:x1')).toBe('1');
    expect(localStorage.getItem('tlt:ms:s:pos:x2')).toBe('90'); // kept
    expect(localStorage.getItem('tlt:ms:s:pos:x4')).toBe('30');
    expect(() => h.importProgress({ format: 'other', done: [] })).toThrow();
  });
});
