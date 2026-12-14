/**
 * farbrengen `site:day`:
 *  - `/day/<MM-DD>/`: one date across the years and speakers (farbrengen.md). Years newest first,
 *    each year's farbrengens as rows at the table; the latest long one is ready to play. The top
 *    of the page (date, the latest farbrengen, the last few years) is `data-ms-today-content`,
 *    which the home page's "coming date" box pulls in through today.json.
 *  - `/days/` (no var): the calendar of dates by month, with the farbrengens dated by month only.
 * params:
 *   recent?: 6   years shown open in the "coming date" part of a day page (site.json: 1); the
 *                rest are a year grid and closed decade groups
 */
import type { Bilingual, Sid } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { MONTH_ORDER, numParam, type Params } from '../../../framework/modules/util';
import { calHtml, decades, calText, datesNote, dayHref, dayKey, durHtml, eventHref, eventList, events, eventsByDay, evening, niggunimStrip, pair, partsHtml, rowsOf, whoHtml, yearHtml, recStats, type Ev } from './_lib';

function byYear(evs: Ev[]): [number | null, Ev[]][] {
  const m = new Map<number | null, Ev[]>();
  for (const e of evs) m.set(e.year, [...(m.get(e.year) ?? []), e]);
  return [...m.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1));
}

function statsLine(ctx: SiteCtx, evs: Ev[]): string {
  const rows = rowsOf(evs);
  const years = new Set(evs.map((e) => e.year).filter((y) => y !== null)).size;
  const sp = new Set(evs.map((e) => e.speaker).filter((s) => s !== null)).size;
  const parts = [
    `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')}`,
    recStats(rows),
    `${num(years)} ${years === 1 ? pair('year', 'שנה') : pair('years', 'שנים')}`,
    sp ? `${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}` : '',
  ].filter(Boolean);
  return `<span class="fb-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
}

function yearBlocks(ctx: SiteCtx, ys: [number | null, Ev[]][], lv = 3): string {
  return ys.map(([y, evs]) => {
    const sp = new Set(evs.map((e) => e.speaker).filter((s) => s !== null)).size;
    const who = sp ? `${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}` : '';
    return `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)} <span class="fb-yr-who">${who}</span></h${lv}>${eventList(ctx, evs, { who: true })}</section>`;
  }).join('');
}

/**
 * The years after the first `recent`: a year grid (C5) over every year, each cell linking to its
 * block, then the earlier years in closed decade groups (`y-5730s`, C2), so a date with forty years
 * of farbrengens opens at about two screens. Few earlier years (8 or less) stay as plain blocks.
 */
function earlier(ctx: SiteCtx, ys: [number | null, Ev[]][], recent: number): string {
  const old = ys.slice(recent);
  if (!old.length) return '';
  const h2 = `<h2>${pair('Earlier years', 'שנים קודמות')}</h2>`;
  // Few earlier farbrengens: one list with the year on each row (a heading per year would hold one row each).
  if (old.flatMap((y) => y[1]).length <= 12) return `<section class="fb-earlier">${h2}${eventList(ctx, old.flatMap((y) => y[1]), { who: true, year: true })}</section>`;
  return `<section class="fb-earlier">${h2}${decades(ctx, old, (yrs, lv) => yearBlocks(ctx, yrs, lv), ys)}</section>`;
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Dates', he: 'תאריכים' } }];
    return [...eventsByDay(ctx).keys()].map((sid) => {
      const [en, he] = calText(ctx, sid);
      return { path: route.path.replace(':cal', dayKey(sid)), vars: { cal: dayKey(sid) }, title: { en, he } satisfies Bilingual, data: sid };
    });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (page.data === undefined) return calendar(ctx, page.title);
    const sid = page.data as Sid;
    const evs = eventsByDay(ctx).get(sid) ?? [];
    const ys = byYear(evs);
    const recent = numParam(p, 'recent', 6);
    const cand = [...evs].filter((e) => e.speaker !== null && e.rows.some((r) => r.play || r.link)).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.secs - a.secs);
    // The latest farbrengen of an hour or more, else the latest of any length.
    const latest = cand.find((e) => e.secs >= 3600) ?? cand[0];
    const latestHtml = latest
      ? `<section class="fb-latest"><h2>${pair('The latest:', 'האחרונה:')} ${whoHtml(ctx, latest.speaker)} ${yearHtml(latest.year)} <span class="fb-meta">${partsHtml(latest.rows.length)}${latest.secs ? ` · ${durHtml(latest.secs)}` : ''}</span></h2>${evening(ctx, latest, false)}${(() => { const h = eventHref(ctx, latest.key); return h ? `<p class="fb-more"><a href="${esc(h)}">${pair('Open this farbrengen', 'לדף ההתוועדות')} →</a></p>` : ''; })()}</section>`
      : '';
    const head = pageHead(ctx, `${pair('For', 'לכבוד')} ${calHtml(ctx, sid)}`, statsLine(ctx, evs));
    const top = `<div class="fb-day-top" data-ms-today-content>${head}${latestHtml}${yearBlocks(ctx, ys.slice(0, recent))}</div>`;
    const rest = earlier(ctx, ys, recent);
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

/** `/days/`: every month, its dates with counts, and the farbrengens the source dates by month only. */
function calendar(ctx: SiteCtx, title: Bilingual): string {
  const byDay = eventsByDay(ctx);
  const monthOnly = events(ctx).filter((e) => !e.days.length);
  const months = MONTH_ORDER.map((mm) => {
    const ds = [...byDay.entries()].filter(([s]) => s.slice(4, 6) === mm);
    const mo = monthOnly.filter((e) => e.month === mm);
    if (!ds.length && !mo.length) return '';
    const chips = ds.map(([s, evs]) => {
      const h = dayHref(ctx, s);
      const n = rowsOf(evs).length;
      const inner = `<span class="fb-d-t">${calHtml(ctx, s)}</span><span class="fb-d-n">${num(evs.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(n)} ${pair('rec.', 'הקל׳')}</span></span>`;
      return `<li class="${n >= 50 ? 'fb-big' : ''}">${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
    }).join('');
    const moHtml = mo.length ? `<details class="fb-monthonly"><summary>${pair('Dated by month only', 'מתוארכות לפי חודש בלבד')} <span class="ms-n">${num(mo.length)}</span></summary>${eventList(ctx, mo, { who: true, year: true })}</details>` : '';
    return `<section class="fb-month" id="m-${mm}"><h2>${calHtml(ctx, `cal:${mm}`)}</h2>${chips ? `<ul class="fb-days">${chips}</ul>` : ''}${moHtml}</section>`;
  }).join('');
  const undated = events(ctx).filter((e) => !e.days.length && !e.month);
  const undatedHtml = undated.length ? `<section class="fb-month"><h2>${pair('Other dates', 'מועדים אחרים')}</h2>${eventList(ctx, undated, { who: true, when: true, year: true })}</section>` : '';
  const total = events(ctx);
  return `${pageHead(ctx, ctx.b(title), `${num(byDay.size)} ${pair('dates', 'תאריכים')} · ${recStats(rowsOf(total))}`)}${datesNote()}<div class="fb-months">${months}</div>${undatedHtml}`;
}

export default day;
