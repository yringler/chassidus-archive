/**
 * rambam's teachers: `/teachers/` (site:teachers) lists every teacher with the chapters he
 * covers; `/teachers/:speaker/` (site:teacher) is one teacher's whole cycle in the Rambam's
 * order (book › halachos › chapter), with a per-book coverage table and progress from the
 * local "heard" set.
 *
 * Pagination (AGENTS.md "Pagination and counts"): a teacher with at most 400 classes is listed
 * in full on one or two pages of 200: a closed group a book with a subhead a halachos, or, when
 * the page holds one book, a closed group a halachos (C2). A longer cycle (the daily
 * teachers, over 1,000 classes) becomes an outline: the fourteen books, each with its count,
 * linking to `/teachers/:speaker/<book>/`, which lists exactly that teacher's classes on that
 * book under halachos headings in the Rambam's order. A book under 10 classes, and classes on
 * no halachos, stay on the teacher's page under their headings.
 * params (site:teacher): none (pages hold 200 rows).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum as hebNumber, num } from '../../../framework/shared/format';
import { bySpeaker, chunkGroups, group, rebbeBlock, secAllButton, LIST_MAX, pagePath, pagerHtml, PAGE_SIZE, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { GROUP_MIN } from '../../../framework/modules/outline';
import { bookName, chapterOrder, crumbs, halHref, halName, isShm, numeral, rambam, t, T, type Book, type Hal, type Rambam } from './lib';

interface G { hal: Hal | null; book: number }
/** A book entry of a long teacher's outline. */
interface BookEntry { book: number; count: number; href: string }
interface TPage {
  sp: number;
  /** Every row this page counts (the whole teacher, or one book). */
  all: RecordingDetail[];
  chunks: Chunk<G>[];
  paging: Paging;
  /** Book number when this is a teacher's book page. */
  book?: number;
  /** On a long teacher's own page: the books with pages of their own. */
  entries?: BookEntry[];
  /** On a long teacher's own page: every row the teacher has (for the coverage table). */
  every?: RecordingDetail[];
}

function teacherGroups(ctx: SiteCtx, R: Rambam, sp: number): { group: G; rows: RecordingDetail[] }[] {
  const out: { group: G; rows: RecordingDetail[] }[] = [];
  const seen = new Set<string>();
  for (const h of R.hals) {
    const rows: RecordingDetail[] = [];
    for (const c of h.chaps) for (const r of chapterOrder(ctx, c.rows)) if (r.speaker_id === sp && !seen.has(r.id)) { seen.add(r.id); rows.push(r); }
    for (const r of h.loose) if (r.speaker_id === sp && !seen.has(r.id)) { seen.add(r.id); rows.push(r); }
    if (rows.length) out.push({ group: { hal: h, book: h.book.n }, rows });
  }
  const rest = R.other.filter((r) => r.speaker_id === sp && !seen.has(r.id));
  if (rest.length) out.push({ group: { hal: null, book: 0 }, rows: rest });
  return out;
}

function speakers(ctx: SiteCtx, R: Rambam): [number, RecordingDetail[]][] {
  return ctx.cache('rambam:speakers', () => bySpeaker([...R.chaps.flatMap((c) => c.rows), ...R.hals.flatMap((h) => h.loose), ...R.other].filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i)).filter((x): x is [number, RecordingDetail[]] => x[0] !== null));
}

function chapOf(R: Rambam, r: RecordingDetail): number | null {
  for (const s of r.section) {
    const c = R.chapBySid.get(s);
    if (c) return c.n;
  }
  return null;
}

/** Pages of `groups` (halachos groups) at `base`: one or two pages of 200. */
function listPages(ctx: SiteCtx, R: Rambam, groups: { group: G; rows: RecordingDetail[] }[], base: string, sp: number, title: { en: string; he: string }, size: number, extra: Partial<TPage> = {}) {
  const all = extra.all ?? groups.flatMap((g) => g.rows);
  const pages = chunkGroups(ctx, groups, size);
  const labels = pages.map((c) => {
    const g = c[0]?.group;
    if (g?.hal) return halName(g.hal);
    const b = g && g.book ? R.books[g.book - 1] : null;
    return b ? bookName(b) : t('more');
  });
  return pages.map((chunks, i) => ({
    path: pagePath(base, i + 1),
    vars: { speaker: String(sp) },
    title: pageTitle(title, i + 1),
    data: { ...extra, sp, all, chunks, paging: { base, page: i + 1, pages: pages.length, labels } } satisfies TPage,
  }));
}

