/**
 * One short list of the selection's rows (`where`), each labelled with the year it was given
 * (`class_date.taught_year`), farbrengens and classes in class order. For a page under 40 rows (the
 * English recordings); a longer scope fails the build, since it would need groups.
 * params: where: expr; intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { sortInClass } from '../../../framework/modules/util';
import { params, taught, yearX } from './lib';

const list: ModuleDef = {
  name: 'site:list',
  pages(route, ctx) {
    const rows = ctx.filter(ctx.rows, params(route)['where']);
    if (rows.length > 40) throw new Error(`reb-noson ${route.path}: ${rows.length} rows; site:list is for short lists`);
    return rows.length ? [{ path: route.path, vars: {}, title: route.title ?? { he: '', en: '' } }] : [];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = sortInClass(ctx.filter(ctx.rows, p['where'])).sort((a, b) => (taught(a) ?? 1e5) - (taught(b) ?? 1e5));
    const intro = p['intro'] ? `<p class="rn-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}${ctx.list(rows, { x: yearX })}`;
  },
};
export default list;
