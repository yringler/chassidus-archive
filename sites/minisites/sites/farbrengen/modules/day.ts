/**
 * farbrengen `site:day` (farbrengen.md, "Replan 2026-12" §3):
 *  - `/day/<MM-DD>/`: one date across the years and speakers. Years newest first, each year's
 *    farbrengens as rows at the table; the latest long one is ready to play. The top of the page
 *    (date, the latest farbrengen, the last few years) is `data-ms-today-content`, which the home
 *    page's "coming date" box pulls in through today.json. Below it the earlier years as a year
 *    grid and closed decade groups; a date of more than 400 recordings (`LIST_MAX`) links decade
 *    pages instead.
 *  - `/day/<MM-DD>/<decade>/` (`5770s`, `none`): one decade of such a date, each year a closed group; a decade
 *    itself over 400 recordings links a page per year instead.
 *  - `/day/<MM-DD>/<decade>/<year>/`: one year of such a decade.
 *  - `/days/` (no var): the month grid, one line per month: its dates as chips, the month name
 *    linking `/month/<MM>/`; a last line to `/days/other/`.
 *  - `/month/<MM>/`: the month's dates, then the farbrengens the source dates by the month only.
 *  - `/days/other/` (no var, `params.view` "other"): farbrengens for a named day that is no date
 *    (Shabbos Mevarchim …), one heading each, then those with no occasion at all, by year.
 * params:
 *   recent?: 6   years shown open in the "coming date" part of a day page (site.json: 1)
 *   view?: "other"  the `/days/other/` page
 */
import type { Bilingual, Sid } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, MONTH_ORDER, numParam, secAllButton, type Params } from '../../../framework/modules/util';
import { byDecade, byYearDesc, calHtml, calOrder, calText, datesNote, dayDecadeHref, dayHref, dayKey, dayYearHref, decadeDoors, decades, decadeHtml, decadeText, durHtml, eventHref, eventList, events, eventsByDay, evening, groupIndex, heYear, monthHref, niggunimStrip, NO_YEAR, NONE_OTHER, otherHref, overMax, pair, partsHtml, recStats, rowsOf, single, splitNone, whoHtml, yearDoors, yearGroups, yearHtml, type Ev } from './_lib';

const MONTH_RE = /^cal:\d\d$/;
const DAY_RE = /^cal:\d\d-\d\d$/;

