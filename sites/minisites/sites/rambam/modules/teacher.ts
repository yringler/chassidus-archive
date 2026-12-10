/**
 * rambam's teachers: `/teachers/` (site:teachers) lists every teacher with the chapters he
 * covers; `/teachers/:speaker/` (site:teacher) is one teacher's whole cycle in the Rambam's
 * order (book › halachos › chapter), with a per-book coverage table and progress from the
 * local "heard" set. Pages at `page_size` (default 75) rows, at /page/<n>/.
 * params (site:teacher): { page_size?: 75 }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum as hebNumber, num } from '../../../framework/shared/format';
import { bySpeaker, chunkGroups, pagePath, pagerHtml, pageSize, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { bookName, chapterOrder, crumbs, halHref, halName, isShm, numeral, rambam, t, T, type Hal, type Rambam } from './lib';

interface G { hal: Hal | null; book: number }
interface TPage { sp: number; all: RecordingDetail[]; chunks: Chunk<G>[]; paging: Paging }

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

export const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) throw new Error('site:teacher needs :speaker in the path');
    const R = rambam(ctx);
    const size = pageSize(route.params ?? {});
    return speakers(ctx, R).flatMap(([sp]) => {
      const groups = teacherGroups(ctx, R, sp);
      const all = groups.flatMap((g) => g.rows);
      const pages = chunkGroups(ctx, groups, size);
      const base = route.path.replace(':speaker', String(sp));
      const s = ctx.model.speakers.get(sp);
      const title = { en: s?.name_en ?? s?.name_he ?? String(sp), he: s?.name_he ?? s?.name_en ?? String(sp) };
      const labels = pages.map((c) => {
        const g = c[0]?.group;
        const b = g && g.book ? R.books[g.book - 1] : null;
        return b ? bookName(b) : t('more');
      });
      return pages.map((chunks, i) => ({
        path: pagePath(base, i + 1),
        vars: { speaker: String(sp) },
        title: pageTitle(title, i + 1),
        data: { sp, all, chunks, paging: { base, page: i + 1, pages: pages.length, labels } } satisfies TPage,
      }));
    });
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const { sp, all, chunks, paging } = page.data as TPage;
    const head = crumbs(ctx, [{ href: `${ctx.base}/teachers/`, html: t('teachers') }, { href: null, html: ctx.speakerHtml(sp) }]) + pageHead(ctx, ctx.speakerHtml(sp), ctx.statsHtml(all));
    let cov = '';
    if (paging.page === 1) {
      const have = new Set(all.flatMap((r) => r.section));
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
    const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`teacher-${sp}`, all.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${all.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(all.length)} ${ctx.t('heard')}</span></div>`;
    const parts = chunks.map((c) => {
      const h = c.group.hal;
      const title = h ? `<a href="${esc(halHref(ctx, h))}">${halName(h)}</a> <span class="rb-in">${bookName(h.book)}</span>` : t('more');
      const list = ctx.list(c.rows, { toolbar: false, cls: 'ms-course', x: (r) => { const n = chapOf(R, r); return n ? [`${T.chapter[0]} ${n}`, `${T.chapter[1]} ${hebNumber(n)}`] : null; } });
      return `<section class="ms-course-part"${c.group.book ? ` data-book="${c.group.book}"` : ''}><h2>${title}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}</h2>${list}</section>`;
    }).join('');
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${head}${cov}<div data-ms-queue data-ms-course>${progress}${playAll}${parts}</div>${pagerHtml(ctx, paging)}`;
  },
};

export const teachers: ModuleDef = {
  name: 'site:teachers',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: T.teachers[0], he: T.teachers[1] } }];
  },
  render(_page, _route, ctx) {
    const R = rambam(ctx);
    const li = speakers(ctx, R).map(([sp, rs]) => {
      const have = new Set(rs.flatMap((r) => r.section));
      const n = R.chaps.filter((c) => have.has(c.sid)).length;
      const l = rs[0]?.l;
      const pct = Math.round((100 * n) / Math.max(1, R.chaps.length));
      return `<tr><th scope="row"><a href="${esc(`${ctx.base}/teachers/${sp}/`)}">${ctx.speakerHtml(sp)}</a></th><td>${l ? ctx.t(l) : ''}</td><td class="rb-num">${num(rs.length)}</td><td class="rb-num">${num(n)}</td><td class="rb-bar"><span style="--p:${pct}%"></span></td></tr>`;
    }).join('');
    return `${crumbs(ctx, [{ href: null, html: t('teachers') }])}${pageHead(ctx, t('teachers'))}<div class="rb-scroll"><table class="rb-table rb-teachtable"><thead><tr><th scope="col">${t('teachers')}</th><th scope="col">${ctx.t('language')}</th><th scope="col">${t('classes')}</th><th scope="col">${t('chapters')}</th><th scope="col"><span class="ms-vh">%</span></th></tr></thead><tbody>${li}</tbody></table></div>`;
  },
};

export default teacher;
