/**
 * `/new/`: the classes by when they went up on Drive (lib.addedDate: `teacher.drive_modified_at`,
 * the 2026-03-09/10 re-upload sweep counted as undated), newest first, by month, with language
 * chips over every page (a data shard) and the site's podcast feed. Each row also gives the
 * recording date where the catalog has one. The page says how many of the site's classes it covers.
 * params: page_size?: 75
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { addedDate, feedLine, fmtDate, fmtMonth, newestAdded, oneTeacher, params, partX, recDate, SEP, withoutCopies } from './lib';

interface NewPage { chunks: Chunk<string>[]; paging: Paging; all: RecordingDetail[] }

function x(r: RecordingDetail): [string, string] | null {
  const parts: [string, string][] = [];
  const a = addedDate(r);
  if (a) {
    const [en, he] = fmtDate(a, 'short');
    parts.push([`Added ${en}`, `נוסף ${he}`]);
  }
  const d = recDate(r);
  if (d) {
    const [en, he] = fmtDate(d, 'short');
    parts.push([`recorded ${en}`, `הוקלט ${he}`]);
  }
  const part = partX(r, { date: false });
  if (part) parts.push(part);
  return parts.length ? [parts.map((p) => p[0]).join(' · '), parts.map((p) => p[1]).join(' · ')] : null;
}

const newest: ModuleDef = {
  name: 'site:new',
  pages(route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const size = pageSize(params(route));
    const items = newestAdded(ctx.rows);
    const groups: { group: string; rows: RecordingDetail[] }[] = [];
    for (const it of items) {
      const m = it.d.iso.slice(0, 7);
      const g = groups[groups.length - 1];
      if (g && g.group === m) g.rows.push(it.r);
      else groups.push({ group: m, rows: [it.r] });
    }
    const pages = chunkGroups(ctx, groups, size);
    const t = route.title ?? { en: 'New', he: 'חדש' };
    return pages.map((chunks, i): PageSpec => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(t, i + 1), data: { chunks, paging: { base: route.path, page: i + 1, pages: pages.length }, all: items.map((y) => y.r) } satisfies NewPage }));
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const { chunks, paging, all } = page.data as NewPage;
    const home = ctx.routes.find((r) => r.path === '/');
    const feed = home?.params?.['feed'] ? `${ctx.base}/feed.xml` : null;
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard('new', all.map((r) => ctx.rowData(r, x(r)))))}"` : '';
    const body = chunks.map((c) => {
      const [en, he] = fmtMonth(`${c.group}-15`);
      return `<section class="ms-sub t-month"><h2>${bi(en, he)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}</h2>${ctx.list(c.rows, { x: (r) => x(r), toolbar: false })}</section>`;
    }).join('');
    const sweep = ctx.rows.filter((r) => r.teacher?.drive_modified_at && !addedDate(r)).length;
    const why = sweep ? { en: ` ${num(sweep)} files were re-uploaded together on 9–10 March 2026, so when they were first added is not known.`, he: ` ${num(sweep)} קבצים הועלו מחדש יחד ב־9–10 במרץ 2026, ולכן לא ידוע מתי נוספו לראשונה.` } : { en: '', he: '' };
    const note = `<p class="ms-note">${bi(`Classes by the date they were added to the teacher's Drive: ${num(all.length)} of ${num(ctx.rows.length)}.${why.en} The rest are in the collections.`, `שיעורים לפי התאריך שבו נוספו לדרייב של המגיד שיעור: ${num(all.length)} מתוך ${num(ctx.rows.length)}.${why.he} השאר באוספים.`)}</p>`;
    const playAll = `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`;
    const head = pageHead(ctx, ctx.b(route.title ?? { en: 'New', he: 'חדש' }), `${bi('Newest first', 'החדשים קודם')}${SEP}${oneTeacher(ctx, ctx.statsHtml(all))}`);
    return `${head}${note}${feedLine(ctx, feed)}${langChips(ctx, all)}<div data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default newest;
