/**
 * calendar: Hebrew months as grids of days with counts, a dot per card that has content.
 * params:
 *   where?: expr
 *   cards?: [{ key, title, where?, color? }]   (as in `today`; a dot when the card has rows that day;
 *                                               at most 8 cards)
 *   role?: "any" (default) | "occasion" | "delivered"
 * With `:month` in the path (MM, 13 = Adar I) one page per month (a grid with a dot per card), else
 * all months on one page as the year grid (yearCalGrid: a line a month, no card dots).
 * A day links to the `today` route with params.by = "day" (or no by) when the site has one.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { emittedKeys } from '../today/index';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../shared/format';
import { MONTH_ORDER, monthHtml, str, yearCalGrid, type Params } from '../util';

interface Card { key: string; title: Bilingual; where?: unknown; color?: string }

function dayCounts(ctx: SiteCtx, rows: RecordingDetail[], role: string): Map<string, RecordingDetail[]> {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) for (const s of r.cal) {
    if (!/^cal:\d\d-\d\d$/.test(s)) continue;
    const rr = r.cal_role[s];
    if (role !== 'any' && rr !== role && rr !== 'both') continue;
    m.set(s, [...(m.get(s) ?? []), r]);
  }
  return m;
}

function months(ctx: SiteCtx, counts: Map<string, RecordingDetail[]>): string[] {
  const have = new Set<string>();
  for (const k of counts.keys()) have.add(k.slice(4, 6));
  for (const d of ctx.days) have.add(d.cal.slice(4, 6));
  return MONTH_ORDER.filter((m) => have.has(m));
}

function monthGrid(ctx: SiteCtx, mm: string, counts: Map<string, RecordingDetail[]>, cards: Card[], cardRows: RecordingDetail[][]): string {
  const cells: string[] = [];
  const tr = ctx.routes.find((r) => r.module === 'today' && r.path.includes(':cal'));
  for (let d = 1; d <= 30; d++) {
    const sid = `cal:${mm}-${String(d).padStart(2, '0')}`;
    const rows = counts.get(sid) ?? [];
    const inLuach = ctx.days.some((x) => x.cal === sid);
    if (d === 30 && !rows.length && !inLuach) continue;
    const ids = new Set(rows.map((r) => r.id));
    // Compact dots: a class per card (colours set once on .ms-calendar, names in the legend).
    const dots = cards.map((_c, i) => ((cardRows[i] ?? []).some((r) => ids.has(r.id)) ? `<i class="ms-dot d${i + 1}"></i>` : '')).join('');
    const href = ctx.href('today', (q) => (str(q, 'by') ?? 'day') === 'day', { cal: `${mm}-${String(d).padStart(2, '0')}` });
    const inner = `<span class="ms-day-n"><span class="ui-en">${d}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(d)}</span></span>${rows.length ? `<span class="ms-day-c">${num(rows.length)}</span>` : ''}${dots ? `<span class="ms-dots" aria-hidden="true">${dots}</span>` : ''}`;
    const emitted = tr ? emittedKeys(ctx, tr.path).includes(sid) : rows.length > 0 || inLuach;
    cells.push(`<li class="ms-day${rows.length ? ' has' : ''}">${href && emitted ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`);
  }
  return `<section class="ms-month" data-month="${mm}"><h2>${monthHtml(ctx, mm)}</h2><ol class="ms-month-grid">${cells.join('')}</ol></section>`;
}

const calendar: ModuleDef = {
  name: 'calendar',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const rows = ctx.filter(ctx.rows, p['where']);
    const counts = dayCounts(ctx, rows, str(p, 'role') ?? 'any');
    const title = route.title ?? { he: 'לוח', en: 'Calendar' };
    if (!route.path.includes(':month')) return [{ path: route.path, vars: {}, title }];
    return months(ctx, counts).map((mm) => ({ path: route.path.replace(':month', mm), vars: { month: mm }, title, data: mm }));
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const rows = ctx.filter(ctx.rows, p['where']);
    const counts = dayCounts(ctx, rows, str(p, 'role') ?? 'any');
    const cards = (Array.isArray(p['cards']) ? p['cards'] : []) as Card[];
    if (cards.length > 8) throw new Error('module calendar: at most 8 cards');
    const cardRows = cards.map((c) => ctx.filter(rows, c.where));
    if (!page.data) {
      // All months on one page: the year grid (C4, one line a month), each day linking to its page.
      const days = new Map<string, { n: number; href: string }>();
      const tr = ctx.routes.find((r) => r.module === 'today' && r.path.includes(':cal'));
      for (const mm of months(ctx, counts))
        for (let d = 1; d <= 30; d++) {
          const key = `${mm}-${String(d).padStart(2, '0')}`;
          const sid = `cal:${key}`;
          const n = counts.get(sid)?.length ?? 0;
          const href = ctx.href('today', (q) => (str(q, 'by') ?? 'day') === 'day', { cal: key });
          const emitted = tr ? emittedKeys(ctx, tr.path).includes(sid) : n > 0;
          if (href && emitted && n > 0) days.set(key, { n, href });
        }
      const monthPage = ctx.routes.some((r) => r.module === 'calendar' && r.path.includes(':month'));
      const mh = monthPage ? (mm: string) => ctx.href('calendar', () => true, { month: mm }) ?? '' : undefined;
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}<div class="ms-calendar">${yearCalGrid(ctx, days, mh)}</div>`;
    }
    const ms = [page.data as string];
    const legend = cards.length ? `<ul class="ms-legend">${cards.map((c, i) => `<li><i class="ms-dot d${i + 1}" aria-hidden="true"></i>${ctx.b(c.title)}</li>`).join('')}</ul>` : '';
    const colors = cards.map((c, i) => `--dot${i + 1}:${c.color && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : 'var(--wa-color-brand-fill-loud)'}`).join(';');
    const nav = page.data
      ? `<nav class="ms-monthnav">${months(ctx, counts).map((mm) => {
          const h = ctx.href('calendar', () => true, { month: mm });
          return h ? `<a href="${esc(h)}"${mm === page.data ? ' aria-current="page"' : ''}>${monthHtml(ctx, mm)}</a>` : '';
        }).join(' ')}</nav>`
      : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${nav}<div class="ms-calendar"${colors ? ` style="${esc(colors)}"` : ''}>${legend}${ms.map((mm) => monthGrid(ctx, mm, counts, cards, cardRows)).join('')}</div>`;
  },
};
export default calendar;
