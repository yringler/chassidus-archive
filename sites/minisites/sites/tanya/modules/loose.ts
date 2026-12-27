/**
 * `site:loose`: classes no chapter page reaches, by teacher (tanya.md "Replan 2026-12", decision 7).
 *
 *   /<part>/other/   the part's classes with no chapter `section` under it ("Not on one chapter")
 *   /general/        classes on `work:tanya` with no part (the Tanya as a whole)
 *
 * The rows are `params.where` over the site's selection (the same expression the toc's "Not on one chapter"
 * cell counts, so the count opens exactly what it counts). One closed group per teacher, most classes first,
 * rows with no `speaker_id` last ("Unattributed", the framework's label); inside a teacher's group, rows of two
 * or more series get series subheadings. Over 200 rows: 200 a page (at most two; the build fails past 400), and page 1 says
 * why (`data-paged-why`: the teacher groups run on across the pages, as on a section page; 2026-12-26, when Rabbi Dalfin's
 * channel brought `/general/` about 200 classes on the Tanya as a whole).
 *
 * params: where: expr; part?: sid (the toc it belongs to, for the way back); intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { bySeries, bySpeaker, chunkGroups, group, langChips, LIST_MAX, pagePath, pagerHtml, PAGE_SIZE, pageTitle, seriesTitle, sortInClass, type Chunk } from '../../../framework/modules/util';

interface G { sp: number | null }
interface Data { all: RecordingDetail[]; chunks: Chunk<G>[]; page: number; pages: number }

export function looseRows(ctx: SiteCtx, where: unknown): RecordingDetail[] {
  return ctx.filter(ctx.rows, where);
}

const loose: ModuleDef = {
  name: 'site:loose',
  pages(route, ctx) {
    const rows = looseRows(ctx, route.params?.['where']);
    if (rows.length > LIST_MAX) throw new Error(`site:loose: ${route.path} has ${rows.length} rows; past two pages it needs an outline`);
    const groups = bySpeaker(rows).map(([sp, rs]) => ({ group: { sp } satisfies G, rows: sortInClass(rs) }));
    const pages = groups.length ? chunkGroups(ctx, groups, PAGE_SIZE) : [[]];
    const title = route.title ?? ctx.site.name;
    return pages.map((chunks, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { all: rows, chunks, page: i + 1, pages: pages.length } satisfies Data }));
  },
  render(page, route, ctx) {
    const d = page.data as Data;
    const p = route.params ?? {};
    const intro = p['intro'] as Bilingual | undefined;
    const part = typeof p['part'] === 'string' ? p['part'] : null;
    const toc = part ? ctx.routes.find((r) => r.module === 'site:toc' && r.params?.['work'] === part) : undefined;
    const back = toc ? `<p class="ms-note"><a href="${esc(ctx.base + toc.path)}">${ctx.b({ en: 'All chapters', he: 'כל הפרקים' })}: ${ctx.subjectHtml(part as string)}</a></p>` : '';
    const body = d.chunks.map((c) => {
      const ser = bySeries(c.rows, ctx);
      const inner = ser.length > 1
        ? ser.map(([id, rs]) => {
          const s = id ? ctx.model.series.get(id) : undefined;
          return `<div class="ms-sub"><h4 class="ms-subhead">${s ? seriesTitle(ctx, s) : ctx.t('other')}</h4>${ctx.list(rs, { toolbar: false })}</div>`;
        }).join('')
        : ctx.list(c.rows, { toolbar: false });
      const mine = d.all.filter((r) => r.speaker_id === c.group.sp).length;
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      return group(`${ctx.speakerHtml(c.group.sp)}${cont}`, inner, { count: mine, cls: 'ms-group-sp', sp: c.group.sp, id: c.group.sp === null ? 't-none' : `t-${c.group.sp}` });
    }).join('');
    const pageRows = d.chunks.flatMap((c) => c.rows);
    const bar = pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const why = d.pages > 1 && d.page === 1
      ? `<p class="ms-note" data-paged-why>${ctx.b({ en: `${d.all.length} classes, 200 a page: the teacher groups run on across the pages (a group that crosses the break is marked "continued").`, he: `${d.all.length} שיעורים, 200 בעמוד: קבוצות המגידים ממשיכות מעמוד לעמוד (קבוצה שעוברת לעמוד הבא מסומנת "המשך").` })}</p>`
      : '';
    return `${pageHead(ctx, ctx.b(route.title ?? ctx.site.name), ctx.statsHtml(d.all, true))}${back}${why}${intro ? `<p class="ms-note">${ctx.b(intro)}</p>` : ''}${langChips(ctx, pageRows)}<div class="ms-groups" data-ms-queue data-ms-filterable>${bar}${body}</div>${pagerHtml(ctx, { base: route.path, page: d.page, pages: d.pages })}`;
  },
};
export default loose;
