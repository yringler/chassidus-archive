/**
 * kol-rabbeinu `site:maamarim`: the Rebbe's maamarim by year (kol-rabbeinu.md `/maamarim/`),
 * oldest first, paged. A maamar that other teachers have given classes on is marked, and each
 * year ends with links to those classes in the `maamarim` collection ("שיעורים על המאמר").
 * params: where?: expr; page_size?: 75
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { chunkGroups, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, type Chunk, type Paging } from '../../../framework/modules/util';
import { bridgeHtml, classesHref, pair, yearHtml, yearOf } from './_lib';

interface MPage { chunks: Chunk<number | null>[]; paging: Paging; all: RecordingDetail[] }

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    const p = route.params ?? {};
    const rows = ctx.filter(ctx.rows, p['where']);
    const by = new Map<number | null, RecordingDetail[]>();
    for (const r of rows) by.set(yearOf(r), [...(by.get(yearOf(r)) ?? []), r]);
    const groups = [...by.entries()].sort((a, b) => (a[0] ?? 1e9) - (b[0] ?? 1e9)).map(([y, rs]) => ({ group: y, rows: sortInClass(rs) }));
    const pages = chunkGroups(ctx, groups, pageSize(p));
    const title = route.title ?? { en: 'Maamarim', he: 'מאמרים' };
    return pages.map((chunks, i) => ({
      path: pagePath(route.path, i + 1),
      vars: {},
      title: pageTitle(title, i + 1),
      data: { chunks, paging: { base: route.path, page: i + 1, pages: pages.length, labels: pages.map((c) => String(c[0]?.group ?? '')) }, all: rows } satisfies MPage,
    }));
  },
  render(page, route, ctx) {
    const { chunks, paging, all } = page.data as MPage;
    const withClasses = all.filter((r) => classesHref(ctx, r)).length;
    const sub = `${ctx.statsHtml(all)} <span class="ms-sep" aria-hidden="true">·</span> <span>${withClasses} ${pair('with classes in the Maamarim collection', 'עם שיעורים באוסף המאמרים')}</span>`;
    const body = chunks.map((c) => {
      const y = c.group;
      const h = `<h2>${y !== null ? yearHtml(y) : pair('Year unknown', 'שנה לא ידועה')}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}</h2>`;
      const list = ctx.list(c.rows, { x: (r) => (classesHref(ctx, r) ? ['Classes on it ↓', 'יש שיעורים עליו ↓'] : null), toolbar: false });
      return `<section class="kr-yr">${h}${list}${bridgeHtml(ctx, c.rows)}</section>`;
    }).join('');
    const playAll = chunks.some((c) => c.rows.some((r) => r.play)) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${pageHead(ctx, ctx.b(route.title ?? { en: 'Maamarim', he: 'מאמרים' }), sub)}<div data-ms-queue>${playAll}${body}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default maamarim;
