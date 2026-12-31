/**
 * farbrengen `site:year`:
 *  - `/year/<yyyy>/`: a year's farbrengens by month (farbrengen.md), closed month groups past 20; `/year/none/` holds those
 *    the source gives no year for. Over `NONE_SPLIT` recordings (2026-12-26: the copied Drives' and channels' farbrengens, most
 *    with no year sid, made it 270 recordings and then 430), `/year/none/` is an outline of the months, each a page of its own,
 *    `/year/none/<MM>/` (`/year/none/other/`: no month either), and those pages list the farbrengens.
 *    A named year over `YEAR_SPLIT` recordings is split the same way: `/year/5783/<MM>/`.
 *  - `/years/` (no var): the years as a quiet axis with a bar of hours each.
 * The year is the one the source files the farbrengen under, not a recording date; both pages
 * say so.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, INDEX_MIN, MONTH_ORDER, secAllButton } from '../../../framework/modules/util';
import { calHtml, calText, eventList, eventsByYear, groupIndex, heYear, NO_YEAR, NONE_OTHER, noneHtml, pair, splitYear, rowsOf, secs, whoHtml, yearHref, yearHtml, recStats, type Ev } from './_lib';

const NOTE = () => `<p class="fb-note">${pair(
  'The year is the one the source files each farbrengen under. It is not a recording date.',
  'השנה היא זו שהמקור מתייק תחתיה כל התוועדות. אין זה תאריך ההקלטה.',
)}</p>`;

function monthOf(e: Ev): string {
  return e.days[0]?.slice(4, 6) ?? e.month ?? '—';
}

const monthKey = (m: string) => (m === '—' ? NONE_OTHER : m);

function byMonth(evs: Ev[]): Map<string, Ev[]> {
  const months = new Map<string, Ev[]>();
  for (const e of evs) months.set(monthOf(e), [...(months.get(monthOf(e)) ?? []), e]);
  return months;
}


const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Years', he: 'שנים' } }];
    if (route.path.includes(':month')) {
      // only a year (or the farbrengens with none) with too many for one page
      return [...eventsByYear(ctx).keys()].filter((y) => splitYear(ctx, y)).flatMap((y) => {
        const months = byMonth(eventsByYear(ctx).get(y) ?? []);
        const key = y === null ? NO_YEAR : String(y);
        const yt: Bilingual = y === null ? { en: 'No year given', he: 'ללא שנה' } : { en: String(y), he: heYear(y) };
        return [...MONTH_ORDER, '—'].filter((m) => months.has(m)).map((m) => {
          const [en, he] = m === '—' ? (y === null ? ['', ''] : ['no month given', 'ללא חודש']) : calText(ctx, `cal:${m}`);
          const t: Bilingual = m === '—' && y === null ? { en: 'No year or month given', he: 'ללא שנה וחודש' } : { en: `${yt.en} · ${en}`, he: `${yt.he} · ${he}` };
          return { path: route.path.replace(':year', key).replace(':month', monthKey(m)), vars: { year: key, month: monthKey(m) }, title: t, data: { year: y, month: m } };
        });
      });
    }
    return [...eventsByYear(ctx).keys()].map((y) => {
      const key = y === null ? NO_YEAR : String(y);
      const t: Bilingual = y === null ? { en: 'No year given', he: 'ללא שנה' } : { en: String(y), he: heYear(y) };
      return { path: route.path.replace(':year', key), vars: { year: key }, title: t, data: y };
    });
  },
  render(page, _route, ctx) {
    const by = eventsByYear(ctx);
    if (page.data === undefined) {
      const max = Math.max(1, ...[...by.values()].map((evs) => secs(rowsOf(evs))));
      const items = [...by.entries()].map(([y, evs]) => {
        const h = yearHref(ctx, y);
        const s = secs(rowsOf(evs));
        const inner = `<span class="fb-ax-y">${yearHtml(y)}</span><span class="fb-ax-bar" aria-hidden="true" style="--w:${Math.max(2, Math.round((s / max) * 100))}%"></span><span class="fb-ax-n">${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${num(Math.round(s / 360) / 10)} ${pair('h', 'שע׳')}</span>`;
        return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
      }).join('');
      const named = [...by.keys()].filter((y) => y !== null).length;
      return `${pageHead(ctx, ctx.b(page.title), `${num(named)} ${pair('years', 'שנים')} · ${recStats(ctx.rows)}`)}${NOTE()}<ol class="fb-axis">${items}</ol>`;
    }
    if (typeof page.data === 'object' && page.data !== null) {
      const d = page.data as { year: number | null; month: string };
      return yearMonthPage(ctx, d.year, d.month);
    }
    const y = page.data as number | null;
    const evs = by.get(y) ?? [];
    const months = byMonth(evs);
    // Over 20 farbrengens: each month a closed group (`m-MM`, C2) the build indexes; fewer stay open.
    const closed = evs.length > 20;
    const ms = [...MONTH_ORDER, '—'].filter((m) => months.has(m));
    const mLabel = (m: string) => (m === '—' ? pair('Other', 'אחר') : calHtml(ctx, `cal:${m}`));
    const mId = (m: string) => `m-${m === '—' ? 'other' : m}`;
    const index = closed && ms.length > INDEX_MIN ? groupIndex(ctx, ms.map((m) => ({ id: mId(m), label: mLabel(m), count: rowsOf(months.get(m) ?? []).length }))) : '';
    const body = index + (closed ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '') + ms.map((m) => {
      const list = (months.get(m) ?? []).slice().sort((a, b) => (a.days[0] ?? '').localeCompare(b.days[0] ?? '') || (a.speaker ?? 1e9) - (b.speaker ?? 1e9));
      const h = mLabel(m);
      const id = mId(m);
      if (closed) return group(h, eventList(ctx, list, { who: true, when: true }), { id, count: rowsOf(list).length, level: 2, open: false });
      return `<section class="fb-yr-block" id="${id}"><h2 class="fb-yr-h">${h}</h2>${eventList(ctx, list, { who: true, when: true })}</section>`;
    }).join('');
    const keys = [...by.keys()];
    const i = keys.indexOf(y);
    const nb = (j: number) => {
      if (j < 0 || j >= keys.length) return null;
      const k = keys[j] as number | null;
      const h = yearHref(ctx, k);
      return h ? { href: h, label: yearHtml(k) } : null;
    };
    if (splitYear(ctx, y)) return monthDoors(ctx, y, evs, months) + (y === null ? '' : prevNext(ctx, nb(i - 1), nb(i + 1)));
    const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs), true)}`;
    // Open months two to a row on a wide screen (check:heights, 2026-12-14).
    return `${pageHead(ctx, yearHtml(y), sub)}${NOTE()}${closed ? body : `<div class="fb-yr-grid">${body}</div>`}${prevNext(ctx, nb(i - 1), nb(i + 1))}`;
  },
};

/** A year over its limit (`splitYear`): one door per month (a count links to exactly what it counts: that month's page). */
function monthDoors(ctx: SiteCtx, y: number | null, evs: Ev[], months: Map<string, Ev[]>): string {
  const doors = [...MONTH_ORDER, '—'].filter((m) => months.has(m)).map((m) => {
    const list = months.get(m) ?? [];
    const h = ctx.href('site:year', () => true, { year: y === null ? NO_YEAR : String(y), month: monthKey(m) });
    const n = rowsOf(list).length;
    const label = m === '—' ? (y === null ? pair('No month either', 'גם ללא חודש') : pair('No month given', 'ללא חודש')) : calHtml(ctx, `cal:${m}`);
    const inner = `<span class="fb-d-t">${label}</span><span class="fb-d-n">${num(list.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(n)} ${pair('rec.', 'הקל׳')}</span></span>`;
    return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
  }).join('');
  const sub = `${num(evs.length)} ${pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs), true)}`;
  const why = `<p class="fb-note">${y === null ? pair(
    'The farbrengens the sources give no year for, by the month of their occasion: too many for one page.',
    'ההתוועדויות שהמקורות אינם נותנים להן שנה, לפי חודש המועד שלהן: רבות מדי לעמוד אחד.',
  ) : pair('By the month of their occasion: too many for one page.', 'לפי חודש המועד שלהן: רבות מדי לעמוד אחד.')}</p>`;
  return `${pageHead(ctx, yearHtml(y), sub)}${NOTE()}${why}<section class="fb-decades"><h2>${pair('By month', 'לפי חודש')}</h2><ul class="fb-days fb-decs">${doors}</ul></section>`;
}

