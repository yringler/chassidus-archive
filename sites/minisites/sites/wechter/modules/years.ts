/**
 * The years he taught (`class_date.taught_year`, the year the class was given as its source states it):
 * one line per year, oldest first, with its count and hours, then each door's share of it, every count
 * linking to exactly its rows (the year page, or the door's group on it); last, the rows with no year.
 * params:
 *   where?: expr
 *   doors: [{key, label:{he,en}, where?}]   as `site:groups` (the year pages read them with `doors_from`)
 *   pages: "/years/:year/"                  the `site:groups` route with `split: "taught"`
 *   intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { doorOf, doorsOf, groupId, groupPages, yearKeys, yearPages, yearRows, yearTitle } from './groups';
import { oneTeacher, params } from './lib';

const yearsModule: ModuleDef = {
  name: 'site:years',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'לפי שנה', en: 'By year' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const target = ctx.routes.find((r) => r.path === p['pages'] && r.module === 'site:groups');
    if (!target) throw new Error(`site:years: params.pages ${String(p['pages'])} is not a site:groups route`);
    const all = ctx.filter(ctx.rows, p['where']);
    const doors = doorsOf(ctx, p);
    const pgs = yearPages(ctx, target);
    const items = yearKeys(all).map((y) => {
      const rows = yearRows(all, y);
      const base = target.path.replace(':year', y);
      const at = groupPages(pgs.filter((pg) => pg.path === base || pg.path.startsWith(`${base}page/`)));
      const by = new Map<string, number>();
      for (const r of rows) {
        const k = doorOf(ctx, doors, r);
        if (k) by.set(k, (by.get(k) ?? 0) + 1);
      }
      const parts = doors.filter((d) => by.has(d.key)).map((d) => {
        const pn = at.get(d.key) ?? 1;
        const href = `${ctx.base}${pn > 1 ? `${base}page/${pn}/` : base}#${groupId({ level: 'door', key: d.key })}`;
        return `<li><a href="${esc(href)}">${ctx.b(d.label)} <span class="ms-n">${num(by.get(d.key) ?? 0)}</span></a></li>`;
      }).join('');
      const t = yearTitle(y);
      const big = y === 'undated' ? ctx.b(t) : `<span class="ui-en">${esc(t.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(t.he.replace(/^שנת /, ''))}</span>`;
      return `<li class="wx-year"><a class="wx-year-h" href="${esc(ctx.base + base)}"><span class="wx-year-y">${big}</span> ${ctx.statsHtml(rows)}</a><ul class="wx-year-doors">${parts}</ul></li>`;
    });
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return oneTeacher(ctx, `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}<ol class="wx-years">${items.join('')}</ol>`);
  },
};
export default yearsModule;
