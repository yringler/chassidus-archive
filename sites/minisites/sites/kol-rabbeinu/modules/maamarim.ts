/**
 * kol-rabbeinu `site:maamarim`: the Rebbe's maamarim by year (kol-rabbeinu.md `/maamarim/`),
 * oldest first, on one page: a year grid (C5) and closed decade groups (`y-5710s`, C2) with a
 * subhead a year (`#y<year>`). A maamar that other teachers have given classes on is marked, and each
 * year ends with links to those classes in the `maamarim` collection ("שיעורים על המאמר").
 * params: where?: expr
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { group, hebYear, secAllButton, sortInClass, yearGrid } from '../../../framework/modules/util';
import { bridgeHtml, classesHref, pair, yearHtml, yearOf } from './_lib';

interface MPage { groups: { group: number | null; rows: RecordingDetail[] }[]; all: RecordingDetail[] }

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    const p = route.params ?? {};
    const rows = ctx.filter(ctx.rows, p['where']);
    const by = new Map<number | null, RecordingDetail[]>();
    for (const r of rows) by.set(yearOf(r), [...(by.get(yearOf(r)) ?? []), r]);
    const groups = [...by.entries()].sort((a, b) => (a[0] ?? 1e9) - (b[0] ?? 1e9)).map(([y, rs]) => ({ group: y, rows: sortInClass(rs) }));
    const title = route.title ?? { en: 'Maamarim', he: 'מאמרים' };
    return [{ path: route.path, vars: {}, title, data: { groups, all: rows } satisfies MPage }];
  },
  render(page, route, ctx) {
    const { groups, all } = page.data as MPage;
    const withClasses = all.filter((r) => classesHref(ctx, r)).length;
    const sub = `${ctx.statsHtml(all)} <span class="ms-sep" aria-hidden="true">·</span> <span>${withClasses} ${pair('with classes in the Maamarim collection', 'עם שיעורים באוסף המאמרים')}</span>`;
    const dec = new Map<string, typeof groups>();
    for (const g of groups) {
      const k = g.group === null ? 'none' : `${Math.floor(g.group / 10) * 10}s`;
      dec.set(k, [...(dec.get(k) ?? []), g]);
    }
    const cells = new Map<number, { n: number; href: string }>();
    for (const g of groups) if (g.group !== null) cells.set(g.group, { n: g.rows.length, href: `#y${g.group}` });
    const grid = yearGrid(ctx, cells, (d) => `#y-${d}s`);
    const body = [...dec.entries()].map(([k, gs]) => {
      const d = k === 'none' ? null : Number(k.slice(0, -1));
      const label = d === null ? pair('Year unknown', 'שנה לא ידועה') : `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}</span>`;
      const inner = gs.map((g) => {
        const y = g.group;
        const h = `<h3 class="ms-subhead" id="${y !== null ? `y${y}` : 'y-none'}">${y !== null ? yearHtml(y) : pair('Year unknown', 'שנה לא ידועה')} <span class="ms-n">${g.rows.length}</span></h3>`;
        const list = ctx.list(g.rows, { x: (r) => (classesHref(ctx, r) ? ['Classes on it ↓', 'יש שיעורים עליו ↓'] : null), toolbar: false, cls: 'ms-list-c', oneSpeaker: true });
        return `${h}${list}${bridgeHtml(ctx, g.rows)}`;
      }).join('');
      return group(label, inner, { id: `y-${k}`, count: gs.reduce((n, g) => n + g.rows.length, 0), level: 2, open: false });
    }).join('');
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${pageHead(ctx, ctx.b(route.title ?? { en: 'Maamarim', he: 'מאמרים' }), sub)}${grid}<div data-ms-queue>${playAll}<p class="ms-secs-bar">${secAllButton(ctx)}</p>${body}</div>`;
  },
};
export default maamarim;
