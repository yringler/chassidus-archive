/**
 * seligson's `/classes/`: his recordings in the archive (HM and otzer rows of speaker 98), grouped by
 * their own fields (lib.classGroups: the `work` they are on, else the genre). A group of up to
 * INLINE rows is listed here; a larger one (Hayom Yom, 413, one class a day) is an outline of the
 * months, each entry opening that month's page at the group (`/year/MM/#c-<key>`), which lists
 * exactly the rows counted.
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { MONTH_ORDER, monthName, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classGroups, listHtml, monthPath, monthsOf, pool, stats, t2 } from './lib';

const INLINE = 40;

const classes: ModuleDef = {
  name: 'site:classes',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'His classes', he: 'שיעוריו' } }];
  },
  render(page, _route, ctx) {
    const rows = pool(ctx, 'c');
    const secs: Sec[] = classGroups(ctx, rows).map((g) => {
      if (g.rows.length <= INLINE) return { id: `c-${g.key}`, label: g.label, count: g.rows.length, body: listHtml(ctx, g.rows) };
      const by = new Map<string, number>();
      for (const r of g.rows) for (const mm of monthsOf(ctx, r)) by.set(mm, (by.get(mm) ?? 0) + 1);
      const months = MONTH_ORDER.filter((mm) => by.has(mm))
        .map((mm) => `<li><a href="${esc(`${monthPath(ctx, mm)}#c-${g.key}`)}">${ctx.b(monthName(ctx, mm))}</a> <span class="ms-n">${num(by.get(mm) ?? 0)}</span></li>`)
        .join('');
      const note = `<p class="ms-note">${t2('One a day through the year: each month opens on its page, with the month’s stories.', 'אחד לכל יום בשנה: כל חודש נפתח בדף שלו, עם סיפורי החודש.')}</p>`;
      return { id: `c-${g.key}`, label: g.label, count: g.rows.length, body: `${note}<ol class="ms-index zk-month-list">${months}</ol>` };
    });
    return `${pageHead(ctx, ctx.b(page.title), stats(ctx, rows))}<div class="zk-list" data-ms-queue data-ms-filterable>${sections(ctx, secs, { open: secs.map((s) => s.id) })}</div>`;
  },
};
export default classes;
