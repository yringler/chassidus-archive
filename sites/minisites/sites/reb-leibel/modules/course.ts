/**
 * One course of the curriculum: the framework `course` (progress, play all, next up, parts in
 * class order) for an HM class (`by: "unit"`) or a series (`series`), titled by its work and the
 * class's name, with the language and complete badge under the title and, at the end, the next
 * course in the curriculum.
 * path: /courses/:course/   (one page per curriculum item: its `key`, default the unit uid)
 * params: those of `course` (`progress`, `next_up`, `marks`), and none of `by` / `series`: the
 *   curriculum (the `site:courses` route's params) says which.
 */
import type { PageSpec } from '../../../build/context';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import course from '../../../framework/modules/course/index';
import { pageTitle } from '../../../framework/modules/util';
import { courseHref, curriculum, params, type Course } from './lib';

interface CourseData { title: string }

function find(ctx: SiteCtx, key: string): Course | undefined {
  return curriculum(ctx).find((c) => c.key === key);
}

function innerRoute(route: RouteConfig, c: Course): RouteConfig {
  const p = { ...params(route), ...(c.item.coverage ? { coverage: c.item.coverage } : {}) };
  const path = route.path.replace(':course', c.key);
  if (c.item.series) return { ...route, module: 'course', path, params: { ...p, series: c.item.series, complete: c.item.complete ? [c.item.series] : [] } };
  return { ...route, module: 'course', path: route.path.replace(':course', ':unit'), params: { ...p, by: 'unit' } };
}

const rlCourse: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    if (!route.path.includes(':course')) throw new Error('site:course: the path needs :course');
    const out: PageSpec[] = [];
    let unitPages: PageSpec[] | null = null;
    for (const c of curriculum(ctx)) {
      const r = innerRoute(route, c);
      // One pass of the framework over every class (by: "unit"), kept for each class's pages.
      const pages = c.item.unit !== undefined ? (unitPages ??= course.pages(r, ctx)).filter((pg) => pg.vars['unit'] === String(c.item.unit)) : course.pages(r, ctx);
      for (const pg of pages) {
        const d = pg.data as { course?: CourseData; paging?: { page: number } };
        if (d.course) d.course.title = c.html;
        out.push({ ...pg, vars: { course: c.key }, title: pageTitle(c.plain, d.paging?.page ?? 1) });
      }
    }
    return out;
  },
  render(page, route, ctx) {
    const c = find(ctx, page.vars['course'] ?? '');
    if (!c) throw new Error(`site:course: no curriculum item ${page.vars['course']}`);
    const html = course.render(page, innerRoute(route, c), ctx);
    const tags: string[] = [];
    if (c.item.complete) tags.push(`<span class="ms-badge">${ctx.t('completeCycle')}</span>`);
    if (c.lang) tags.push(`<span class="ry-lang">${ctx.t(c.lang)}</span>`);
    tags.push(`<span class="rl-pos">${ctx.b({ en: `Course ${c.n} of ${curriculum(ctx).length}`, he: `קורס ${c.n} מתוך ${curriculum(ctx).length}` })}</span>`);
    const back = ctx.href('site:courses');
    if (back) tags.push(`<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All courses', he: 'כל הקורסים' })}</a>`);
    const note = c.item.note ? `<p class="rl-note">${ctx.b(c.item.note)}</p>` : '';
    const line = `<p class="ry-course-tags">${tags.join(' ')}</p>${note}`;
    const at = html.indexOf('</header>');
    let out = at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
    // Next in the curriculum (and the one before), at the end of the course.
    const list = curriculum(ctx);
    const prev = list[c.n - 2];
    const next = list[c.n];
    const link = (x: Course, label: { en: string; he: string }, cls: string) => {
      const h = courseHref(ctx, x);
      return h ? `<a class="${cls}" href="${esc(h)}"><span class="rl-next-k">${ctx.b(label)}</span> <span class="rl-next-t">${x.html}</span></a>` : '';
    };
    const nav = [prev ? link(prev, { en: '← Before this', he: 'לפני זה →' }, 'rl-prev') : '', next ? link(next, { en: 'Next in the curriculum →', he: 'הבא בסדר הלימוד ←' }, 'rl-next') : ''].filter(Boolean).join('');
    if (nav) out += `<nav class="rl-nextnav" aria-label="${esc(ctx.site.name.en)}">${nav}</nav>`;
    return out;
  },
};
export default rlCourse;
