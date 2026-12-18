/**
 * `/farbrengens/`: his farbrengens as a grid, occasion by year. A farbrengen is a course whose
 * sessions are all `genre:farbrengen` (`courses.json` `method` `event` for chasidut.net, `unit` or
 * `stem` for HM). Its occasion is the first day (`cal:MM-DD`) its sessions carry (`lib.ts` `farbDay`),
 * its year the year it was held (`class_date.taught_year`). Rows: the occasions in calendar order;
 * columns: every year from the first to the last; each cell links the farbrengen's page with its
 * sessions and hours. A farbrengen with no stated year goes in a last column, one with no day in a
 * last row.
 */
import type { Sid } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { dayHtml, hebYear } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseHref, farbDay, farbrengens, farbYear, hours, t2, yearSpan, type Course } from './lib';

/** The grid: occasion (a day sid, or '' for none) → year (0 for none) → farbrengens. */
export function farbGrid(cs: Course[]): { days: string[]; years: number[]; cell: Map<string, Course[]> } {
  const days: string[] = [];
  const ys = new Set<number>();
  const cell = new Map<string, Course[]>();
  for (const c of cs) {
    const d = farbDay(c) ?? '';
    const y = farbYear(c) ?? 0;
    if (!days.includes(d)) days.push(d);
    ys.add(y);
    const k = `${d}|${y}`;
    cell.set(k, [...(cell.get(k) ?? []), c]);
  }
  const dated = [...ys].filter((y) => y > 0).sort((a, b) => a - b);
  const years: number[] = [];
  const a = dated[0];
  const b = dated[dated.length - 1];
  if (a !== undefined && b !== undefined) for (let y = a; y <= b; y++) years.push(y);
  if (ys.has(0)) years.push(0);
  // farbrengens() is already in calendar order of the day; the farbrengens with no day last.
  days.sort((x, y) => (x === '' ? 1 : 0) - (y === '' ? 1 : 0));
  return { days, years, cell };
}

const farb: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    return farbrengens(ctx).length ? [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }] : [];
  },
  render(page, _route, ctx) {
    const cs = farbrengens(ctx);
    const rows = cs.flatMap((c) => c.rows);
    const { days, years, cell } = farbGrid(cs);
    const yHead = (y: number) => (y ? `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>` : t2('Year not given', 'שנה לא צוינה'));
    const head = `<tr><td></td>${years.map((y) => `<th scope="col">${yHead(y)}</th>`).join('')}</tr>`;
    const body = days.map((d) => {
      const n = years.reduce((a, y) => a + (cell.get(`${d}|${y}`)?.length ?? 0), 0);
      const label = d ? dayHtml(ctx, d as Sid) : t2('No day given', 'ללא יום');
      const tds = years.map((y) => {
        const here = cell.get(`${d}|${y}`) ?? [];
        if (!here.length) return '<td class="is-empty"></td>';
        return `<td>${here.map((c) => {
          const h = hours(c.rows);
          const parts = c.rows.length > 1 ? t2(`${c.rows.length} parts`, `${c.rows.length} חלקים`) : '';
          return `<a class="kp-farb" href="${esc(courseHref(ctx, c))}" title="${esc(c.label.he)}"><span class="kp-farb-h">${num(h)} ${ctx.t('hours')}</span>${parts ? `<span class="kp-farb-p">${parts}</span>` : ''}</a>`;
        }).join('')}</td>`;
      }).join('');
      return `<tr><th scope="row">${label} <span class="kp-h-n">${num(n)}</span></th>${tds}</tr>`;
    }).join('');
    const span = yearSpan(years.filter((y) => y > 0));
    const intro = `<p class="kp-intro">${t2(
      `${num(cs.length)} farbrengens${span ? `, ${span[0]}` : ''}: one row per occasion, in the order of the year, one column per year. Each cell opens that farbrengen, all its parts in order.`,
      `${num(cs.length)} התוועדויות${span ? `, ${span[1]}` : ''}: שורה לכל מועד, כסדר השנה, ועמודה לכל שנה. כל תא פותח את ההתוועדות, כל חלקיה כסדרם.`,
    )}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}<div class="kp-farb-wrap"><table class="kp-farb-t"><caption class="kp-label">${t2('Occasion by year', 'מועד לפי שנה')}</caption><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  },
};
export default farb;
