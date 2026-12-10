/**
 * moadim's months (moadim.md "Pages": `/month/<MM>/`, 13 pages; also `/months/`, the year).
 *
 * `/month/:month/`: the month as it falls next (this month in the current year, else its next
 * occurrence; Adar I in the next leap year), drawn as a week-aligned grid: every day with its
 * civil date, every named day on it (lib.namedOn: hebcal and the luach) and its recordings.
 * Days with an occasion page link there; the smaller dates are listed below the grid, then
 * the recordings about the month as a whole. Daily-cycle rows are left out (lib.occRows).
 * A path without `:month` is the year: thirteen month cards with their occasion pages.
 *
 * params: { page_size?: 75 }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { MONTH_ORDER, chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { civilHtml, hdOf, isDaySid, isMonthSid, isoOfHd, mmOf, monthLabel, monthStyle, namedOn, occBySid, occRows, occasions, occurrence, t2, todayIso, whenHtml, type Occ } from './lib';
import { HDate } from '@hebcal/core';

interface Seg { sid: string; head: string; anchor: string }
interface MonthPage { mm: string; chunks: Chunk<Seg>[]; paging: Paging; pageOf: Map<string, number>; rows: RecordingDetail[] }

/** Occasions of a month without a page of their own, in date order. */
function smallOf(ctx: SiteCtx, mm: string): Occ[] {
  return occasions(ctx).filter((o) => o.month === mm && !o.page);
}

/** Rows about the month itself: about `cal:MM` and no other date or named day. */
function monthOwn(ctx: SiteCtx, mm: string): RecordingDetail[] {
  return occRows(ctx, `cal:${mm}`).filter((r) => !r.cal.some((s) => s !== `cal:${mm}` && !isMonthSid(s) && (r.cal_role[s] === 'occasion' || r.cal_role[s] === 'both')));
}

/** Recordings of a month: its occasion pages, its smaller dates (no daily rows) and the month itself. */
export function monthCount(ctx: SiteCtx, mm: string): number {
  return new Set([...occasions(ctx).filter((o) => o.month === mm).flatMap((o) => (o.page ? o.rows : monthRows(o)).map((r) => r.id)), ...monthOwn(ctx, mm).map((r) => r.id)]).size;
}

/** Smaller dates of a month that have recordings to list there. */
export function smallCount(ctx: SiteCtx, mm: string): number {
  return smallOf(ctx, mm).filter((o) => monthRows(o).length).length;
}

const anchorOf = (sid: string) => `d-${sid.slice(4).replace(/_/g, '-')}`;

/** A data label that is a name, not just a date ("Chanuka", not "19 Kislev"). */
function realName(o: Occ | undefined): boolean {
  return !!o && !/^\d/.test(o.label.en) && isDaySid(o.sid);
}

/** An occasion's rows on a month page: no daily-cycle rows (they would flood the month). */
export function monthRows(o: Occ): RecordingDetail[] {
  return o.rows.filter((r) => !r.genre.includes('genre:daily'));
}

function groups(ctx: SiteCtx, mm: string): { group: Seg; rows: RecordingDetail[] }[] {
  const out: { group: Seg; rows: RecordingDetail[] }[] = [];
  // Dates in the month as the page draws it (this month now, else its next occurrence).
  const iso = occurrence(ctx, `cal:${mm}`, todayIso(ctx))?.from ?? todayIso(ctx);
  for (const o of smallOf(ctx, mm)) {
    const rows = monthRows(o);
    if (!rows.length) continue;
    const w = occurrence(ctx, o.sid, iso);
    const names = w ? namedOn(ctx, w.from).map((n) => ctx.b(n.label)).join(' · ') : '';
    const head = `${ctx.b(o.label)}${w ? ` <span class="mo-day-names">${civilHtml(w.from, { weekday: 'short', day: 'numeric', month: 'short' })}${names ? ` · ${names}` : ''}</span>` : ''}`;
    out.push({ group: { sid: o.sid, head, anchor: anchorOf(o.sid) }, rows: sortInClass(rows) });
  }
  const own = monthOwn(ctx, mm);
  if (own.length) out.push({ group: { sid: `cal:${mm}`, head: `${t2('The month itself', 'החודש עצמו')}: ${ctx.b(monthLabel(ctx, mm))}`, anchor: 'month' }, rows: sortInClass(own) });
  return out;
}