/** Events by speaker, the most recordings first, the speaker-less last: closed groups past 20 events, else one list. */
function bySpeaker(ctx: SiteCtx, list: Ev[], idp: string): string {
  if (list.length <= 20) return `<section class="fb-yr-block">${eventList(ctx, list, { who: true, when: true })}</section>`;
  const sp = new Map<number | null, Ev[]>();
  for (const e of list) sp.set(e.speaker, [...(sp.get(e.speaker) ?? []), e]);
  const ord = [...sp.entries()].sort((a, b) => (a[0] === null ? 1 : b[0] === null ? -1 : rowsOf(b[1]).length - rowsOf(a[1]).length || a[0] - b[0]));
  const gid = (s: number | null) => `${idp}${s ?? 'none'}`;
  const label = (s: number | null) => (s === null ? noneHtml() : whoHtml(ctx, s));
  const index = ord.length > INDEX_MIN ? groupIndex(ctx, ord.map(([s, l]) => ({ id: gid(s), label: label(s), count: rowsOf(l).length }))) : '';
  return index + `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` + ord.map(([s, l]) => group(label(s), eventList(ctx, l, { when: true }), { id: gid(s), count: rowsOf(l).length, level: 2, open: false })).join('');
}

/** A month's farbrengens, each day (or named occasion) a closed group, in the list's order. */
function byDay(ctx: SiteCtx, list: Ev[]): string {
  const days = new Map<string, Ev[]>();
  for (const e of list) days.set(e.days[0] ?? '', [...(days.get(e.days[0] ?? '') ?? []), e]);
  const label = (d: string) => (d ? calHtml(ctx, d) : pair('No day given', 'ללא יום'));
  const id = (d: string) => `d-${d ? d.slice(4).replace(/[^a-z0-9-]/g, '-') : 'none'}`;
  const index = days.size > INDEX_MIN ? groupIndex(ctx, [...days].map(([d, l]) => ({ id: id(d), label: label(d), count: rowsOf(l).length }))) : '';
  return `${index}<p class="ms-secs-bar">${secAllButton(ctx)}</p>${[...days].map(([d, l]) => group(label(d), eventList(ctx, l, { who: true }), { id: id(d), count: rowsOf(l).length, level: 2, open: false })).join('')}`;
}

