/**
 * moadim's months (moadim.md "Pages": `/month/<MM>/`, 13 pages; also `/months/`, the year).
 *
 * `/month/:month/`: the month as it falls next (this month in the current year, else its next
 * occurrence; Adar I in the next leap year), drawn as a week-aligned grid: every day with its
 * civil date, its named days (each once, two in view) and its recordings. The grid is the page's
 * index (DESIGN C4): days with an occasion page link there, the smaller dates to their heading
 * (`d-MM-DD`) below. Those dates sit in closed groups of runs (days 1–10, 11–20, 21–30, seasons,
 * the month itself); over 200 recordings they run on to a second page, which says why. Prev/next
 * month and the thirteen months at the foot. Daily-cycle rows are left out (lib.occRows).
 * A path without `:month` is the year: thirteen month cards with their occasion pages.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { MONTH_ORDER, group, pagePath, pagerHtml, PAGE_SIZE, pageTitle, secAllButton, siblings, sortInClass, type Paging } from '../../../framework/modules/util';
import { sourceSplit } from './groups';
import { civilHtml, hdOf, isDaySid, isMonthSid, isoOfHd, mmOf, monthLabel, monthStyle, namedOn, occBySid, occRows, occasions, occurrence, t2, todayIso, whenHtml, type Occ } from './lib';
import { HDate } from '@hebcal/core';

interface Seg { sid: string; head: string; anchor: string; cont?: boolean }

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

/**
 * A date the data names ("Chanuka", not "5 Kislev"): the subject's `cal_kind` is `named_date`
 * (docs/data-layer.md "Calendar subjects"). A build without `cal_kind` names none.
 */
function realName(ctx: SiteCtx, o: Occ | undefined): boolean {
  return !!o && isDaySid(o.sid) && ctx.subject(o.sid)?.cal_kind === 'named_date';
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
    // Each name once (a day's own name is often also hebcal's), two at most in view; all in the title.
    const named = namedOn(ctx, day).map((x) => x.label);
    if (realName(ctx, o) && o) named.unshift(o.label);
    const seen = new Set<string>();
    const uniq = named.filter((x) => !seen.has(x.en) && !!seen.add(x.en));
    const names = uniq.map((x) => ctx.b(x));
    const civil = new Date(`${day}T12:00:00Z`);
    const g = `<span class="ui-en">${esc(civil.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }))}</span><span class="ui-he" lang="he" dir="rtl">${esc(civil.toLocaleDateString('he-IL', { day: 'numeric', month: 'short', timeZone: 'UTC' }))}</span>`;
    const nr = o ? (o.page ? o.rows.length : monthRows(o).length) : 0;
    const count = nr ? `<span class="mo-cell-n">${num(nr)}<span class="mo-cell-w"> ${nr === 1 ? ctx.t('recording') : ctx.t('recordings')}</span></span>` : '';
    const inner = `<span class="mo-cell-d"><span class="mo-cell-h"><span class="ui-en">${dd}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(dd)}</span></span><span class="mo-cell-g">${g}</span></span>${names.length ? `<span class="mo-cell-names">${names.join(' · ')}</span>` : ''}${count}`;
    const cls = ['mo-cell', o?.page ? 'page' : nr ? 'has' : '', day === iso ? 'today' : ''].filter(Boolean).join(' ');
    const href = o?.page ? `${ctx.base}/${o.key}/` : nr && pageOf.has(sid) ? `${ctx.base}${pagePath(base, pageOf.get(sid) as number)}#${anchorOf(sid)}` : null;
    const tip = uniq.length > 2 ? ` title="${esc(uniq.map((x) => x.en).join(' · '))}"` : '';
    cells.push(`<li class="${cls}"${tip}>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`);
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

  return `<div class="mo-yearwrap" data-ms-local><header class="ms-pagehead"><h1>${t2('The months', 'החודשים')}</h1><p class="ms-sub">${t2('Every month with its dates. Occasions with 20 or more recordings have a page of their own; the rest are on their month.', 'כל חודש וימיו. למועד שיש לו 20 הקלטות ומעלה יש עמוד משלו; השאר בעמוד החודש.')}</p></header><ul class="mo-year">${cards.join('')}</ul></div>`;
}

/** A run of dates on a month page: days 1–10, 11–20, 21–30, the named periods, the month itself. */
interface Run { key: string; label: string; segs: { group: Seg; rows: RecordingDetail[] }[] }

function runsOf(ctx: SiteCtx, mm: string, gs: { group: Seg; rows: RecordingDetail[] }[]): Run[] {
  const runs: Run[] = [
    { key: 'd1', label: t2('Days 1–10', 'ימים א–י'), segs: [] },
    { key: 'd11', label: t2('Days 11–20', 'ימים יא–כ'), segs: [] },
    { key: 'd21', label: t2('Days 21–30', 'ימים כא–ל'), segs: [] },
    { key: 'named', label: t2('Seasons and named days', 'תקופות וימים מיוחדים'), segs: [] },
    { key: 'month', label: `${t2('The month itself', 'החודש עצמו')}: ${ctx.b(monthLabel(ctx, mm))}`, segs: [] },
  ];
  for (const g of gs) {
    const m = /^cal:\d\d-(\d\d)$/.exec(g.group.sid);
    const i = m ? Math.min(2, Math.floor((Number(m[1]) - 1) / 10)) : g.group.sid === `cal:${mm}` ? 4 : 3;
    (runs[i] as Run).segs.push(g);
  }
  return runs.filter((r) => r.segs.length);
}

interface MonthPage2 { mm: string; runs: Run[]; paging: Paging; pageOf: Map<string, number>; rows: RecordingDetail[] }

