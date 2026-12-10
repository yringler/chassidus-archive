/**
 * reb-yoel's course pages: the framework `course` with `by: "series"`, kept to the long series
 * (the same list as the courses board), with cleaned series titles and the "Complete cycle"
 * badge under the title (the framework puts it only on multi-part headings).
 * params: those of `course` (`by` must be "series"; `complete` is the shared param), and
 *   min_hours?: 10   series with fewer hours of canonical rows get no page (complete ones always do)
 *   reorder?: "section"   play a series in the order of its work's chapters. HM series are ordered by
 *                    part_no then upload id, and part_no is the part within a chapter (every row of
 *                    a chapter-by-chapter series has part 1), so chapter 10 can come before 6. With
 *                    this, a series whose rows mostly carry a numbered section is sorted by section
 *                    (front matter first), keeping the source order within a section.
 */
import type { RecordingDetail, Series } from '@tlt/data/types';
import type { PageSpec } from '../../../build/context';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { Model } from '../../../build/data';
import course from '../../../framework/modules/course/index';
import { numericTail, pageTitle } from '../../../framework/modules/util';
import { longCourses, params, seriesLabel, strList } from './lib';

/** A series' members in chapter order (see `reorder`), or the series unchanged. */
function bySection(ctx: SiteCtx, s: Series): Series {
  const rows = s.r.map((o) => ctx.model.rows[o]).filter((r): r is RecordingDetail => r !== undefined);
  const rank = (r: RecordingDetail): number | null => {
    let best: number | null = null;
    for (const sid of r.section) {
      const sub = ctx.subject(sid);
      if (!sub || (s.work && !sid.startsWith(`sec:${s.work.slice(5)}:`))) continue;
      const n = numericTail(sid);
      const k = n !== null ? 100000 + n : sub.ord; // front matter (named sections) first
      if (best === null || k < best) best = k;
    }
    return best;
  };
  const ranks = rows.map(rank);
  const numbered = rows.filter((r) => r.section.some((x) => numericTail(x) !== null)).length;
  if (numbered < rows.length / 2) return s;
  // Rows with no section keep the rank of the row before them (they stay where they were).
  let last = -1;
  const keyed = rows.map((r, i) => {
    const k = ranks[i] ?? last;
    last = k;
    return { r, k, i };
  });
  keyed.sort((a, b) => a.k - b.k || a.i - b.i);
  return { ...s, r: keyed.map((x) => x.r.o) };
}

/** A view of the site context whose series have `reorder` applied (the shared model is not touched). */
function reordered(ctx: SiteCtx, ids: string[]): SiteCtx {
  return ctx.cache(`ry:reordered:${ids.join(',')}`, () => {
    const series = new Map(ctx.model.series);
    for (const id of ids) {
      const s = series.get(id);
      if (s) series.set(id, bySection(ctx, s));
    }
    const c = Object.create(ctx) as SiteCtx;
    Object.defineProperty(c, 'model', { value: { ...ctx.model, series } satisfies Model });
    return c;
  });
}

interface CourseData { title: string; parts: { title: string | null }[] }

const ryCourse: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = params(route);
    if (p['by'] !== 'series') throw new Error('site:course: params.by must be "series"');
    const keep = new Map(longCourses(ctx, typeof p['min_hours'] === 'number' ? p['min_hours'] : 10, strList(p, 'complete'), p['where']).map((c) => [c.id, c]));
    const out: PageSpec[] = [];
    const c2 = p['reorder'] === 'section' ? reordered(ctx, [...keep.keys()]) : ctx;
    for (const pg of course.pages(route, c2)) {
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
    const back = ctx.href('site:courses');
    if (back) extra.push(`<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All courses', he: 'כל הקורסים' })}</a>`);
    if (!extra.length) return html;
    const at = html.indexOf('</header>');
    const line = `<p class="ry-course-tags">${extra.join(' ')}</p>`;
    return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
  },
};
export default ryCourse;