export const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) throw new Error('site:teacher needs :speaker in the path');
    const R = rambam(ctx);
    const size = PAGE_SIZE;
    return speakers(ctx, R).flatMap(([sp]) => {
      const groups = teacherGroups(ctx, R, sp);
      const every = groups.flatMap((g) => g.rows);
      const base = route.path.replace(':speaker', String(sp));
      const s = ctx.model.speakers.get(sp);
      const title = { en: s?.name_en ?? s?.name_he ?? String(sp), he: s?.name_he ?? s?.name_en ?? String(sp) };
      if (every.length <= LIST_MAX) return listPages(ctx, R, groups, base, sp, title, size);
      // Long cycle: books of GROUP_MIN or more classes get a page each; the rest stay here.
      const byBook = new Map<number, { group: G; rows: RecordingDetail[] }[]>();
      for (const g of groups) byBook.set(g.group.book, [...(byBook.get(g.group.book) ?? []), g]);
      const entries: BookEntry[] = [];
      const kids: ReturnType<typeof listPages> = [];
      const here: { group: G; rows: RecordingDetail[] }[] = [];
      for (const b of R.books) {
        const gs = byBook.get(b.n) ?? [];
        const rows = gs.flatMap((g) => g.rows);
        if (!rows.length) continue;
        if (rows.length < GROUP_MIN) { here.push(...gs); continue; }
        const bbase = `${base}${b.key}/`;
        entries.push({ book: b.n, count: rows.length, href: `${ctx.base}${bbase}` });
        kids.push(...listPages(ctx, R, gs, bbase, sp, { en: `${title.en} · ${b.en}`, he: `${title.he} · ${b.he}` }, size, { book: b.n }));
      }
      here.push(...(byBook.get(0) ?? []));
      const own = here.length ? listPages(ctx, R, here, base, sp, title, size, { entries, every }) : [];
      const root = own.length ? own : [{ path: pagePath(base, 1), vars: { speaker: String(sp) }, title, data: { sp, all: [], chunks: [], paging: { base, page: 1, pages: 1 }, entries, every } satisfies TPage }];
      return [...root, ...kids];
    });
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const { sp, all, chunks, paging, book, entries, every } = page.data as TPage;
    const b: Book | undefined = book ? R.books[book - 1] : undefined;
    const tHref = `${ctx.base}/teachers/${sp}/`;
    const head = b
      ? crumbs(ctx, [{ href: `${ctx.base}/teachers/`, html: t('teachers') }, { href: tHref, html: ctx.speakerHtml(sp) }, { href: null, html: bookName(b), book: b.n }]) + pageHead(ctx, `${ctx.speakerHtml(sp)} · ${bookName(b)}`, ctx.statsHtml(all))
      : crumbs(ctx, [{ href: `${ctx.base}/teachers/`, html: t('teachers') }, { href: null, html: ctx.speakerHtml(sp) }]) + pageHead(ctx, ctx.speakerHtml(sp), ctx.statsHtml(every ?? all));
    let cov = '';
    if (paging.page === 1 && !b) {
      const have = new Set((every ?? all).flatMap((r) => r.section));
      const rows = R.books.map((b) => {
        const chs = b.hals.flatMap((h) => h.chaps);
        const n = chs.filter((c) => have.has(c.sid)).length;
        const pct = chs.length ? Math.round((100 * n) / chs.length) : 0;
        return `<tr data-book="${b.n}"><td class="rb-num">${numeral(b.n)}</td><th scope="row">${bookName(b)}</th><td class="rb-num">${num(n)} / ${num(chs.length)}</td><td class="rb-bar"><span style="--p:${pct}%"></span></td></tr>`;
      }).join('');
      const total = R.chaps.filter((c) => have.has(c.sid)).length;
      cov = `<details class="rb-covbox" open><summary>${t('chapters')}: <b>${num(total)}</b> / ${num(R.chaps.length)}</summary><table class="rb-table rb-bookcov">${rows}</table></details>`;
      const shm = ctx.rows.filter((r) => isShm(r) && r.speaker_id === sp).length;
      if (shm) cov += `<p class="rb-shmlink"><a class="ms-btn" href="${esc(`${ctx.base}/sefer-hamitzvos/`)}">${t('shm')} · ${num(shm)} ${t('classes')} →</a></p>`;
    }
    if (paging.page === 1 && entries?.length) {
      const li = entries.map((e) => {
        const bk = R.books[e.book - 1] as Book;
        return `<li data-book="${bk.n}"><a href="${esc(e.href)}"><span class="ms-idx-t">${numeral(bk.n)}. ${bookName(bk)}</span> <span class="ms-n">${num(e.count)}</span></a></li>`;
      }).join('');
      cov += `<section class="ms-outline"><h2>${ctx.t('lvl_book')}</h2><ul class="ms-index ms-outline-list">${li}</ul></section>`;
    }
    if (!all.length) return `${head}${cov}`;
    if (entries?.length) cov += `<h2>${ctx.t('outlineAlso')} <span class="ms-n">${num(all.length)}</span></h2>`;
    const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`teacher-${sp}${b ? `-${b.key}` : ''}`, all.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${all.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(all.length)} ${ctx.t('heard')}</span></div>`;
    const part = (c: Chunk<G>, lv: 2 | 3 | 4, asGroup: boolean) => {
      const h = c.group.hal;
      const title = h ? `${halName(h)}` : t('more');
      const link = h ? `<p class="rb-hal-link"><a href="${esc(halHref(ctx, h))}">${halName(h)} →</a></p>` : '';
      const list = ctx.list(c.rows, { toolbar: false, cls: 'ms-course ms-list-c', x: (r) => { const n = chapOf(R, r); return n ? [`${T.chapter[0]} ${n}`, `${T.chapter[1]} ${hebNumber(n)}`] : null; } });
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      if (asGroup) return group(`${title}${cont}`, `${link}${list}`, { id: `g-h${h ? h.i : 'x'}${c.cont ? '-c' : ''}`, count: c.rows.length, level: 2, open: chunks.length === 1 && c.rows.length <= 10 });
      return `<h${lv} class="ms-subhead"${c.group.book ? ` data-book="${c.group.book}"` : ''}>${h ? `<a href="${esc(halHref(ctx, h))}">${title}</a>` : title}${cont}</h${lv}>${list}`;
    };
    // One book on the page (a book page, or a short cycle): a closed group a halachos (C2).
    // Several books: a closed group a book with a subhead a halachos.
    const books = [...new Set(chunks.map((c) => c.group.book))];
    let parts: string;
    if (books.length <= 1) parts = chunks.map((c) => part(c, 2, true)).join('');
    else parts = books.map((bn) => {
      const cs = chunks.filter((c) => c.group.book === bn);
      const bk = bn ? R.books[bn - 1] : undefined;
      return group(bk ? `${numeral(bk.n)}. ${bookName(bk)}` : t('more'), cs.map((c) => part(c, 3, false)).join(''), { id: `g-b${bn}`, count: cs.reduce((n, c) => n + c.rows.length, 0), level: 2, open: false });
    }).join('');
    parts = `<p class="ms-secs-bar">${secAllButton(ctx)}</p>${parts}`;
    const why = paging.pages > 1 && paging.page === 1 ? `<p class="ms-paged-why" data-paged-why>${ctx.b({ en: 'More than 200 classes: the books continue on the next page.', he: 'יותר מ־200 שיעורים: הספרים ממשיכים בדף הבא.' })}</p>` : '';
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${head}${cov}${why}<div data-ms-queue data-ms-course>${progress}${playAll}${parts}</div>${pagerHtml(ctx, paging)}`;
  },
};

