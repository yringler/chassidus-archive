/**
 * The courses board: the teacher's long series as courses, complete cycles first, then the
 * rest in a closed group per sefer (`Series.work`); each course with a big hours figure, "N classes · N hours", its language and local progress.
 * params:
 *   min_hours?: 10      series with fewer hours are left off (listed complete ones stay)
 *   complete?: [id…]    complete cycles, shown first in this order (same param as `course`)
 *   where?: expr
 *   intro?: {he,en}     a line under the title
 */
import type { Bilingual } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { sections, type Sec } from '../../../framework/modules/util';
import { courseBoard, longCourses, params, strList, type LongCourse } from './lib';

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
    // Complete cycles first, open; the rest by sefer (the series' `work`), one closed group each,
    // the sefer with the most hours first: 40 cards in one list ran past 2,100 px.
    const first = list.filter((c) => c.complete);
    const byWork = new Map<string, LongCourse[]>();
    for (const c of list) if (!c.complete) byWork.set(c.series.work ?? '', [...(byWork.get(c.series.work ?? '') ?? []), c]);
    const secOf = (k: string, cs: LongCourse[]): Sec => {
      const rs = cs.flatMap((c) => c.rows);
      const label = `${k ? ctx.subjectHtml(k) : ctx.b({ en: 'Other courses', he: 'קורסים נוספים' })} <span class="ms-n">${num(cs.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}</span>`;
      return { id: `w-${k ? (ctx.subject(k)?.i ?? k.replace(/\W+/g, '_')) : 'other'}`, label, count: rs.length, hours: ctx.stats(rs).h, body: courseBoard(ctx, cs) };
    };
    const secs = [...byWork].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].reduce((x, c) => x + c.seconds, 0) - a[1].reduce((x, c) => x + c.seconds, 0)).map(([k, cs]) => secOf(k, cs));
    const board = list.length > first.length + 3 ? `${courseBoard(ctx, first)}${sections(ctx, secs, { closed: true })}` : courseBoard(ctx, list);
    return `${pageHead(ctx, ctx.b(page.title), `${n} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}`)}${intro}${board}`;
  },
};
export default ryCourses;
