/**
 * seligson "through the year" (seligson.md "Pages"):
 * - `/year/` (no `:month`): the year as a day grid (C4 year mode: every day with stories links its
 *   day page, every month name its month page) and the months with their counts;
 * - `/year/:month/` (`MM`, data numbering, Adar I = 13): the month's day grid, then its stories in
 *   closed groups: the month as a whole (`cal:MM`), the named periods that fall in it
 *   (`cal:bein_hametzarim` …, months from the luach), and each day (`#d-MM-DD`, each linking its
 *   day page). Prev / next month at the foot.
 * Rows are the zichronos `cal` sids (the site's month/day of the year and Rabbi Seligson's index,
 * docs/data-layer.md#zichronos); each recording once per group (lib.oneEach).
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { group, monthGrid, monthName, sections, siblings, yearCalGrid, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { MONTH_ORDER } from '../../../framework/modules/util';
import { calLabel, classGroups, daysWithRows, dayPath, isDay, listHtml, monthPath, monthRows, monthsOfSid, monthsWithRows, order, partHead, periodId, playAll, sidRows, stats, t2, type Row } from './lib';

interface MonthData { mm: string }

/** The named periods (not a day, not a month) with stories that fall in month `mm`. */
function periodsOf(ctx: SiteCtx, mm: string): string[] {
  const s = new Set<string>();
  for (const r of monthRows(ctx, mm)) for (const c of r.cal) if (!isDay(c) && !/^cal:\d\d$/.test(c) && monthsOfSid(ctx, c).includes(mm)) s.add(c);
  return [...s].sort();
}

function yearPage(ctx: SiteCtx): string {
  // A day's cell counts its stories and opens them on the day page.
  const days = new Map(daysWithRows(ctx).map((d) => [d.slice(4), { n: sidRows(ctx, d).length, href: `${dayPath(ctx, d)}#stories` }]));
  const months = monthsWithRows(ctx).map((mm) => {
    const n = monthRows(ctx, mm).length;
    return `<li><a href="${esc(`${monthPath(ctx, mm)}#stories`)}">${ctx.b(monthName(ctx, mm))}</a> <span class="ms-n">${num(n)}</span></li>`;
  });
  const intro = `<p class="zk-intro">${t2(
    'Each story is filed under the day or month it belongs to: by the site’s own rule for its title, or by Rabbi Seligson’s index. A day with stories links to its page; a month name opens the whole month.',
    'כל סיפור מתויק תחת היום או החודש שלו: לפי הכלל של האתר לכותרת, או לפי המפתח של הרב זליגסון. יום עם סיפורים מקשר לדף שלו; שם חודש פותח את כל החודש.',
  )}</p>`;
  return `${pageHead(ctx, t2('Through the year', 'במשך השנה'), stats(ctx, oneEachAll(ctx)))}${intro}${yearCalGrid(ctx, days, (mm) => monthPath(ctx, mm))}<h2>${t2('The months', 'החודשים')}</h2><ol class="ms-index zk-month-list">${months.join('')}</ol>`;
}

/** Every recording that has a place in the year, once. */
function oneEachAll(ctx: SiteCtx): Row[] {
  const ids = new Set<string>();
  const out: Row[] = [];
  for (const mm of monthsWithRows(ctx)) for (const r of monthRows(ctx, mm)) if (!ids.has(r.id)) { ids.add(r.id); out.push(r); }
  return out;
}

function monthPage(ctx: SiteCtx, mm: string): string {
  const rows = monthRows(ctx, mm);
  const days = daysWithRows(ctx).filter((d) => d.slice(4, 6) === mm);
  const grid = monthGrid(ctx, mm, new Map(days.map((d) => [Number(d.slice(7)), { n: sidRows(ctx, d).length, href: `${dayPath(ctx, d)}#stories` }])));
  const secs: Sec[] = [];
  const own = sidRows(ctx, `cal:${mm}`);
  if (own.length) secs.push({ id: 'month', label: `${t2('The month as a whole', 'החודש כולו')}: ${ctx.b(monthName(ctx, mm))}`, count: own.length, body: listHtml(ctx, order(own)) });
  for (const p of periodsOf(ctx, mm)) {
    const rs = sidRows(ctx, p);
    secs.push({ id: periodId(p), label: ctx.subjectHtml(p), count: rs.length, body: listHtml(ctx, order(rs)) });
  }
  for (const d of days) {
    const rs = sidRows(ctx, d);
    secs.push({
      id: `d-${d.slice(4)}`, label: calLabel(ctx, d), count: rs.length, body: listHtml(ctx, order(rs)),
      links: `<a href="${esc(dayPath(ctx, d))}">${t2('The day’s page', 'דף היום')} <span class="ms-arr" aria-hidden="true">→</span></a>`,
    });
  }
  const all = monthPages(ctx);
  const i = all.indexOf(mm);
  const link = (m: string | undefined) => (m ? { href: monthPath(ctx, m), label: ctx.b(monthName(ctx, m)) } : null);
  const sibs = siblings(ctx, { label: 'Months', prev: link(all[i - 1]), next: link(all[i + 1]), at: [i + 1, all.length] });
  const stories = rows.length
    ? `${partHead(ctx, 'z', rows.length, 'stories')}${grid}<div class="zk-list" data-ms-queue data-ms-filterable>${playAll(ctx, rows)}${sections(ctx, secs, { closed: true })}</div>`
    : `${partHead(ctx, 'z', 0, 'stories')}<p class="zk-none">${t2('No story is filed under this month.', 'אין סיפור שמתויק תחת חודש זה.')}</p>`;
  // His classes on the month's days (Hayom Yom day by day …), grouped by their work or genre.
  const cls = monthRows(ctx, mm, 'c');
  const csecs: Sec[] = classGroups(ctx, cls).map((g) => ({ id: `c-${g.key}`, label: g.label, count: g.rows.length, body: listHtml(ctx, byDay(g.rows)) }));
  // The stories lead the page, so the classes' groups start closed (a link to #c-<key> opens one).
  const cbody = rows.length
    ? csecs.map((s) => group(s.label, s.body ?? '', { id: s.id, count: s.count, open: false })).join('')
    : sections(ctx, csecs);
  const classes = cls.length ? `${partHead(ctx, 'c', cls.length, 'classes')}<div class="zk-list" data-ms-queue data-ms-filterable>${cbody}</div>` : '';
  return `${pageHead(ctx, ctx.b(monthName(ctx, mm)), stats(ctx, [...rows, ...cls]))}${stories}${classes}${sibs}`;
}

/** Rows in the order of their day in the month (a class of the month as a whole first). */
function byDay(rows: Row[]): Row[] {
  const d = (r: Row) => Math.min(...r.cal.filter(isDay).map((c) => Number(c.slice(7))), 99);
  return [...order(rows)].sort((a, b) => d(a) - d(b));
}

/** Months with a page: stories or classes. */
export function monthPages(ctx: SiteCtx): string[] {
  const s = new Set([...monthsWithRows(ctx), ...monthsWithRows(ctx, 'c')]);
  return MONTH_ORDER.filter((mm) => s.has(mm));
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Through the year', he: 'במשך השנה' } }];
    return monthPages(ctx).map((mm) => ({
      path: route.path.replace(':month', mm),
      vars: { month: mm },
      title: monthName(ctx, mm),
      data: { mm } satisfies MonthData,
    }));
  },
  render(page, _route, ctx) {
    const d = page.data as MonthData | undefined;
    return d ? monthPage(ctx, d.mm) : yearPage(ctx);
  },
};
export default year;
