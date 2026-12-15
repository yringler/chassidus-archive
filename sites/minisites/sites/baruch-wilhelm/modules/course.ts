/**
 * baruch-wilhelm: one of his series as a course by chapter (Pirkei Avos).
 * params: { works: [sid…] } — his series on these works; chapters are the rows' `section` under the work,
 * in otzer's series order (`Series.r`); classes and parts as on the Tanya pages.
 */
import { pageHead, type ModuleDef } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { chapterLabel, chapters, classList, courseWrap, dt, params, pdfLink, SEP, seriesRows, stats, t2, gridIndex } from './lib';

const course: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const works = (params(route)['works'] as string[] | undefined) ?? [];
    const rows = seriesRows(ctx, works);
    const chs = works.flatMap((w) => chapters(ctx, rows.filter((r) => r.work.includes(w)), w));
    const secs: Sec[] = chs.map((ch, k) => ({
      id: `ch-${k + 1}`,
      label: chapterLabel(ctx, ch.sid),
      count: ch.rows.length,
      body: ch.classes.map((c) => `<div class="bw-class"><p class="bw-class-full">${dt(c.title)}</p>${c.pdf ? `<p class="bw-tools">${pdfLink(c)}</p>` : ''}${classList(ctx, c)}</div>`).join(''),
    }));
    const all = chs.flatMap((c) => c.rows);
    return `${pageHead(ctx, ctx.b(page.title), `${stats(ctx, all)}${SEP}${num(chs.filter((c) => c.sid !== null).length)} ${t2('chapters', 'פרקים')}`)}${courseWrap(ctx, `course-${page.path.replace(/[^a-z0-9]+/g, '-')}`, all, page.path, gridIndex(ctx, secs, 'chapters') + sections(ctx, secs, { index: 'none', closed: secs.length > 3 }))}`;
  },
};
export default course;
