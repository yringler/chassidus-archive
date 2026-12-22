/**
 * By the year he taught (`class_date.taught_year`: a year a source states; never the upload ceiling).
 * `/years/`: the years as a grid (each with its count, linking to its page), and how many rows are
 * undated. `/years/:year/`: that year's recordings in the site's four shelves (lib.shelfOf):
 * farbrengens, sefarim, the year's days, subjects.
 * params: intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { hebYear, sections, sortInClass, yearGrid, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byTaught, calRank, calsOf, params, shelfOf, t2, type Row, type Shelf } from './lib';

const SHELVES: [Shelf, Bilingual][] = [
  ['farb', { en: 'Farbrengens', he: 'התוועדויות' }],
  ['sefer', { en: 'Sefarim', he: 'ספרים' }],
  ['year', { en: 'For the day', he: 'לזמן' }],
  ['subject', { en: 'Subjects', he: 'נושאים' }],
];

const years: ModuleDef = {
  name: 'site:years',
  pages(route, ctx) {
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'לפי שנה', en: 'By year' } }];
    return [...byTaught(ctx).keys()].map((y): PageSpec => ({
      path: route.path.replace(':year', String(y)), vars: { year: String(y) }, title: { en: String(y), he: hebYear(y) }, data: y,
    }));
  },
  render(page, route, ctx) {
    const p = params(route);
    const by = byTaught(ctx);
    const yearHref = (y: number) => `${ctx.base}${route.path.replace(':year/', '')}${y}/`;
    if (typeof page.data !== 'number') {
      const dated = [...by.values()].flat();
      const cells = new Map([...by].map(([y, rs]) => [y, { n: rs.length, href: yearHref(y) }]));
      const undated = ctx.rows.length - dated.length;
      const intro = p['intro'] ? `<p class="rn-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
      const note = `<p class="rn-intro">${t2(
        `${num(dated.length)} of the ${num(ctx.rows.length)} recordings state the year they were given; the other ${num(undated)} are on the farbrengen, sefer, year and subject pages only.`,
        `${num(dated.length)} מתוך ${num(ctx.rows.length)} ההקלטות מציינות את שנתן; ${num(undated)} האחרות נמצאות רק בעמודי ההתוועדויות, הספרים, השנה והנושאים.`,
      )}</p>`;
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(dated))}${intro}${note}${yearGrid(ctx, cells)}`;
    }
    const y = page.data;
    const rows = by.get(y) ?? [];
    const first = (r: Row) => calsOf(ctx, r)[0];
    const secs: Sec[] = SHELVES.map(([s, label]) => {
      let rs = sortInClass(rows.filter((r) => shelfOf(r) === s));
      if (s === 'farb' || s === 'year') rs = rs.sort((a, b) => (first(a) ? calRank(ctx, first(a) as string) : 1e10) - (first(b) ? calRank(ctx, first(b) as string) : 1e10));
      return { id: `k-${s}`, label: ctx.b(label), count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(rs) };
    }).filter((x) => x.count > 0);
    const ys = [...by.keys()];
    const at = ys.indexOf(y);
    const pn = (v: number | undefined, rel: string) => (v ? `<a class="ms-${rel}" rel="${rel}" href="${esc(yearHref(v))}"><span class="ui-en">${v}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(v)}</span></a>` : '<span aria-hidden="true"></span>');
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${sections(ctx, secs)}<nav class="ms-prevnext">${pn(ys[at - 1], 'prev')}${pn(ys[at + 1], 'next')}</nav>`;
  },
};
export default years;