function statsLine(ctx: SiteCtx, evs: Ev[]): string {
  const rows = rowsOf(evs);
  const years = new Set(evs.map((e) => e.year).filter((y) => y !== null)).size;
  const sp = new Set(evs.map((e) => e.speaker).filter((s) => s !== null)).size;
  const parts = [
    `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')}`,
    recStats(rows),
    years ? `${num(years)} ${years === 1 ? pair('year', 'שנה') : pair('years', 'שנים')}` : '',
    sp ? `${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}` : '',
  ].filter(Boolean);
  return `<span class="fb-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
}

function yearBlocks(ctx: SiteCtx, ys: [number | null, Ev[]][], at: string | null, lv = 3): string {
  return ys.map(([y, evs]) => {
    const sp = new Set(evs.map((e) => e.speaker).filter((s) => s !== null)).size;
    const who = sp ? `${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}` : '';
    return `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)} <span class="fb-yr-who">${who}</span></h${lv}>${eventList(ctx, evs, { who: true, at })}</section>`;
  }).join('');
}

/**
 * The years after the first `recent`: a year grid (C5) over every year, each cell linking to its
 * block, then the earlier years in closed decade groups (`y-5730s`, C2). Few earlier farbrengens
 * (12 or less) stay one list.
 */
function earlier(ctx: SiteCtx, ys: [number | null, Ev[]][], recent: number, at: string | null): string {
  const old = ys.slice(recent);
  if (!old.length) return '';
  const h2 = `<h2>${pair('Earlier years', 'שנים קודמות')}</h2>`;
  if (old.flatMap((y) => y[1]).length <= 12) return `<section class="fb-earlier">${h2}${eventList(ctx, old.flatMap((y) => y[1]), { who: true, year: true, at })}</section>`;
  return `<section class="fb-earlier">${h2}${decades(ctx, old, (yrs, lv) => yearBlocks(ctx, yrs, at, lv), ys)}</section>`;
}

interface DayData { kind: 'day'; sid: Sid }
interface DecData { kind: 'dec'; sid: Sid; dec: string }
interface YearData { kind: 'year'; sid: Sid; dec: string; y: number | null }
interface MonthData { kind: 'month'; mm: string }

/** Events of a month with no day (`/month/<MM>/`). */
function monthOnly(ctx: SiteCtx): Map<string, Ev[]> {
  return ctx.cache('fb:monthonly', () => {
    const m = new Map<string, Ev[]>();
    for (const e of events(ctx)) if (!e.days.length && e.month) m.set(e.month, [...(m.get(e.month) ?? []), e]);
    return m;
  });
}

/** Events with neither a day nor a month (`/days/other/`). */
function otherEvents(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:other', () => events(ctx).filter((e) => !e.days.length && !e.month));
}

function monthsWith(ctx: SiteCtx): string[] {
  const byDay = eventsByDay(ctx);
  const mo = monthOnly(ctx);
  return MONTH_ORDER.filter((mm) => mo.has(mm) || [...byDay.keys()].some((s) => s.slice(4, 6) === mm));
}

function dayChips(ctx: SiteCtx, ds: [Sid, Ev[]][]): string {
  return ds.map(([s, evs]) => {
    const h = dayHref(ctx, s);
    const n = rowsOf(evs).length;
    const inner = `<span class="fb-d-t">${calHtml(ctx, s)}</span><span class="fb-d-n">${num(evs.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(n)} ${pair('rec.', 'הקל׳')}</span></span>`;
    return `<li class="${n >= 50 ? 'fb-big' : ''}" data-d="${esc(dayKey(s))}">${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
  }).join('');
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (route.path.includes(':mm')) {
      return monthsWith(ctx).map((mm) => {
        const [en, he] = calText(ctx, `cal:${mm}`);
        return { path: route.path.replace(':mm', mm), vars: { mm }, title: { en, he } satisfies Bilingual, data: { kind: 'month', mm } satisfies MonthData };
      });
    }
    if (!route.path.includes(':cal')) {
      const other = p['view'] === 'other';
      return [{ path: route.path, vars: {}, title: route.title ?? (other ? { en: 'Other occasions', he: 'מועדים אחרים' } : { en: 'Dates', he: 'תאריכים' }) }];
    }
    const byDay = [...eventsByDay(ctx).entries()];
    if (route.path.includes(':year')) {
      // Only the decades over 400 recordings have year pages.
      return byDay.filter(([, evs]) => overMax(evs)).flatMap(([sid, evs]) => byDecade(evs).filter(([, l]) => overMax(l)).flatMap(([dec, l]) => byYearDesc(l).map(([y]) => {
        const [en, he] = calText(ctx, sid);
        const key = y === null ? NO_YEAR : String(y);
        return { path: route.path.replace(':cal', dayKey(sid)).replace(':decade', dec).replace(':year', key), vars: { cal: dayKey(sid), decade: dec, year: key }, title: { en: `${en} · ${y ?? 'no year'}`, he: `${he} · ${y === null ? 'ללא שנה' : heYear(y)}` } satisfies Bilingual, data: { kind: 'year', sid, dec, y } satisfies YearData };
      })));
    }
    if (route.path.includes(':decade')) {
      // Only the dates over 400 recordings have decade pages.
      return byDay.filter(([, evs]) => overMax(evs)).flatMap(([sid, evs]) => byDecade(evs).map(([dec]) => {
        const [en, he] = calText(ctx, sid);
        const [de, dh] = decadeText(dec);
        return { path: route.path.replace(':cal', dayKey(sid)).replace(':decade', dec), vars: { cal: dayKey(sid), decade: dec }, title: { en: `${en} · ${de}`, he: `${he} · ${dh}` } satisfies Bilingual, data: { kind: 'dec', sid, dec } satisfies DecData };
      }));
    }
    return byDay.map(([sid]) => {
      const [en, he] = calText(ctx, sid);
      return { path: route.path.replace(':cal', dayKey(sid)), vars: { cal: dayKey(sid) }, title: { en, he } satisfies Bilingual, data: { kind: 'day', sid } satisfies DayData };
    });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const d = page.data as DayData | DecData | YearData | MonthData | undefined;
    if (d === undefined) return p['view'] === 'other' ? other(ctx, page.title) : calendar(ctx, page.title);
    if (d.kind === 'month') return month(ctx, d.mm);
    if (d.kind === 'dec') return decadePage(ctx, d.sid, d.dec);
    if (d.kind === 'year') return yearPage(ctx, d.sid, d.dec, d.y);
    const sid = d.sid;
    const evs = eventsByDay(ctx).get(sid) ?? [];
    const ys = byYearDesc(evs);
    const recent = numParam(p, 'recent', 6);
    const cand = [...evs].filter((e) => e.speaker !== null && e.rows.some((r) => r.play || r.link)).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.secs - a.secs);
    // The latest farbrengen of an hour or more, else the latest of any length.
    const latest = cand.find((e) => e.secs >= 3600) ?? cand[0];
    const latestHtml = latest
      ? `<section class="fb-latest${single(latest) ? ' fb-latest-1' : ''}"><h2>${pair('The latest:', 'האחרונה:')} ${whoHtml(ctx, latest.speaker)} ${yearHtml(latest.year)} <span class="fb-meta">${partsHtml(latest.rows.length)}${latest.secs ? ` · ${durHtml(latest.secs)}` : ''}</span></h2>${evening(ctx, latest, false)}${(() => { const h = eventHref(ctx, latest); return h ? `<p class="fb-more"><a href="${esc(h)}">${pair('Open this farbrengen', 'לדף ההתוועדות')} →</a></p>` : ''; })()}</section>`
      : '';
    const head = pageHead(ctx, `${pair('For', 'לכבוד')} ${calHtml(ctx, sid)}`, statsLine(ctx, evs));
    // A one-recording "latest" is a row of its own above: its year links to that row.
    const at = latest && single(latest) ? latest.key : null;
    const top = `<div class="fb-day-top" data-ms-today-content>${head}${latestHtml}${yearBlocks(ctx, ys.slice(0, recent), at)}</div>`;
    // Over 400 recordings: the decades are pages of their own (owner decision 2).
    const rest = overMax(evs) ? decadeDoors(ctx, evs, (dec) => dayDecadeHref(ctx, sid, dec), (y) => dayYearHref(ctx, sid, y)) : earlier(ctx, ys, recent, at);
    const all = [...eventsByDay(ctx).keys()];
    const i = all.indexOf(sid);
    const nb = (s: Sid | undefined) => {
      if (!s) return null;
      const h = dayHref(ctx, s);
      return h ? { href: h, label: calHtml(ctx, s) } : null;
    };
    return `${top}${rest}${datesNote()}${niggunimStrip()}${prevNext(ctx, nb(all[i - 1]), nb(all[i + 1]))}`;
  },
};