const WD_DAYS = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']; // a Sunday … Saturday, for weekday names

function grid(ctx: SiteCtx, mm: string, pageOf: Map<string, number>, base: string): string {
  const iso = todayIso(ctx);
  const w = occurrence(ctx, `cal:${mm}`, iso);
  if (!w) return '';
  const first = hdOf(w.from);
  const n = HDate.daysInMonth(first.getMonth(), first.getFullYear());
  const cells: string[] = [];
  const wd = (d: string, style: 'short' | 'narrow') => {
    const x = new Date(`${d}T12:00:00Z`);
    return `<span class="ui-en">${esc(x.toLocaleDateString('en-GB', { weekday: style, timeZone: 'UTC' }))}</span><span class="ui-he" lang="he" dir="rtl">${esc(x.toLocaleDateString('he-IL', { weekday: 'narrow', timeZone: 'UTC' }))}</span>`;
  };
  for (const d of WD_DAYS) cells.push(`<li class="mo-wd" aria-hidden="true">${wd(d, 'short')}</li>`);
  for (let i = 0; i < first.getDay(); i++) cells.push('<li class="mo-blank" aria-hidden="true"></li>');
  for (let dd = 1; dd <= n; dd++) {
    const hd = new HDate(dd, first.getMonth(), first.getFullYear());
    const day = isoOfHd(hd);
    const sid = `cal:${mm}-${String(dd).padStart(2, '0')}`;
    const o = occBySid(ctx, sid);
    const names = namedOn(ctx, day).map((x) => ctx.b(x.label));
    if (realName(o) && o) names.unshift(ctx.b(o.label));
    const civil = new Date(`${day}T12:00:00Z`);
    const g = `<span class="ui-en">${esc(civil.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }))}</span><span class="ui-he" lang="he" dir="rtl">${esc(civil.toLocaleDateString('he-IL', { day: 'numeric', month: 'short', timeZone: 'UTC' }))}</span>`;
    const nr = o ? (o.page ? o.rows.length : monthRows(o).length) : 0;
    const count = nr ? `<span class="mo-cell-n">${num(nr)}<span class="mo-cell-w"> ${nr === 1 ? ctx.t('recording') : ctx.t('recordings')}</span></span>` : '';
    const inner = `<span class="mo-cell-d"><span class="mo-cell-h"><span class="ui-en">${dd}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(dd)}</span></span><span class="mo-cell-g">${g}</span></span>${names.length ? `<span class="mo-cell-names">${names.join(' · ')}</span>` : ''}${count}`;
    const cls = ['mo-cell', o?.page ? 'page' : nr ? 'has' : '', day === iso ? 'today' : ''].filter(Boolean).join(' ');
    const href = o?.page ? `${ctx.base}/${o.key}/` : nr && pageOf.has(sid) ? `${ctx.base}${pagePath(base, pageOf.get(sid) as number)}#${anchorOf(sid)}` : null;
    cells.push(`<li class="${cls}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`);
  }
  return `<ol class="mo-grid">${cells.join('')}</ol>`;
}

export function monthNav(ctx: SiteCtx, current: string | null): string {
  return `<nav class="mo-monthnav" aria-label="${esc(ctx.site.name.en)}">${MONTH_ORDER.map((mm) => `<a href="${esc(`${ctx.base}/month/${mm}/`)}"${monthStyle(mm)}${mm === current ? ' aria-current="page"' : ''}>${ctx.b(monthLabel(ctx, mm))}</a>`).join('')}</nav>`;
}

/** The occasion pages whose month is `mm`, as round links. */
function pagesHere(ctx: SiteCtx, mm: string): string {
  const ps = occasions(ctx).filter((o) => o.page && o.month === mm);
  if (!ps.length) return '';
  return `<ul class="mo-pages-here">${ps.map((o) => `<li><a href="${esc(`${ctx.base}/${o.key}/`)}">${ctx.b(o.label)} <span class="ms-n">${num(o.rows.length)}</span></a></li>`).join('')}</ul>`;
}

