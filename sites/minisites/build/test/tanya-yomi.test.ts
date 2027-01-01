/**
 * Tanya Yomi portions (docs/data-layer.md "Tanya Yomi portions"): the day's cycle comes from the
 * luach's portion, never the date's own leap year; the today card lists the day's portion classes
 * and the whole chapter(s) it is part of (tanya's chapter page: sites/tanya/test/section.test.ts).
 * The fixture has no portion and no calendar/tanya-yomi.json, so the days, rows and portions here
 * are synthetic.
 */
import { describe, expect, it } from 'vitest';
import type { LuachDay, LuachTanyaPortion, RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../config';
import { SiteCtx } from '../context';
import { loadModel, type Model } from '../data';
import { deriveDays, isLeapYear } from '../derive';
import { FIXTURE_DATA } from '../paths';
import today from '../../framework/modules/today/index';

const model = loadModel(FIXTURE_DATA);
const LA27 = 'sec:tanya/likkutei_amarim:27';
const LA28 = 'sec:tanya/likkutei_amarim:28';

function day(d: string, hy: number, cal: string, portion?: LuachTanyaPortion): LuachDay {
  const base = model.luach.days[0] as LuachDay;
  const brief = { en: 'Likkutei Amarim 1', he: 'לקוטי אמרים א' };
  return {
    ...base, d, hy, cal, named: [], parsha: [], parsha_il: [],
    learning: { ...base.learning, tanya: { label: brief, sids: portion ? portion.chapters.flatMap((c) => (c.sid ? [c.sid] : [])) : [], brief, ...(portion ? { portion } : {}) } },
  };
}

const portion = (cycle: 'regular' | 'leap', tyid: number, cal: string, r: number[], two = false): LuachTanyaPortion => ({
  cycle, cycle_year: 5787, tyid, cal: [cal],
  chapters: two ? [{ sid: LA27, unit: 'LA 27', part: 'end' }, { sid: LA28, unit: 'LA 28', part: 'start' }] : [{ sid: LA27, unit: 'LA 27', part: 'middle' }],
  r,
});

function row(o: number, x: Partial<RecordingDetail>): RecordingDetail {
  const base = model.rows[0] as RecordingDetail;
  return { ...base, id: `ty${o}`, o, speaker_id: null, cal: [], cal_role: {}, year: [], hm_paths: [], units: [], part_no: null, section: [], duration_s: 600, l: 'yi', play: null, tanya_cycle: null, tanya_portion: null, ...x };
}

describe('deriveDays: tanya_cycle', () => {
  it('takes the cycle from the luach portion, not the date’s own year (cycle runs 19 Kislev – 18 Kislev)', () => {
    const days = [
      day('2026-12-10', 5787, 'cal:03-30', portion('leap', 2012, 'cal:03-30', [])), // 30 Kislev 5787
      day('2027-10-02', 5788, 'cal:01-01', portion('leap', 2290, 'cal:01-01', [])), // 1 Tishrei 5788
      day('2027-10-03', 5788, 'cal:01-02'), // no portion
    ];
    const m: Model = { ...model, luach: { ...model.luach, days } };
    const out = deriveDays(m, 5, { holidays: false });
    expect(isLeapYear(5788)).toBe(false); // the date's own year is regular …
    expect(out.map((x) => x.tanya_cycle)).toEqual(['leap', 'leap', null]); // … but its cycle began in 5787
  });
});

describe('today: learning:tanya-portion', () => {
  const rows = [
    row(0, { cal: ['cal:03-30'], tanya_cycle: { cycle: 'leap' } as never }), // the leap portion's class
    row(1, { cal: ['cal:03-30'], tanya_cycle: { cycle: 'regular' } as never }), // same date, other cycle
    row(2, { cal: ['cal:03-30'], l: 'en', tanya_cycle: { cycle: 'leap' } as never }),
  ];
  const days = [day('2026-12-10', 5787, 'cal:03-30', portion('leap', 2512, 'cal:03-30', [0, 2], true))];
  const m: Model = { ...model, rows, luach: { ...model.luach, days } };
  const env = { cycle: new Map<string, 'regular' | 'leap'>([['ty0', 'leap'], ['ty1', 'regular'], ['ty2', 'leap']]) };
  const card = { key: 'tanya', title: { en: 'Daily Tanya', he: 'תניא יומי' }, match: 'learning:tanya-portion', cycle: 'match', langs: ['yi', 'en'], chapters: { href: { 'work:tanya/likkutei_amarim': '/tanya/likkutei-amarim/:n/' } } };
  const route = { path: '/d/:cal/', module: 'today', params: { cards: [card] } } as unknown as RouteConfig;
  const ctx = new SiteCtx({ slug: 'yomi' } as never, m, rows, env, deriveDays(m, 5, { holidays: false }), [route], { contentDir: '.' });
  const pages = today.pages(route, ctx);
  const page = pages.find((p) => p.path === '/d/03-30/');

  it('lists exactly the day’s portion classes (portion.r), of the right cycle', () => {
    expect(page).toBeDefined();
    const html = today.render(page!, route, ctx);
    expect(html).toContain('id="rty0"');
    expect(html).toContain('id="rty2"');
    expect(html).not.toContain('id="rty1"');
  });

  it('labels the part of each chapter and the cycle, and links each whole chapter with its archive count', () => {
    const html = today.render(page!, route, ctx);
    expect(html).toContain('End of');
    expect(html).toContain('Start of');
    expect(html).toContain('Leap year');
    expect(html).toContain('The whole chapters');
    expect(html).toContain('href="/tanya/likkutei-amarim/27/"');
    expect(html).toContain('href="/tanya/likkutei-amarim/28/"');
    const s = m.bySid.get(LA27)!;
    const n = s.total?.recordings ?? s.canonical;
    expect(html).toContain(`href="https://${m.site.sites.archive.host}${s.path}" data-count="${n}"`);
  });

  it('with `brief`, gives the title and line of each class that has them, with the notice', () => {
    const note = (id: string) => ({ id, rough: false, title: id === 'ty2' ? ['An invented title', 'כותרת בדויה'] : null, line: ['An invented line.', 'שורה בדויה.'] });
    const m2 = { ...m, notes: new Map([['ty0', 3], ['ty2', 4]]), note } as unknown as Model;
    const c2 = new SiteCtx({ slug: 'yomi' } as never, m2, rows, env, deriveDays(m2, 5, { holidays: false }), [route], { contentDir: '.' });
    const render = (brief: boolean): string => {
      const r = { ...route, params: { cards: [{ ...card, brief }] } } as unknown as RouteConfig;
      return today.render(today.pages(r, c2).find((p) => p.path === '/d/03-30/')!, r, c2);
    };
    const html = render(true);
    expect(html.match(/An invented line\./g)).toHaveLength(1); // ty0 has no title, so it is left out
    expect(html).toMatch(/<div class="ms-brief" data-ai-part>.*An invented title.*Written by AI; expect mistakes/);
    expect(html).toMatch(/data-ms-seek="0" data-ms-for="ty2"/);
    expect(render(false)).not.toContain('ms-brief');
  });

  it('falls back to the day’s rows (all cycles when none is known) without a portion', () => {
    const m2: Model = { ...m, luach: { ...m.luach, days: [day('2026-12-10', 5787, 'cal:03-30')] } };
    const c2 = new SiteCtx({ slug: 'yomi' } as never, m2, rows, env, deriveDays(m2, 5, { holidays: false }), [route], { contentDir: '.' });
    const p2 = today.pages(route, c2).find((p) => p.path === '/d/03-30/')!;
    const html = today.render(p2, route, c2);
    for (const id of ['rty0', 'rty1', 'rty2']) expect(html).toContain(`id="${id}"`);
    expect(html).not.toContain('ms-card-portion');
  });
});