/** `/day/<MM-DD>/<decade>/`: one decade of a date over 400 recordings, each year a closed group (or a page, over 400). */
function decadePage(ctx: SiteCtx, sid: Sid, dec: string): string {
  const all = eventsByDay(ctx).get(sid) ?? [];
  const decs = byDecade(all);
  const evs = decs.find(([k]) => k === dec)?.[1] ?? [];
  const head = pageHead(ctx, `${pair('For', 'לכבוד')} ${calHtml(ctx, sid)} · ${decadeHtml(dec)}`, statsLine(ctx, evs));
  const up = dayHref(ctx, sid);
  const upHtml = up ? `<p class="fb-more"><a href="${esc(up)}">${pair('Every decade of this date', 'כל העשורים של יום זה')} →</a></p>` : '';
  // Older decade first on the left (prev), newer on the right (next).
  const i = decs.findIndex(([k]) => k === dec);
  const nb = (j: number) => {
    const k = decs[j]?.[0];
    if (k === undefined) return null;
    const h = dayDecadeHref(ctx, sid, k);
    return h ? { href: h, label: decadeHtml(k) } : null;
  };
  const body = overMax(evs) ? yearDoors(ctx, evs, (y) => dayYearHref(ctx, sid, y)) : yearGroups(ctx, evs, { who: true });
  return `${head}${body}${upHtml}${datesNote()}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
}

/** `/day/<MM-DD>/<decade>/<year>/`: one year of a date's decade that is over 400 recordings. */
function yearPage(ctx: SiteCtx, sid: Sid, dec: string, y: number | null): string {
  const ys = byYearDesc(byDecade(eventsByDay(ctx).get(sid) ?? []).find(([k]) => k === dec)?.[1] ?? []);
  const i = ys.findIndex(([k]) => k === y);
  const evs = ys[i]?.[1] ?? [];
  const up = dayDecadeHref(ctx, sid, dec);
  const upHtml = up ? `<p class="fb-more"><a href="${esc(up)}">${pair('Every year of this decade', 'כל השנים בעשור זה')} →</a></p>` : '';
  const nb = (j: number) => {
    const k = ys[j]?.[0];
    if (k === undefined) return null;
    const h = dayYearHref(ctx, sid, k);
    return h ? { href: h, label: yearHtml(k) } : null;
  };
  return `${pageHead(ctx, `${pair('For', 'לכבוד')} ${calHtml(ctx, sid)} · ${yearHtml(y)}`, statsLine(ctx, evs))}${eventList(ctx, evs, { who: true })}${upHtml}${datesNote()}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
}