function yearPage(ctx: SiteCtx): string {
  const iso = todayIso(ctx);
  const cards = MONTH_ORDER.map((mm) => {
    const w = occurrence(ctx, `cal:${mm}`, iso);
    const y = w ? hdOf(w.from).getFullYear() : undefined;
    const ps = occasions(ctx).filter((o) => o.page && o.month === mm);
    const n = monthCount(ctx, mm);
    const list = ps.length ? `<ul>${ps.map((o) => `<li><a href="${esc(`${ctx.base}/${o.key}/`)}">${ctx.b(o.label)}</a><span class="ms-n">${num(o.rows.length)}</span></li>`).join('')}</ul>` : '';
    return `<li${monthStyle(mm)}><h2><a href="${esc(`${ctx.base}/month/${mm}/`)}">${ctx.b(monthLabel(ctx, mm, y))}</a></h2><p class="ms-sub">${w ? whenHtml(w) : ''}<br>${num(n)} ${ctx.t('recordings')}</p>${list}</li>`;
  });
  const cur = hdOf(iso);
  return `<div class="mo-yearwrap" data-ms-month="${mmOf(cur)}"><header class="ms-pagehead"><h1>${t2('The months', 'החודשים')}</h1><p class="ms-sub">${t2('Every month with its dates. Occasions with 20 or more recordings have a page of their own; the rest are on their month.', 'כל חודש וימיו. למועד שיש לו 20 הקלטות ומעלה יש עמוד משלו; השאר בעמוד החודש.')}</p></header><ul class="mo-year">${cards.join('')}</ul></div>`;
}

const month: ModuleDef = {
  name: 'site:month',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'החודשים', en: 'The months' }, data: null }];
    const size = pageSize(p);
    const out: PageSpec[] = [];
    for (const mm of MONTH_ORDER) {
      const base = route.path.replace(':month', mm);
      const gs = groups(ctx, mm);
      const chunked = chunkGroups(ctx, gs, size);
      const pageOf = new Map<string, number>();
      chunked.forEach((cs, i) => cs.forEach((c) => { if (!pageOf.has(c.group.sid)) pageOf.set(c.group.sid, i + 1); }));
      const rows = gs.flatMap((g) => g.rows);
      const title = monthLabel(ctx, mm);
      chunked.forEach((chunks, i) => {
        const data: MonthPage = { mm, chunks, paging: { base, page: i + 1, pages: chunked.length }, pageOf, rows };
        out.push({ path: pagePath(base, i + 1), vars: { month: mm }, title: pageTitle(title, i + 1), data });
      });
    }
    return out;
  },
  render(page, _route, ctx) {
    if (page.data === null) return yearPage(ctx);
    const { mm, chunks, paging, pageOf, rows } = page.data as MonthPage;
    const iso = todayIso(ctx);
    const w = occurrence(ctx, `cal:${mm}`, iso);
    const y = w ? hdOf(w.from).getFullYear() : undefined;
    const head = `<header class="mo-month-head ms-pagehead"><h1>${ctx.b(monthLabel(ctx, mm, y))}</h1>${w ? `<p class="mo-when">${whenHtml(w)}</p>` : ''}<p class="ms-sub">${ctx.statsHtml(rows, true)}</p></header>`;
    const top = paging.page === 1 ? `${grid(ctx, mm, pageOf, paging.base)}${pagesHere(ctx, mm)}` : '';
    let body = '';
    for (const c of chunks) {
      const id = c.start === 0 ? ` id="${esc(c.group.anchor)}"` : '';
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      body += `<div class="ms-sub"${id}><h3 class="ms-subhead">${c.group.head}${cont}</h3>${ctx.list(c.rows, { toolbar: false })}</div>`;
    }
    const pageRows = chunks.flatMap((c) => c.rows);
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(`month-${mm}`, rows.map((r) => ctx.rowData(r))))}"` : '';
    const playAll = pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const listHead = body ? `<h2>${t2('More dates this month', 'עוד ימים בחודש')}</h2>` : '';
    return `<div class="mo-monthpage" data-ms-month="${mm}"${monthStyle(mm)}>${head}${monthNav(ctx, mm)}${top}${listHead}${langChips(ctx, paging.pages > 1 ? rows : pageRows)}<div class="mo-band" data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}</div>`;
  },
};
export default month;