/**
 * `/year/<yyyy>/<MM>/` of a split year: one month's farbrengens, a list by day. `/year/none/<MM>/`: those with no year, by day, then speaker; `/year/none/other/` those with no month either:
 * first those for a named day (a Shabbos, a parsha), then those with no occasion at all (`#n-none`, what `/days/other/` links
 * for its farbrengens with neither an occasion nor a year), by speaker.
 */
function yearMonthPage(ctx: SiteCtx, y: number | null, m: string): string {
  const evs = byMonth(eventsByYear(ctx).get(y) ?? []).get(m) ?? [];
  const list = evs.slice().sort((a, b) => (a.days[0] ?? '').localeCompare(b.days[0] ?? '') || (a.speaker ?? 1e9) - (b.speaker ?? 1e9));
  const title = m !== '—' ? `${yearHtml(y)} · ${calHtml(ctx, `cal:${m}`)}` : y === null ? pair('No year or month given', 'ללא שנה וחודש') : `${yearHtml(y)} · ${pair('no month given', 'ללא חודש')}`;
  const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs), true)}`;
  // One year's month has hardly two farbrengens of a speaker: a list by day, not a group for each speaker.
  if (y !== null) return `${pageHead(ctx, title, sub)}${NOTE()}<section class="fb-yr-block">${list.length > 60 ? byDay(ctx, list) : eventList(ctx, list, { who: true, when: true })}</section>`;
  if (m !== '—') return `${pageHead(ctx, title, sub)}${NOTE()}${bySpeaker(ctx, list, 'sp-')}`;
  const named = list.filter((e) => e.cal.length > 0);
  const none = list.filter((e) => e.cal.length === 0);
  const sec = (id: string, h: string, l: Ev[], idp: string) => (l.length ? `<section class="fb-month" id="${id}"><h2>${h} <span class="ms-n">${num(rowsOf(l).length)}</span></h2>${bySpeaker(ctx, l, idp)}</section>` : '');
  return `${pageHead(ctx, title, sub)}${NOTE()}${sec('n-named', pair('For a named day', 'לכבוד יום מיוחד'), named, 'nd-')}${sec('n-none', pair('No occasion given', 'ללא מועד'), none, 'sp-')}`;
}

export default year;
