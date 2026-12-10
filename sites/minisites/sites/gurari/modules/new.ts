/**
 * `/new/`: the classes by when they went up on Drive (lib.addedDate: `teacher.drive_modified_at`,
 * the 2026-03-09/10 re-upload sweep counted as undated), newest first, by month, with language
 * chips over every page (a data shard) and the site's podcast feed. Each row also gives the
 * recording date where the catalog has one. The page says how many of the site's classes it covers.
 * params: none
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { isOutline, outlineHtml, outlinePages, trailHtml, type Crumb, type Level, type OutlinePage } from '../../../framework/modules/outline';
import { chunkGroups, langChips, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sections, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { addedDate, feedLine, fmtDate, fmtMonth, newestAdded, oneTeacher, params, partX, recDate, SEP, withoutCopies } from './lib';

interface NewPage { chunks: Chunk<string>[]; paging: Paging; all: RecordingDetail[]; trail: Crumb[]; year: string | null }

/** The Gregorian year a class was added to Drive (rows with no added date are not on /new/). */
const added: Level = {
  name: 'year',
  keys: (r) => {
    const a = addedDate(r);
    return a ? [a.iso.slice(0, 4)] : [];
  },
  label: (k) => `<span dir="auto">${k}</span>`,
  title: (k) => ({ en: k, he: k }),
  slug: (k) => k,
  order: (a, b) => Number(b) - Number(a),
};

