/**
 * gurari's Tanya, chapter by chapter, Yiddish and English side by side (gurari.md "two
 * language columns on the Tanya page").
 *   `/tanya/`        each part of Tanya as a table: chapter | Yiddish | English (counts, linked)
 *   `/tanya/:book/`  one part: per chapter, the Yiddish classes and the English classes in two
 *                    columns, paged at 200 rows; classes not yet sorted by chapter last
 * Chapters come from the rows' `section` sids: the first whose subject is a child of the part's work,
 * read as its `Subject.n` (the chapter number); parts from `work`.
 * Pages hold 200 rows, measured by the bytes of their own rendered row (two columns of numbered
 * rows are heavier than a plain list), so a part's page stays under the build's page limit.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, pagePath, pagerHtml, PAGE_SIZE, pageTitle, runSections, sections, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { hebNum, num } from '../../../framework/shared/format';
import { chaptersIn, courseOrder, oneTeacher, params, partX, numberedList, SEP, withoutCopies } from './lib';

const PARTS = ['likkutei_amarim', 'shaar_hayichud', 'igeres_hateshuva', 'igeres_hakodesh', 'kuntres_acharon'];
const LANGS = ['yi', 'en'] as const;

interface Ch { n: number | null; rows: RecordingDetail[] }
interface Part { key: string; slug: string; work: string; chapters: Ch[]; rows: RecordingDetail[]; /** chapter → page */ at: Map<number | null, number> }
interface BookPage { part: Part; chunks: Chunk<Ch>[]; paging: Paging }

/** The row's chapter in the part: the first of its chapters under the part's work. */
function chapterOf(ctx: SiteCtx, r: RecordingDetail, work: string): number | null {
  return chaptersIn(ctx, r, work)[0] ?? null;
}

/** Bytes of one row as this page renders it (numbered row with its part line). */
function rowW(ctx: SiteCtx): (r: RecordingDetail) => number {
  const m = ctx.cache('g:tanya:w', () => new Map<string, number>());
  return (r) => {
    let n = m.get(r.id);
    if (n === undefined) {
      n = Buffer.byteLength(numberedList(ctx, [r], (x) => partX(x), { n: () => null }));
      m.set(r.id, n);
    }
    return n;
  };
}

function pagesOf(ctx: SiteCtx, p: { chapters: Ch[] }, size: number): Chunk<Ch>[][] {
  return chunkGroups(ctx, p.chapters.map((c) => ({ group: c, rows: c.rows })), size, rowW(ctx));
}

function parts(ctx: SiteCtx, size: number): Part[] {
  return ctx.cache(`g:tanya:${size}`, () => {
    const out: Part[] = [];
    for (const key of PARTS) {
      const work = `work:tanya/${key}`;
      const rows = ctx.rows.filter((r) => r.work.includes(work) || r.section.some((s) => s.startsWith(`sec:tanya/${key}:`)));
      if (!rows.length) continue;
      const by = new Map<number | null, RecordingDetail[]>();
      for (const r of rows) {
        const n = chapterOf(ctx, r, work);
        by.set(n, [...(by.get(n) ?? []), r]);
      }
      const chapters = [...by.entries()].sort((a, b) => (a[0] ?? 1e6) - (b[0] ?? 1e6)).map(([n, rs]) => ({ n, rows: courseOrder(rs) }));
      const part: Part = { key, slug: key.replace(/_/g, '-'), work, chapters, rows, at: new Map() };
      pagesOf(ctx, part, size).forEach((pg, i) => {
        for (const c of pg) if (!part.at.has(c.group.n)) part.at.set(c.group.n, i + 1);
      });
      out.push(part);
    }
    return out;
  });
}

function chapterTitle(n: number | null): string {
  return n === null ? bi('Not yet sorted by chapter', 'עוד לא מסודר לפי פרקים') : bi(`Chapter ${n}`, `פרק ${hebNum(n)}`);
}

function partTitle(ctx: SiteCtx, p: Part): string {
  return ctx.subjectHtml(p.work);
}

function partPlain(ctx: SiteCtx, p: Part): Bilingual {
  const s = ctx.subject(p.work);
  return { he: s?.label_he ?? p.key, en: s?.label_en ?? s?.label_he ?? p.key };
}

