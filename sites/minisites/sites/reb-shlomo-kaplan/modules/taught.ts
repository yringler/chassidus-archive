/**
 * `/taught/`: his courses by the Hebrew year he taught them (`class_date.taught_year`, a year a
 * source states: the HM audio file name, a chasidut.net title or description; `class_date.method`). One closed
 * section per year, each course once with that year's sessions, linking the course page. Sessions
 * with no stated year are counted at the top and left out; the page never guesses a year.
 */
import { pageHead, type ModuleDef } from '../../../build/context';
import { hebYear, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseItem, courseOf, hours, sessionList, t2, type Course, type Row } from './lib';

const taught: ModuleDef = {
  name: 'site:taught',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'לפי שנת הלימוד', en: 'By the year taught' } }];
  },
  render(page, _route, ctx) {
    const co = courseOf(ctx);
    const dated = ctx.rows.filter((r) => typeof r.class_date?.taught_year === 'number');
    const byYear = new Map<number, Row[]>();
    for (const r of dated) {
      const y = r.class_date?.taught_year as number;
      byYear.set(y, [...(byYear.get(y) ?? []), r]);
    }
    const secs: Sec[] = [...byYear.entries()].sort((a, b) => b[0] - a[0]).map(([y, rs]) => {
      const cs: Course[] = [];
      for (const r of rs) {
        const c = co.get(r.id);
        if (c && !cs.includes(c)) cs.push(c);
      }
      const loose = rs.filter((r) => !co.get(r.id));
      const items = cs.map((c) => courseItem(ctx, c, { rows: rs.filter((r) => co.get(r.id) === c) })).join('');
      return {
        id: `y-${y}`,
        label: `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`,
        count: rs.length,
        hours: hours(rs),
        body: `${items ? `<ol class="kp-courses">${items}</ol>` : ''}${sessionList(ctx, loose, { toolbar: false })}`,
      };
    });
    const intro = `<p class="kp-intro">${t2(
      `${num(dated.length)} of his ${num(ctx.rows.length)} sessions carry the year they were given (a year the source states: the recording's file name, title or description); the others are left out here. Latest first; each course is listed with that year's sessions.`,
      `${num(dated.length)} מתוך ${num(ctx.rows.length)} שיעוריו נושאים את שנת אמירתם (שנה שהמקור מציין: בשם הקובץ, בכותרת או בתיאור); השאר אינם כאן. האחרונה ראשונה; כל קורס מופיע עם שיעורי אותה שנה.`,
    )}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(dated))}${intro}${sections(ctx, secs, { index: 'list', closed: true })}`;
  },
};
export default taught;