/** `/days/`: one line per month (a `data-grid` index): its dates as chips, the month name linking its page. */
function calendar(ctx: SiteCtx, title: Bilingual): string {
  const byDay = eventsByDay(ctx);
  const mo = monthOnly(ctx);
  const lines = monthsWith(ctx).map((mm) => {
    const ds = [...byDay.entries()].filter(([s]) => s.slice(4, 6) === mm);
    const mh = monthHref(ctx, mm);
    const m = mo.get(mm) ?? [];
    const label = mh ? `<a href="${esc(mh)}">${calHtml(ctx, `cal:${mm}`)}</a>` : calHtml(ctx, `cal:${mm}`);
    const monthOnlyChip = m.length && mh ? `<li class="fb-mo"><a href="${esc(`${mh}#m-only`)}"><span class="fb-d-t">${pair('month only', 'החודש בלבד')}</span><span class="fb-d-n">${num(m.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(rowsOf(m).length)} ${pair('rec.', 'הקל׳')}</span></span></a></li>` : '';
    return `<li id="m-${mm}"><span class="ms-grid-m fb-mg-m">${label}</span><ul class="fb-days fb-mg-days">${dayChips(ctx, ds)}${monthOnlyChip}</ul></li>`;
  }).join('');
  const oth = otherEvents(ctx);
  const oh = otherHref(ctx);
  const otherLine = oth.length && oh ? `<li id="m-other"><span class="ms-grid-m fb-mg-m"><a href="${esc(oh)}">${pair('Other occasions', 'מועדים אחרים')}</a></span><ul class="fb-days fb-mg-days"><li><a href="${esc(oh)}"><span class="fb-d-t">${pair('named days, no date', 'ימים מיוחדים, בלי תאריך')}</span><span class="fb-d-n">${num(oth.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(rowsOf(oth).length)} ${pair('rec.', 'הקל׳')}</span></span></a></li></ul></li>` : '';
  const grid = `<nav class="ms-grid fb-mgrid" data-sec-index data-grid="months" aria-label="By month" data-he-label="לפי חודש"><ol class="ms-grid-months">${lines}${otherLine}</ol></nav>`;
  return `${pageHead(ctx, ctx.b(title), `${num(byDay.size)} ${pair('dates', 'תאריכים')} · ${recStats(rowsOf(events(ctx)))}`)}${datesNote()}${grid}`;
}

