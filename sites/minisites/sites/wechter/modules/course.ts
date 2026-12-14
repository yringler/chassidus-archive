/**
 * The teacher's course pages (copied from reb-yoel): the framework `course` with `by: "series"`, kept to the long series
 * (the same list as the courses board), with cleaned series titles and the "Complete cycle"
 * badge under the title (the framework puts it only on multi-part headings), and the years it was
 * taught (`class_date.taught_year`, lib.ts `taughtHtml`).
 * params: those of `course` (`by` must be "series"; `complete` and `order` are the shared params;
 *   `order: "section"` is no longer needed, the data orders HM and otzer series by section), and
 *   min_hours?: 10   series with fewer hours of canonical rows get no page (complete ones always do)
 */
import type { PageSpec } from '../../../build/context';
import { esc, type ModuleDef } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { pageTitle } from '../../../framework/modules/util';
import { longCourses, params, seriesLabel, strList, taughtHtml } from './lib';

interface CourseData { title: string; parts: { title: string | null }[] }

const ryCourse: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = params(route);
    if (p['by'] !== 'series') throw new Error('site:course: params.by must be "series"');
    const keep = new Map(longCourses(ctx, typeof p['min_hours'] === 'number' ? p['min_hours'] : 10, strList(p, 'complete'), p['where']).map((c) => [c.id, c]));
    const out: PageSpec[] = [];
    for (const pg of course.pages(route, ctx)) {
      const id = pg.vars['series'];
      const c = id ? keep.get(id) : undefined;
      if (!c) continue;
      const lab = seriesLabel(ctx, c.series);
      const d = (pg.data as { course: CourseData; paging: { page: number } });
      d.course.title = lab.html;
      out.push({ ...pg, title: pageTitle(lab.plain, d.paging.page) });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const html = course.render(page, route, ctx);
    const id = page.vars['series'] ?? '';
    const s = ctx.model.series.get(id);
    const extra: string[] = [];
    if (strList(p, 'complete').includes(id)) extra.push(`<span class="ms-badge">${ctx.t('completeCycle')}</span>`);
    const lab = s ? seriesLabel(ctx, s) : null;
    if (lab?.lang) extra.push(`<span class="ry-lang">${ctx.t(lab.lang)}</span>`);
    const c = longCourses(ctx, typeof p['min_hours'] === 'number' ? p['min_hours'] : 10, strList(p, 'complete'), p['where']).find((x) => x.id === id);
    const taught = c ? taughtHtml(ctx, c.rows) : '';
    if (taught) extra.push(taught);
    const back = ctx.href('site:courses');
    if (back) extra.push(`<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All courses', he: 'כל הקורסים' })}</a>`);
    if (!extra.length) return html;
    const at = html.indexOf('</header>');
    const line = `<p class="ry-course-tags">${extra.join(' ')}</p>`;
    return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
  },
};
export default ryCourse;