export const teachers: ModuleDef = {
  name: 'site:teachers',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: T.teachers[0], he: T.teachers[1] } }];
  },
  render(_page, _route, ctx) {
    const R = rambam(ctx);
    const all = speakers(ctx, R);
    const his = all.filter(([sp]) => ctx.isRebbe(sp));
    const li = all.filter(([sp]) => !ctx.isRebbe(sp)).map(([sp, rs]) => {
      const have = new Set(rs.flatMap((r) => r.section));
      const n = R.chaps.filter((c) => have.has(c.sid)).length;
      const l = rs[0]?.l;
      const pct = Math.round((100 * n) / Math.max(1, R.chaps.length));
      return `<tr><th scope="row"><a href="${esc(`${ctx.base}/teachers/${sp}/`)}">${ctx.speakerHtml(sp)}</a></th><td>${l ? ctx.t(l) : ''}</td><td class="rb-num">${num(rs.length)}</td><td class="rb-num">${num(n)}</td><td class="rb-bar"><span style="--p:${pct}%"></span></td></tr>`;
    }).join('');
    return `${crumbs(ctx, [{ href: null, html: t('teachers') }])}${pageHead(ctx, t('teachers'))}${rebbeBlock(ctx, his, (id) => `${ctx.base}/teachers/${id}/`)}<div class="rb-scroll"><table class="rb-table rb-teachtable"><thead><tr><th scope="col">${t('teachers')}</th><th scope="col">${ctx.t('language')}</th><th scope="col">${t('classes')}</th><th scope="col">${t('chapters')}</th><th scope="col"><span class="ms-vh">%</span></th></tr></thead><tbody>${li}</tbody></table></div>`;
  },
};

export default teacher;
