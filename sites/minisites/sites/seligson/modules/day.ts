/**
 * seligson's day page, `/day/:cal/` (`MM-DD`): the page `/seligson/today` leads to (site.json
 * `today`), so there is one for every day of the luach, not only days with stories.
 * - the date, the day's name in the data (`Subject.cal_kind` `named_date`) and the luach's named
 *   days (LuachDay.events, `_lib/events`);
 * - the stories filed under the day (`cal` holds the day sid), each recording once;
 * - the named periods the day is in (`DayCopy.named`: Bein HaMetzarim …) that have stories;
 * - a day with no story: the month's own stories (`cal:MM`) and the next days that have some;
 * - the subjects of Rabbi Seligson's index on this day; prev / next day with stories.
 * The block the home page's today box imports is `[data-ms-today-content]`.
 */
import type { Sid } from '@tlt/data/types';
import { esc, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import { group, monthName, siblings } from '../../../framework/modules/util';
import { dayEvents } from '../../_lib/events';
import { calLabel, classGroups, dayLabel, dayOrder, dayParts, dayPath, daysWithRows, listHtml, monthPath, order, partHead, playAll, sidRows, stats, subjectPath, subjects, t2 } from './lib';

interface DayData { sid: Sid }

function luachDay(ctx: SiteCtx, sid: Sid) {
  const first = ctx.days.find((d) => d.cal === sid);
  if (!first) return { day: undefined, named: [] as Sid[] };
  const idx = ctx.cache('z:luachIdx', () => new Map(ctx.model.luach.days.map((d) => [d.d, d])));
  return { day: idx.get(first.d), named: first.named };
}

/** The next days with stories after `sid` in the year (wrapping to Tishrei). */
function nextDays(ctx: SiteCtx, sid: Sid, n: number): Sid[] {
  const all = daysWithRows(ctx);
  const after = all.filter((d) => dayOrder(d) > dayOrder(sid));
  return [...after, ...all.filter((d) => dayOrder(d) <= dayOrder(sid))].slice(0, n);
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) throw new Error('seligson site:day: the path needs :cal');
    const sids = new Set<Sid>([...ctx.days.map((d) => d.cal), ...daysWithRows(ctx), ...daysWithRows(ctx, 'c')]);
    const home: Crumb = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    const year: Crumb = { href: `${ctx.base}/year/`, label: t2('Through the year', 'במשך השנה') };
    return [...sids].filter((s) => /^cal:\d\d-\d\d$/.test(s)).sort((a, b) => dayOrder(a) - dayOrder(b)).map((sid) => {
      const mm = sid.slice(4, 6);
      const p = dayParts(ctx, sid);
      const monthHas = [...daysWithRows(ctx), ...daysWithRows(ctx, 'c')].some((d) => d.slice(4, 6) === mm) || sidRows(ctx, `cal:${mm}`).length > 0 || sidRows(ctx, `cal:${mm}`, 'c').length > 0;
      return {
        path: route.path.replace(':cal', sid.slice(4)),
        vars: { cal: sid.slice(4) },
        title: p.name ? { en: `${p.date.en} · ${p.name.en}`, he: `${p.date.he} · ${p.name.he}` } : p.date,
        data: { sid } satisfies DayData,
        trail: [home, year, ...(monthHas ? [{ href: monthPath(ctx, mm), label: ctx.b(monthName(ctx, mm)) }] : [])],
        crumb: ctx.b(p.date),
      };
    });
  },
  render(page, _route, ctx) {
    const { sid } = page.data as DayData;
    const mm = sid.slice(4, 6);
    const rows = order(sidRows(ctx, sid));
    const { day: ld, named } = luachDay(ctx, sid);
    const ev = dayEvents(ld).map((e) => ctx.b(e)).join(' · ');
    const cls = order(sidRows(ctx, sid, 'c'));
    const head = `<header class="ms-pagehead"><h1>${dayLabel(ctx, sid)}</h1>${ev ? `<p class="zk-events">${ev}</p>` : ''}<p class="ms-sub">${stats(ctx, [...rows, ...cls])}</p></header>`;
    const parts: string[] = [head, partHead(ctx, 'z', rows.length, 'stories')];
    if (rows.length) parts.push(`${playAll(ctx, rows)}${listHtml(ctx, rows)}`);
    else {
      parts.push(`<p class="zk-none">${t2('No story is filed under this day.', 'אין סיפור שמתויק תחת יום זה.')}</p>`);
      const own = order(sidRows(ctx, `cal:${mm}`));
      // Closed, so an empty day stays one screen: the month's own stories and the next days.
      if (own.length) parts.push(group(`${t2('This month as a whole', 'החודש כולו')}: ${ctx.b(monthName(ctx, mm))}`, `<p class="ms-sec-links"><a href="${esc(monthPath(ctx, mm))}">${t2('The month’s page', 'דף החודש')} <span class="ms-arr" aria-hidden="true">→</span></a></p>${listHtml(ctx, own)}`, { count: own.length, open: false, level: 3, id: 'month' }));
      const next = nextDays(ctx, sid, 3);
      if (next.length) parts.push(`<h3>${t2('Coming up', 'בקרוב')}</h3><ul class="zk-next">${next.map((d) => `<li><a href="${esc(dayPath(ctx, d))}">${calLabel(ctx, d)}</a> <span class="ms-n">${sidRows(ctx, d).length}</span></li>`).join('')}</ul>`);
    }
    for (const n of named) {
      const rs = order(sidRows(ctx, n));
      if (rs.length) parts.push(group(`${t2('In the season of', 'בתקופת')} ${ctx.subjectHtml(n)}`, listHtml(ctx, rs), { count: rs.length, open: false, level: 3, id: `s-${n.slice(4)}` }));
    }
    if (cls.length) {
      parts.push(partHead(ctx, 'c', cls.length, 'classes'));
      // One kind of class (most days: the day's Hayom Yom) is named in a line; two or more get subheadings.
      const gs = classGroups(ctx, cls);
      for (const g of gs) parts.push(`<${gs.length > 1 ? 'h3' : 'p'} class="ms-subhead">${g.label} <span class="ms-n">${g.rows.length}</span></${gs.length > 1 ? 'h3' : 'p'}>${listHtml(ctx, g.rows)}`);
    }
    const subs = subjects(ctx).filter((s) => s.cal.includes(sid));
    const idx = subs.length
      ? `<nav class="zk-subjects" aria-label="Rabbi Seligson's index"><p class="zk-subjects-h">${t2('In Rabbi Seligson’s index', 'במפתח של הרב זליגסון')}</p><ul>${subs.map((s) => `<li><a href="${esc(subjectPath(ctx, s))}" dir="auto">${esc(s.name)}</a> <span class="ms-n">${s.refs.length}</span></li>`).join('')}</ul></nav>`
      : '';
    const all = daysWithRows(ctx);
    const prev = [...all].reverse().find((d) => dayOrder(d) < dayOrder(sid)) ?? all[all.length - 1];
    const next = all.find((d) => dayOrder(d) > dayOrder(sid)) ?? all[0];
    const link = (d: Sid | undefined) => (d && d !== sid ? { href: dayPath(ctx, d), label: calLabel(ctx, d) } : null);
    const sibs = siblings(ctx, { label: 'Days with stories', prev: link(prev), next: link(next) });
    return `<div class="zk-day" data-ms-today-content data-ms-queue data-ms-filterable>${parts.join('')}</div>${idx}${sibs}`;
  },
};
export default day;
