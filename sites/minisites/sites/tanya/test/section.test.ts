/**
 * tanya `site:section`: a chapter page lists the daily Tanya Yomi portions inside the chapter,
 * by cycle, each labelled with the part of the chapter it is. The fixture has no
 * calendar/tanya-yomi.json, so the portions and daily rows here are synthetic.
 */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail, TanyaYomi } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel, type Model } from '../../../build/data';
import { deriveDays } from '../../../build/derive';
import { FIXTURE_DATA } from '../../../build/paths';
import tanyaSection from '../modules/section';

const model = loadModel(FIXTURE_DATA);
const LA27 = 'sec:tanya/likkutei_amarim:27';
const LA28 = 'sec:tanya/likkutei_amarim:28';

function row(o: number, x: Partial<RecordingDetail>): RecordingDetail {
  const base = model.rows[0] as RecordingDetail;
  return { ...base, id: `ty${o}`, o, speaker_id: null, cal: [], cal_role: {}, year: [], hm_paths: [], units: [], part_no: null, section: [], duration_s: 600, l: 'yi', play: null, tanya_cycle: null, tanya_portion: null, ...x };
}

describe('tanya site:section: daily portions in a chapter', () => {
  const mine = model.rows.filter((r) => r.section.includes(LA27));
  const daily = [row(model.rows.length, { cal: ['cal:03-24'] }), row(model.rows.length + 1, { cal: ['cal:03-24'], l: 'en' }), row(model.rows.length + 2, { cal: ['cal:03-25'] })];
  const ty: TanyaYomi = {
    portions: [
      { tyid: 2006, cycle: 'leap', ord: 6, cal: ['cal:03-24'], from: 'LA 1:1', until: 'LA 1:5', chapters: [{ sid: LA27, unit: 'LA 27', part: 'start' }], r: [daily[0]!.o, daily[1]!.o] },
      { tyid: 1005, cycle: 'regular', ord: 5, cal: ['cal:03-23'], from: 'LA 1:5', until: 'LA 2:1', chapters: [{ sid: LA27, unit: 'LA 27', part: 'end' }], r: [] },
      { tyid: 1006, cycle: 'regular', ord: 6, cal: ['cal:03-25'], from: 'LA 1:9', until: 'LA 2:2', chapters: [{ sid: LA27, unit: 'LA 27', part: 'end' }, { sid: LA28, unit: 'LA 28', part: 'start' }], r: [daily[2]!.o] },
    ],
    by_sid: { [LA27]: [1005, 1006, 2006] },
  };
  const m: Model = { ...model, rows: [...model.rows, ...daily], tanyaYomi: ty, portionByTyid: new Map(ty.portions.map((p) => [p.tyid, p])) };
  const route = { path: '/likkutei-amarim/:n/', module: 'site:section', params: { work: 'work:tanya/likkutei_amarim', portions: { day: '/yomi/d/:cal/' } } } as unknown as RouteConfig;
  const ctx = new SiteCtx({ slug: 'tanya' } as never, m, mine, { cycle: new Map() }, deriveDays(m, 5, { holidays: false }), [route], { contentDir: '.' });

  it('groups the portions by cycle (regular first, by ord), each with its anchor, part, day link and rows', () => {
    expect(mine.length).toBeGreaterThan(0); // the fixture has rows on this chapter
    const page = tanyaSection.pages(route, ctx).find((p) => p.path === '/likkutei-amarim/27/')!;
    const html = tanyaSection.render(page, route, ctx);
    const block = html.slice(html.indexOf('<section class="ms-portions"'));
    expect(block).toContain('Daily Tanya portions in this chapter');
    expect(block.indexOf('id="ty-regular"')).toBeLessThan(block.indexOf('id="ty-leap"'));
    expect(block.indexOf('id="ty-1005"')).toBeLessThan(block.indexOf('id="ty-1006"'));
    expect(block).toContain('href="/yomi/d/03-24/"');
    expect(block).toContain('Start of');
    expect(block).toContain('href="/tanya/likkutei-amarim/28/"'); // the other chapter 1006 spans
    expect(block).toContain(`id="rty${daily[0]!.o}"`);
    expect(block).toMatch(/id="ty-leap"><summary>.*?data-n="2"/s); // the leap group counts its rows
    expect(html).toContain('href="#tanya-yomi"');
  });

  it('shows no block without tanya-yomi.json', () => {
    const m2: Model = { ...model, tanyaYomi: null, portionByTyid: new Map() };
    const c2 = new SiteCtx({ slug: 'tanya' } as never, m2, mine, { cycle: new Map() }, [], [route], { contentDir: '.' });
    const page = tanyaSection.pages(route, c2).find((p) => p.path === '/likkutei-amarim/27/')!;
    expect(tanyaSection.render(page, route, c2)).not.toContain('ms-portions');
  });
});
