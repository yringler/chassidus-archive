/**
 * The courses by sefer: one group per Rebbe and sefer (the rows' `rebbe`, the piece's `owner`),
 * Rebbe order, then the maamar's year. Each course is a contents line (lib.courseCard).
 * params: intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { cardList, courses, params, seferHtml, seferKey, SEP, type Course } from './lib';

export function seferId(c: Course): string {
  return secId('s-', seferKey(c).replace(/[:|]/g, '-'));
}

const rzCourses: ModuleDef = {
  name: 'site:courses',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'קורסים', en: 'Courses' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const cs = courses(ctx);
    const groups = new Map<string, Course[]>();
    for (const c of cs) groups.set(seferKey(c), [...(groups.get(seferKey(c)) ?? []), c]);
    const rows = cs.flatMap((c) => c.rows);
    const intro = p['intro'] ? `<p class="rz-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    // A closed group per Rebbe and sefer, the counts are its classes.
    const body = sections(ctx, [...groups.values()].map((g) => {
      const c0 = g[0] as Course;
      const rs = g.flatMap((c) => c.rows);
      return { id: seferId(c0), label: `${seferHtml(ctx, c0)} <span class="ms-n">${num(g.length)} ${ctx.b({ en: g.length === 1 ? 'course' : 'courses', he: g.length === 1 ? 'קורס' : 'קורסים' })}</span>`, count: rs.length, hours: ctx.stats(rs).h, body: cardList(ctx, g, { sefer: false }) };
    }), { closed: true, index: 'none' });
    const n = `${num(cs.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}${SEP}${ctx.statsHtml(rows)}`;
    return `${pageHead(ctx, ctx.b(page.title), n)}${intro}${body}`;
  },
};
export default rzCourses;
