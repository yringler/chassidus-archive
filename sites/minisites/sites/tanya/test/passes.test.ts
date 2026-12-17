/**
 * tanya: a teacher whose rows mostly carry `pass` (R' Chaim Shalom) is grouped by pass year on a chapter page
 * (framework `section` with `params.passes`) and has a part → pass teacher page (`site:passes`). The fixture has
 * no `pass` fields, so the pass rows here are synthetic copies of fixture rows.
 */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel, type Model } from '../../../build/data';
import { FIXTURE_DATA } from '../../../build/paths';
import section from '../../../framework/modules/section/index';
import passes from '../modules/passes';

const base = loadModel(FIXTURE_DATA);
const LA27 = 'sec:tanya/likkutei_amarim:27';
const LA = 'work:tanya/likkutei_amarim';
const proto = base.rows.find((r) => r.section.includes(LA27) && r.speaker_id === 58) as RecordingDetail;

function row(o: number, x: Partial<RecordingDetail>): RecordingDetail {
  return { ...proto, id: `p${o}`, o, play: null, ...x };
}

const n = base.rows.length;
const pass = (year: number, pos: number) => ({ key: `tanya/likkutei_amarim:58:${year}`, year, pos, method: 'section_restart' as const });
const extra = [
  row(n, { pass: pass(5772, 2) }),
  row(n + 1, { pass: pass(5772, 1) }),
  row(n + 2, { pass: pass(5770, 1) }),
  row(n + 4, { pass: pass(5770, 2) }),
  row(n + 3, { class_date: { taught_year: 5775, recorded_date: null, recorded_cal: null, precision: 'hebrew_year', method: 'title_year', ceiling: null, ceiling_method: null } }),
];
const m: Model = { ...base, rows: [...base.rows, ...extra] };
const tanyaRows = m.rows.filter((r) => r.work.some((w) => w.startsWith('work:tanya')) || r.section.some((s) => s.startsWith('sec:tanya/')));
// His fixture rows (no pass) stay a minority, so he counts as a pass teacher.
const secRoute = { path: '/likkutei-amarim/:n/', module: 'section', params: { work: LA, passes: { link: { 58: '/reb-chaim-shalom/sefarim/tanya/likkutei-amarim/:n/' } } } } as unknown as RouteConfig;
const passRoute = { path: '/teachers/58/', module: 'site:passes', params: { speaker: 58, parts: [{ work: LA, slug: 'likkutei-amarim' }], cycle: '/reb-chaim-shalom/tanya/' } } as unknown as RouteConfig;
const ctx = new SiteCtx({ slug: 'tanya' } as never, m, tanyaRows, { cycle: new Map() }, [], [secRoute, passRoute], { contentDir: '.' });

describe('tanya: passes', () => {
  it('a chapter page splits his group by pass year, then stated years, then series', () => {
    const page = section.pages(secRoute, ctx).find((p) => p.path === '/likkutei-amarim/27/')!;
    const html = section.render(page, secRoute, ctx);
    const g = html.slice(html.indexOf('id="t-58"'));
    const at = (s: string) => g.indexOf(s);
    expect(at('5770 · yearly pass')).toBeGreaterThan(0);
    expect(at('5770 · yearly pass')).toBeLessThan(at('5772 · yearly pass'));
    expect(at('5772 · yearly pass')).toBeLessThan(at('5775 · not in a pass'));
    expect(g.indexOf(`id="rp${n + 1}"`)).toBeLessThan(g.indexOf(`id="rp${n}"`)); // pass.pos order
    expect(g).toContain('2 yearly passes, 5770–5772');
    expect(g).toContain('href="/reb-chaim-shalom/sefarim/tanya/likkutei-amarim/27/"');
  });

  it('without params.passes the group keeps its series subgroups', () => {
    const r = { ...secRoute, params: { work: LA } } as unknown as RouteConfig;
    const page = section.pages(r, ctx).find((p) => p.path === '/likkutei-amarim/27/')!;
    expect(section.render(page, r, ctx)).not.toContain('yearly pass');
  });

  it('his teacher page: a year × part grid linking each pass, pass pages in pass order, a no-pass page', () => {
    const pages = passes.pages(passRoute, ctx);
    const paths = pages.map((p) => p.path);
    expect(paths).toEqual(expect.arrayContaining(['/teachers/58/', '/teachers/58/likkutei-amarim/', '/teachers/58/likkutei-amarim/5770/', '/teachers/58/likkutei-amarim/5772/', '/teachers/58/likkutei-amarim/no-pass/']));
    const top = passes.render(pages.find((p) => p.path === '/teachers/58/')!, passRoute, ctx);
    expect(top).toContain('href="/tanya/teachers/58/likkutei-amarim/5772/">2<');
    expect(top).toContain('href="/tanya/teachers/58/likkutei-amarim/5770/">2<');
    expect(top).toContain('href="/reb-chaim-shalom/tanya/"');
    const y = passes.render(pages.find((p) => p.path === '/teachers/58/likkutei-amarim/5772/')!, passRoute, ctx);
    expect(y.indexOf(`id="rp${n + 1}"`)).toBeGreaterThan(0);
    expect(y.indexOf(`id="rp${n + 1}"`)).toBeLessThan(y.indexOf(`id="rp${n}"`));
    const part = passes.render(pages.find((p) => p.path === '/teachers/58/likkutei-amarim/')!, passRoute, ctx);
    expect(part).toContain('href="/tanya/teachers/58/likkutei-amarim/no-pass/"');
  });
});
