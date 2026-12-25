/**
 * Through the year: the rows that carry a `cal` sid (the day or occasion a class is for).
 *   `/moadim/`        by month (a day's month is its subject parent; a month sid is the month itself;
 *                     the named Shabbosos have no parent and come last), each day with its count
 *   `/moadim/:cal/`   one day: its classes, Yiddish and Hebrew side by side (rows with no language
 *                     below them), by course or chasidut.net series; the day's farbrengens last in
 *                     each column, each linking to its place on `/farbrengens/`
 * A row on two days is on both pages.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { calOrder, MONTH_ORDER, monthHtml } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { columnsHtml, SEP, langsLine } from './lib';

export interface Day { sid: string; key: string; month: string | null; rows: RecordingDetail[] }

export function days(ctx: SiteCtx): Day[] {
  return ctx.cache('gp:days', () => {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) for (const c of r.cal) by.set(c, [...(by.get(c) ?? []), r]);
    const out: Day[] = [];
    for (const [sid, rows] of by) {
      const s = ctx.subject(sid);
      const parent = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
      // A month subject is its own month; a day's month is its parent.
      const mm = parent?.facet === 'calendar' ? ctx.sectionKey(parent.sid) : s && s.parent === null && MONTH_ORDER.includes(ctx.sectionKey(sid)) ? ctx.sectionKey(sid) : null;
      out.push({ sid, key: ctx.sectionKey(sid), month: mm, rows });
    }
    const rank = (d: Day) => (d.month === null ? 1e7 + (ctx.subject(d.sid)?.ord ?? 0) : MONTH_ORDER.indexOf(d.month) * 100 + (d.sid === `cal:${d.month}` ? 0 : calOrder(d.sid) % 100 || 50));
    return out.sort((a, b) => rank(a) - rank(b) || a.sid.localeCompare(b.sid));
  });
}

export function dayHref(ctx: SiteCtx, d: Day): string {
  return `${ctx.base}/moadim/${encodeURIComponent(d.key)}/`;
}

export function dayLabel(ctx: SiteCtx, d: Day): string {
  if (d.month !== null && d.sid === `cal:${d.month}`) return bi(`The month of ${ctx.subject(d.sid)?.label_en ?? d.key}`, `חודש ${ctx.subject(d.sid)?.label_he ?? d.key}`);
  return ctx.subjectHtml(d.sid);
}


const mod: ModuleDef = {
  name: 'site:moadim',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מועדי השנה', en: 'Through the year' }, data: null }];
    return days(ctx).map((d) => {
      const s = ctx.subject(d.sid);
      return { path: route.path.replace(':cal', encodeURIComponent(d.key)), vars: { cal: d.key }, title: { he: s?.label_he ?? d.key, en: s?.label_en ?? s?.label_he ?? d.key }, data: d.sid };
    });
  },
  render(page, _route, ctx) {
    const ds = days(ctx);
    if (page.data === null) {
      const months = new Map<string, Day[]>();
      for (const d of ds) {
        const k = d.month ?? '';
        months.set(k, [...(months.get(k) ?? []), d]);
      }
      const blocks = [...months.entries()].map(([mm, all]) => {
        // The month's own classes (a month sid) go on the heading line; its days below.
        const own = all.find((d) => mm && d.sid === `cal:${mm}`);
        const list = all.filter((d) => d !== own);
        const ownLink = own ? ` <a class="gp-month-own" href="${esc(dayHref(ctx, own))}">${bi('for the month', 'לחודש')} <span class="ms-n">${num(own.rows.length)}</span></a>` : '';
        const items = list.map((d) => `<li><a href="${esc(dayHref(ctx, d))}">${dayLabel(ctx, d)}</a> <span class="ms-n">${num(d.rows.length)}</span> <span class="gp-langs">${langsLine(ctx, d.rows)}</span></li>`).join('');
        return `<section class="gp-month" data-m="${esc(mm)}"><h2>${mm ? monthHtml(ctx, mm) : bi('Other days of the year', 'ימים נוספים בשנה')}${ownLink}</h2>${items ? `<ul class="gp-days gp-chips">${items}</ul>` : ''}</section>`;
      }).join('');
      const all = ctx.rows.filter((r) => r.cal.length);
      return `${pageHead(ctx, ctx.b(page.title), `${ctx.statsHtml(all)}`)}<p class="gp-intro">${bi('His classes for the days of the year: the holiday classes, and the maamarim and course classes that carry a day. A class for two days is under both.', 'שיעוריו לימי השנה: שיעורים למועדים, ומאמרים ושיעורים מהקורסים השייכים ליום מסוים. שיעור השייך לשני ימים מופיע בשניהם.')}</p><div class="gp-months">${blocks}</div>`;
    }
    const i = ds.findIndex((d) => d.sid === page.data);
    const d = ds[i] as Day;
    const nav = (x: Day | undefined) => (x ? { href: dayHref(ctx, x), label: dayLabel(ctx, x) } : null);
    const sub = `${d.month ? `${monthHtml(ctx, d.month)}${SEP}` : ''}${ctx.statsHtml(d.rows)}`;
    const back = `<p class="gp-links"><a href="${esc(`${ctx.base}/moadim/`)}">${bi('All the days', 'כל הימים')}</a>${SEP}<a href="/moadim/">${bi('The day with every teacher: the moadim collection', 'היום אצל כל מגידי השיעור: אוסף המועדים')} →</a></p>`;
    return `${pageHead(ctx, dayLabel(ctx, d), sub)}${back}${columnsHtml(ctx, d.rows, { farbrengens: true })}${prevNext(ctx, nav(ds[i - 1]), nav(ds[i + 1]))}`;
  },
};
export default mod;
