/**
 * farbrengen `site:year`:
 *  - `/year/<yyyy>/`: a year's farbrengens by month (farbrengen.md), closed month groups past 20; `/year/none/` holds the few
 *    the source gives no year for.
 *  - `/years/` (no var): the years as a quiet axis with a bar of hours each.
 * The year is the one the source files the farbrengen under, not a recording date; both pages
 * say so.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, INDEX_MIN, MONTH_ORDER, secAllButton } from '../../../framework/modules/util';
import { calHtml, eventList, eventsByYear, groupIndex, heYear, NO_YEAR, pair, rowsOf, secs, yearHref, yearHtml, recStats, type Ev } from './_lib';

const NOTE = () => `<p class="fb-note">${pair(
  'The year is the one the source files each farbrengen under. It is not a recording date.',
  'השנה היא זו שהמקור מתייק תחתיה כל התוועדות. אין זה תאריך ההקלטה.',
)}</p>`;

function monthOf(e: Ev): string {
  return e.days[0]?.slice(4, 6) ?? e.month ?? '—';
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Years', he: 'שנים' } }];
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
    const y = page.data as number | null;
    const evs = by.get(y) ?? [];
    const months = new Map<string, Ev[]>();
    for (const e of evs) months.set(monthOf(e), [...(months.get(monthOf(e)) ?? []), e]);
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
    const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs), true)}`;
    // Open months two to a row on a wide screen (check:heights, 2026-12-14).
    return `${pageHead(ctx, yearHtml(y), sub)}${NOTE()}${closed ? body : `<div class="fb-yr-grid">${body}</div>`}${prevNext(ctx, nb(i - 1), nb(i + 1))}`;
  },
};
export default year;