function indexPage(ctx: SiteCtx, route: { path: string }, all: Part[]): string {
  const bookRoute = ctx.routes.find((r) => r.module === 'site:tanya' && r.path.includes(':book'));
  const href = (p: Part, n: number | null) => (bookRoute ? `${ctx.base}${pagePath(bookRoute.path.replace(':book', p.slug), p.at.get(n) ?? 1)}#ch-${n ?? 'x'}` : null);
  const tables = all.map((p) => {
    const rows = p.chapters.map((c) => {
      const cells = LANGS.map((l) => {
        const k = c.rows.filter((r) => r.l === l).length;
        const h = href(p, c.n);
        return `<td data-l="${l}">${k ? (h ? `<a href="${esc(h)}">${num(k)}</a>` : num(k)) : '<span aria-label="0">–</span>'}</td>`;
      });
      return `<tr><th scope="row">${chapterTitle(c.n)}</th>${cells.join('')}</tr>`;
    });
    const top = bookRoute ? `${ctx.base}${bookRoute.path.replace(':book', p.slug)}` : null;
    const h = top ? `<a href="${esc(top)}">${partTitle(ctx, p)}</a>` : partTitle(ctx, p);
    return `<section class="g-tanya-part"><h2>${h} <span class="ms-n">${oneTeacher(ctx, ctx.statsHtml(p.rows))}</span></h2><table class="g-tanya-table"><thead><tr><th scope="col">${bi('Chapter', 'פרק')}</th><th scope="col">${ctx.t('yi')}</th><th scope="col">${ctx.t('en')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></section>`;
  });
  void route;
  const rowsAll = all.flatMap((p) => p.rows);
  const uniq = [...new Map(rowsAll.map((r) => [r.id, r])).values()];
  return `${pageHead(ctx, bi('Tanya', 'תניא'), `${bi('Chapter by chapter, in Yiddish and in English', 'פרק אחר פרק, באידיש ובאנגלית')}${SEP}${oneTeacher(ctx, ctx.statsHtml(uniq))}`)}<div class="g-tanya-parts">${tables.join('')}</div>`;
}

const tanya: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const size = PAGE_SIZE;
    const all = parts(ctx, size);
    if (!route.path.includes(':book')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' }, data: null }];
    const out: PageSpec[] = [];
    for (const p of all) {
      const base = route.path.replace(':book', p.slug);
      const pages = pagesOf(ctx, p, size);
      pages.forEach((chunks, i) => out.push({ path: pagePath(base, i + 1), vars: { book: p.slug }, title: pageTitle(partPlain(ctx, p), i + 1), data: { part: p, chunks, paging: { base, page: i + 1, pages: pages.length } } satisfies BookPage }));
    }
    return out;
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const size = PAGE_SIZE;
    if (!page.data) return indexPage(ctx, route, parts(ctx, size));
    const { part, chunks, paging } = page.data as BookPage;
    const index = ctx.routes.find((r) => r.module === 'site:tanya' && !r.path.includes(':'));
    const back = index ? `<p class="t-tools"><a href="${esc(ctx.base + index.path)}">← ${bi('All of Tanya', 'כל התניא')}</a></p>` : '';
    // Chapters: collapsible groups (closed over 20 rows) with a chapter index.
    const secs: Sec[] = chunks.map((c): Sec => {
      // A chapter taught in one language only: that column takes the full width, the other is its heading alone.
      const one = LANGS.filter((l) => c.rows.some((r) => r.l === l)).length === 1;
      const cols = LANGS.map((l) => {
        const rs = c.rows.filter((r) => r.l === l);
        // A long column (the unsorted classes, mostly) folds into closed runs by date order.
        const list = rs.length ? runSections(ctx, rs, (xs) => numberedList(ctx, xs, (r) => partX(r), { n: () => null }), { id: `ch-${c.group.n ?? 'x'}-${l}` }) : one ? '' : `<p class="ms-note">–</p>`;
        return `<div class="g-col${one ? ' g-col-wide' : ''}" data-l="${l}"><h3>${ctx.t(l)} <span class="ms-n">${num(rs.length)}</span></h3>${list}</div>`;
      });
      if (one) cols.sort((a, b) => a.length - b.length);
      const other = c.rows.filter((r) => r.l !== 'yi' && r.l !== 'en');
      const more = other.length ? `<div class="g-col g-col-wide"><h3>${ctx.t('other')}</h3>${numberedList(ctx, other, (r) => partX(r), { n: () => null })}</div>` : '';
      return { id: `ch-${c.group.n ?? 'x'}${c.cont ? '-c' : ''}`, label: `${chapterTitle(c.group.n)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`, count: c.rows.length, body: `<div class="g-cols">${cols.join('')}${more}</div>` };
    });
    const why = paging.pages > 1 && paging.page === 1
      ? `<p class="ms-note" data-paged-why>${bi(`${num(part.rows.length)} classes, 200 a page, in chapter order: a chapter that crosses the page break is marked (continued).`, `${num(part.rows.length)} שיעורים, 200 בעמוד, לפי סדר הפרקים: פרק שעובר לעמוד הבא מסומן (המשך).`)}</p>`
      : '';
    return `${pageHead(ctx, partTitle(ctx, part), oneTeacher(ctx, ctx.statsHtml(part.rows)))}${back}${why}${sections(ctx, secs, { index: 'auto' })}${pagerHtml(ctx, paging)}`;
  },
};
export default tanya;