/** `/month/<MM>/`: the month's dates (chips), then its farbrengens dated by month only, by year. */
function month(ctx: SiteCtx, mm: string): string {
  const ds = [...eventsByDay(ctx).entries()].filter(([s]) => s.slice(4, 6) === mm);
  const m = monthOnly(ctx).get(mm) ?? [];
  const all = [...ds.flatMap(([, e]) => e), ...m];
  const uniq = [...new Set(all)];
  const head = pageHead(ctx, calHtml(ctx, `cal:${mm}`), statsLine(ctx, uniq));
  const chips = ds.length ? `<section class="fb-month"><h2>${pair('Dates', 'תאריכים')}</h2><ul class="fb-days">${dayChips(ctx, ds)}</ul></section>` : '';
  const only = m.length
    ? `<section class="fb-month" id="m-only"><h2>${pair('Dated by month only', 'מתוארכות לפי חודש בלבד')} <span class="ms-n">${num(rowsOf(m).length)}</span></h2>${m.length > 12 ? decades(ctx, byYearDesc(m), (yrs, lv) => yrs.map(([y, l]) => `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)}</h${lv}>${eventList(ctx, l, { who: true })}</section>`).join('')) : eventList(ctx, m, { who: true, year: true })}</section>`
    : '';
  const ms = MONTH_ORDER.filter((x) => monthsWith(ctx).includes(x));
  const i = ms.indexOf(mm);
  const nb = (x: string | undefined) => {
    if (!x) return null;
    const h = monthHref(ctx, x);
    return h ? { href: h, label: calHtml(ctx, `cal:${x}`) } : null;
  };
  return `${head}${chips}${only}${datesNote()}${prevNext(ctx, nb(ms[i - 1]), nb(ms[i + 1]))}`;
}

/** `/days/other/`: named days that are no date, a heading each, then the farbrengens with no occasion, by year. */
function other(ctx: SiteCtx, title: Bilingual): string {
  const evs = otherEvents(ctx);
  const named = new Map<Sid, Ev[]>();
  const none: Ev[] = [];
  for (const e of evs) {
    const s = e.cal.find((c) => !MONTH_RE.test(c) && !DAY_RE.test(c));
    if (s) named.set(s, [...(named.get(s) ?? []), e]);
    else none.push(e);
  }
  const ns = [...named.entries()].sort((a, b) => calOrder(a[0]) - calOrder(b[0]) || rowsOf(b[1]).length - rowsOf(a[1]).length || a[0].localeCompare(b[0]));
  const closed = ns.length > 3;
  const nId = (s: Sid) => `n-${s.slice(4).replace(/[^a-z0-9-]/g, '-')}`;
  const index = closed ? groupIndex(ctx, ns.map(([s, list]) => ({ id: nId(s), label: calHtml(ctx, s), count: rowsOf(list).length }))) : '';
  const namedHtml = ns.map(([s, list]) => {
    const body = eventList(ctx, list, { who: true, year: true });
    return closed ? group(calHtml(ctx, s), body, { id: nId(s), count: rowsOf(list).length, level: 2, open: false }) : `<section class="fb-month"><h2>${calHtml(ctx, s)}</h2>${body}</section>`;
  }).join('');
  // With `/year/none/` split (2026-12-26), those with no year either are its `other` page's `#n-none` section: one line here.
  const noYear = splitNone(ctx) ? none.filter((e) => e.year === null) : [];
  const noYearHref = noYear.length ? ctx.href('site:year', () => true, { year: NO_YEAR, month: NONE_OTHER }) : null;
  const listed = noYearHref ? none.filter((e) => e.year !== null) : none;
  const noYearLine = noYearHref
    ? `<ul class="fb-days fb-decs"><li><a href="${esc(`${noYearHref}#n-none`)}"><span class="fb-d-t">${pair('Year unknown', 'שנה לא ידועה')}</span><span class="fb-d-n">${num(noYear.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(rowsOf(noYear).length)} ${pair('rec.', 'הקל׳')}</span></span></a></li></ul>`
    : '';
  const noneHtml = none.length
    ? `<section class="fb-month" id="n-none"><h2>${pair('No occasion given', 'ללא מועד')} <span class="ms-n">${num(rowsOf(none).length)}</span></h2>${listed.length > 12 ? decades(ctx, byYearDesc(listed), (yrs, lv) => yrs.map(([y, l]) => `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)}</h${lv}>${eventList(ctx, l, { who: true })}</section>`).join('')) : eventList(ctx, listed, { who: true, year: true })}${noYearLine}</section>`
    : '';
  const bar = closed ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '';
  return `${pageHead(ctx, ctx.b(title), statsLine(ctx, evs))}<p class="fb-intro">${pair('Farbrengens the source gives no calendar date for: held for a named day (a Shabbos, a parsha), or with no occasion at all.', 'התוועדויות שהמקור אינו נותן להן תאריך: לכבוד יום מיוחד (שבת, פרשה), או בלי מועד כלל.')}</p>${index}${bar}${namedHtml}${noneHtml}${datesNote()}`;
}

export default day;