/** Rows newest first, grouped by the month they were added. */
function byMonth(rows: RecordingDetail[]): { group: string; rows: RecordingDetail[] }[] {
  const groups: { group: string; rows: RecordingDetail[] }[] = [];
  for (const it of newestAdded(rows)) {
    const m = it.d.iso.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.group === m) g.rows.push(it.r);
    else groups.push({ group: m, rows: [it.r] });
  }
  return groups;
}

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
    const size = PAGE_SIZE;
    const items = newestAdded(ctx.rows).map((y) => y.r);
    const t = route.title ?? { en: 'New', he: 'חדש' };
    return outlinePages(ctx, items, {
      path: route.path,
      title: t,
      levels: [added],
      leaf: (rows, at) => {
        const pages = chunkGroups(ctx, byMonth(rows), size);
        return pages.map((chunks, i): PageSpec => ({ path: pagePath(at.path, i + 1), vars: {}, title: pageTitle(at.title, i + 1), data: { chunks, paging: { base: at.path, page: i + 1, pages: pages.length }, all: rows, trail: at.trail, year: at.keys['year'] ?? null } satisfies NewPage }));
      },
    });
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const home = ctx.routes.find((r) => r.path === '/');
    const feed = home?.params?.['feed'] ? `${ctx.base}/feed.xml` : null;
    const title = route.title ?? { en: 'New', he: 'חדש' };
    const month = (c: Chunk<string>) => {
      const [en, he] = fmtMonth(`${c.group}-15`);
      return `<section class="ms-sub t-month"><h2>${bi(en, he)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}</h2>${ctx.list(c.rows, { x: (r) => x(r), toolbar: false })}</section>`;
    };
    const playAll = `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`;
    if (isOutline(page.data)) {
      // The years: each count opens that year's page; small years are listed here by month.
      const d = page.data as OutlinePage;
      const sweep = ctx.rows.filter((r) => r.teacher?.drive_modified_at && !addedDate(r)).length;
      const why = sweep ? { en: ` ${num(sweep)} files were re-uploaded together on 9–10 March 2026, so when they were first added is not known.`, he: ` ${num(sweep)} קבצים הועלו מחדש יחד ב־9–10 במרץ 2026, ולכן לא ידוע מתי נוספו לראשונה.` } : { en: '', he: '' };
      const note = `<p class="ms-note">${bi(`Classes by the date they were added to the teacher's Drive: ${num(d.rows.length)} of ${num(ctx.rows.length)}, by year.${why.en} The rest are in the collections.`, `שיעורים לפי התאריך שבו נוספו לדרייב של המגיד שיעור: ${num(d.rows.length)} מתוך ${num(ctx.rows.length)}, לפי שנה.${why.he} השאר באוספים.`)}</p>`;
      const head = pageHead(ctx, ctx.b(title), `${bi('Newest first', 'החדשים קודם')}${SEP}${oneTeacher(ctx, ctx.statsHtml(d.rows))}`);
      const years = outlineHtml(ctx, { ...d, chunks: [], paging: { ...d.paging, pages: 1 }, heading: ctx.b({ en: 'By the year they were added', he: 'לפי שנת ההוספה' }) });
      const loose = d.chunks.flatMap((c) => c.rows);
      const inline = loose.length ? `<section class="ms-outline" data-ms-queue><h2>${ctx.t('outlineAlso')} <span class="ms-n">${num(d.inline.length)}</span></h2>${playAll}${byMonth(loose).map((g) => month({ ...g, cont: false, start: 0 })).join('')}</section>` : '';
      return `${head}${note}${feedLine(ctx, feed)}${years}${inline}${pagerHtml(ctx, d.paging)}`;
    }
    const { chunks, paging, all, trail, year } = page.data as NewPage;
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(`new${year ?? ''}`, all.map((r) => ctx.rowData(r, x(r)))))}"` : '';
    // A year's months: collapsible groups with an index (closed over 20 rows).
    const secs: Sec[] = chunks.map((c): Sec => {
      const [en, he] = fmtMonth(`${c.group}-15`);
      return { id: `m-${c.group}${c.cont ? '-c' : ''}`, label: `${bi(en, he)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`, count: c.rows.length, body: ctx.list(c.rows, { x: (r) => x(r), toolbar: false }) };
    });
    const body = secs.length > 1 ? sections(ctx, secs, { index: 'auto' }) : chunks.map(month).join('');
    const paged = paging.pages > 1 && paging.page === 1
      ? `<p class="ms-note" data-paged-why>${bi(`${num(all.length)} classes, 200 a page, newest first: a month that crosses the page break is marked (continued).`, `${num(all.length)} שיעורים, 200 בעמוד, החדשים קודם: חודש שעובר לעמוד הבא מסומן (המשך).`)}</p>`
      : '';
    const sweep = ctx.rows.filter((r) => r.teacher?.drive_modified_at && !addedDate(r)).length;
    const why = sweep ? { en: ` ${num(sweep)} files were re-uploaded together on 9–10 March 2026, so when they were first added is not known.`, he: ` ${num(sweep)} קבצים הועלו מחדש יחד ב־9–10 במרץ 2026, ולכן לא ידוע מתי נוספו לראשונה.` } : { en: '', he: '' };
    const note = year
      ? `<p class="ms-note">${bi(`Classes added to the teacher's Drive in ${year}: ${num(all.length)}.`, `שיעורים שנוספו לדרייב של המגיד שיעור בשנת ${year}: ${num(all.length)}.`)}</p>`
      : `<p class="ms-note">${bi(`Classes by the date they were added to the teacher's Drive: ${num(all.length)} of ${num(ctx.rows.length)}.${why.en} The rest are in the collections.`, `שיעורים לפי התאריך שבו נוספו לדרייב של המגיד שיעור: ${num(all.length)} מתוך ${num(ctx.rows.length)}.${why.he} השאר באוספים.`)}</p>`;
    const head = pageHead(ctx, ctx.b(year ? { en: `${title.en} · ${year}`, he: `${title.he} · ${year}` } : title), `${bi('Newest first', 'החדשים קודם')}${SEP}${oneTeacher(ctx, ctx.statsHtml(all))}`);
    return `${head}${trailHtml(ctx, trail)}${note}${year ? '' : feedLine(ctx, feed)}${paged}${langChips(ctx, all)}<div data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default newest;
