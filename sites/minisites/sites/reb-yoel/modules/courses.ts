/**
 * The courses board: the teacher's long series as courses, complete cycles first, each with
 * a big hours figure, "N classes · N hours", its language and local progress.
 * params:
 *   min_hours?: 10      series with fewer hours are left off (listed complete ones stay)
 *   complete?: [id…]    complete cycles, shown first in this order (same param as `course`)
 *   where?: expr
 *   intro?: {he,en}     a line under the title
 */
import type { Bilingual } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { courseBoard, longCourses, params, strList } from './lib';

const ryCourses: ModuleDef = {
  name: 'site:courses',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'קורסים', en: 'Courses' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const minH = typeof p['min_hours'] === 'number' ? p['min_hours'] : 10;
    const list = longCourses(ctx, minH, strList(p, 'complete'), p['where']);
    const rows = list.flatMap((c) => c.rows);
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const n = `${num(list.length)} ${ctx.b({ en: `courses of ${minH} hours or more`, he: `קורסים של ${minH} שעות ומעלה` })}`;
    return `${pageHead(ctx, ctx.b(page.title), `${n} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}`)}${intro}${courseBoard(ctx, list)}`;
  },
};
export default ryCourses;