const month: ModuleDef = {
  name: 'site:month',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'החודשים', en: 'The months' }, data: null }];
    const out: PageSpec[] = [];
    const home = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    const months = { href: `${ctx.base}/months/`, label: t2('The months', 'החודשים') };
    for (const mm of MONTH_ORDER) {
      const base = route.path.replace(':month', mm);
      const gs = groups(ctx, mm);
      // Whole dates to a page, at most PAGE_SIZE rows a page (two pages at most: 400 rows); each
      // page shows its dates in runs.
      const pagesSegs: { group: Seg; rows: RecordingDetail[] }[][] = [[]];
      let n = 0;
      for (const g of gs) {
        if (n + g.rows.length > PAGE_SIZE && (pagesSegs[pagesSegs.length - 1] as unknown[]).length && g.rows.length <= PAGE_SIZE) {
          pagesSegs.push([]);
          n = 0;
        }
        // A date over a page's room (the month itself in Elul) runs on to the next page.
        let rest = g.rows;
        let cont = false;
        while (rest.length) {
          const room = PAGE_SIZE - n;
          if (room <= 0) {
            pagesSegs.push([]);
            n = 0;
            continue;
          }
          const part = rest.slice(0, room);
          (pagesSegs[pagesSegs.length - 1] as { group: Seg; rows: RecordingDetail[] }[]).push(cont ? { group: { ...g.group, cont: true }, rows: part } : { group: g.group, rows: part });
          n += part.length;
          rest = rest.slice(part.length);
          cont = true;
        }
      }
      const pagesRuns = pagesSegs.map((ss) => runsOf(ctx, mm, ss));
      const pageOf = new Map<string, number>();
      pagesRuns.forEach((rs, i) => rs.forEach((r) => r.segs.forEach((g) => { if (!g.group.cont) pageOf.set(g.group.sid, i + 1); })));
      const rows = gs.flatMap((g) => g.rows);
      const title = monthLabel(ctx, mm);
      pagesRuns.forEach((rs, i) => {
        const data: MonthPage2 = { mm, runs: rs, paging: { base, page: i + 1, pages: pagesRuns.length }, pageOf, rows };
        out.push({ path: pagePath(base, i + 1), vars: { month: mm }, title: pageTitle(title, i + 1), data, trail: [home, months], crumb: ctx.b(title) });
      });
    }
    return out;
  },
  render(page, _route, ctx) {
    if (page.data === null) return yearPage(ctx);
    const { mm, runs, paging, pageOf, rows } = page.data as MonthPage2;
    const iso = todayIso(ctx);
    const w = occurrence(ctx, `cal:${mm}`, iso);
    const y = w ? hdOf(w.from).getFullYear() : undefined;
    const head = `<header class="mo-month-head ms-pagehead"><h1>${ctx.b(monthLabel(ctx, mm, y))}</h1>${w ? `<p class="mo-when">${whenHtml(w)}</p>` : ''}<p class="ms-sub">${ctx.statsHtml(rows, true)}</p></header>`;
    const label = monthLabel(ctx, mm);
    const cal = grid(ctx, mm, pageOf, paging.base);
    const top = cal ? `<nav class="mo-cal" data-sec-index data-grid="month" aria-label="${esc(`${label.en}, by day`)}" data-he-label="${esc(`${label.he}, לפי יום`)}">${cal}</nav>` : pagesHere(ctx, mm);
    // Each run is a closed group; each date in it a heading (`d-MM-DD`) that the calendar links.
    const body = runs.map((r) => {
      const rs = r.segs.flatMap((g) => g.rows);
      const inner = r.segs.map((g) => `<h3 class="ms-subhead"${g.group.cont ? '' : ` id="${esc(g.group.anchor)}"`}>${g.group.head}${g.group.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''} <span class="ms-n">${num(g.rows.length)}</span></h3>${sourceSplit(ctx, g.rows, (rs) => ctx.list(rs, { toolbar: false, cls: 'ms-list-c' }))}`).join('');
      return group(r.label, inner, { id: `g-${r.key}`, count: rs.length, hours: ctx.stats(rs).h, level: 2, open: false });
    }).join('');
    const pageRows = runs.flatMap((r) => r.segs.flatMap((g) => g.rows));
    const why = paging.pages > 1 ? `<p class="ms-sub" data-paged-why>${t2('This month has more dates than one page holds (200 recordings), so they run over two pages; the calendar links every date.', 'בחודש זה יותר ימים ממה שעמוד אחד מכיל (200 הקלטות), ולכן הם בשני עמודים; לוח החודש מקשר לכל יום.')}</p>` : '';
    const listHead = body ? `<h2>${t2('More dates this month', 'עוד ימים בחודש')}</h2>${why}` : '';
    const bar = runs.length > 1 ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '';
    void pageRows;
    // Months in order, prev / next and all thirteen, at the foot (the calendar is the head of the page).
    const i = MONTH_ORDER.indexOf(mm);
    const ml = (m: string | undefined) => (m ? { href: `${ctx.base}/month/${m}/`, label: ctx.b(monthLabel(ctx, m)) } : null);
    const sib = siblings(ctx, { label: 'Months', prev: ml(MONTH_ORDER[i - 1]), next: ml(MONTH_ORDER[i + 1]) });
    return `<div class="mo-monthpage" data-ms-month="${mm}"${monthStyle(mm)}>${head}${top}${listHead}<div class="mo-band" data-ms-queue data-ms-filterable>${bar}${body}</div>${pagerHtml(ctx, paging)}${sib}${monthNav(ctx, mm)}</div>`;
  },
};
export default month;
