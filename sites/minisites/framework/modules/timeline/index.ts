/**
 * timeline: years on one axis, with counts; one page per year with its events or rows by month.
 * params:
 *   where?: expr
 *   events?: false   true = group a year's rows into derived events (build/derive.ts) linking to
 *                    the `course` route with params.by = "event"
 * Without `:year` in the path: the axis. With it: one page per year (the year number).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { hebYear } from '../course/index';
import { bool, dayHtml, group, MONTH_ORDER, monthHtml, sortInClass, yearNum, type Params } from '../util';

function byYear(rows: RecordingDetail[]): Map<number, RecordingDetail[]> {
  const m = new Map<number, RecordingDetail[]>();
  for (const r of rows) {
    const y = yearNum(r.year[0] ?? '');
    if (y === null) continue;
    m.set(y, [...(m.get(y) ?? []), r]);
  }
  return new Map([...m.entries()].sort((a, b) => a[0] - b[0]));
}

function yearHtml(y: number): string {
  return `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

function monthOf(r: RecordingDetail): string | null {
  const days = r.cal.filter((s) => /^cal:\d\d-\d\d$/.test(s));
  const d = days.find((s) => r.cal_role[s] === 'delivered' || r.cal_role[s] === 'both') ?? days[0];
  return d ? d.slice(4, 6) : null;
}

const timeline: ModuleDef = {
  name: 'timeline',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const title = route.title ?? { he: 'ציר הזמן', en: 'Timeline' };
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title }];
    return [...byYear(ctx.filter(ctx.rows, p['where'])).keys()].map((y) => ({ path: route.path.replace(':year', String(y)), vars: { year: String(y) }, title: { he: hebYear(y), en: String(y) }, data: y }));
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const rows = ctx.filter(ctx.rows, p['where']);
    const years = byYear(rows);
    const link = (y: number) => ctx.href('timeline', (q) => JSON.stringify(q['where'] ?? null) === JSON.stringify(p['where'] ?? null), { year: String(y) });
    if (page.data === undefined) {
      const max = Math.max(1, ...[...years.values()].map((r) => r.length));
      const items = [...years.entries()].map(([y, rs]) => {
        const href = link(y);
        const inner = `<span class="ms-tl-y">${yearHtml(y)}</span><span class="ms-tl-bar" aria-hidden="true" style="--w:${((rs.length / max) * 100).toFixed(1)}%"></span><span class="ms-n">${num(rs.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      });
      const undated = rows.length - [...years.values()].reduce((a, r) => a + r.length, 0);
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${items.length ? `<ol class="ms-timeline">${items.join('')}</ol>` : ''}${undated > 0 ? `<p class="ms-note">${num(undated)} ${ctx.t('recordings')} · ${ctx.t('year')}: ${ctx.t('missing')}</p>` : ''}`;
    }
    const y = page.data as number;
    const yr = years.get(y) ?? [];
    const keys = [...years.keys()];
    const i = keys.indexOf(y);
    const nb = (j: number) => { const k = keys[j]; const h = k !== undefined ? link(k) : null; return h && k !== undefined ? { href: h, label: yearHtml(k) } : null; };
    let body = '';
    if (bool(p, 'events', false)) {
      const evs = ctx.events(p['where']).filter((e) => e.year === `year:${y}`);
      const byMonth = new Map<string, typeof evs>();
      for (const e of evs) byMonth.set(e.cal.slice(4, 6), [...(byMonth.get(e.cal.slice(4, 6)) ?? []), e]);
      body = MONTH_ORDER.filter((m) => byMonth.has(m)).map((m) => {
        const items = (byMonth.get(m) ?? []).sort((a, b) => a.cal.localeCompare(b.cal)).map((e) => {
          const href = ctx.href('course', (q) => q['by'] === 'event', { event: e.key });
          const label = `${e.label ? `<span dir="auto">${esc(e.label)}</span> · ` : ''}${dayHtml(ctx, e.cal)}${e.speaker !== null ? ` · ${ctx.speakerHtml(e.speaker)}` : ''}`;
          const n = `<span class="ms-n">${num(e.rows.length)} ${ctx.t('parts')}</span>`;
          return href ? `<li class="ms-event"><a href="${esc(href)}">${label}</a> ${n}</li>` : `<li class="ms-event">${group(label, ctx.list(e.rows, { toolbar: false }), { open: false, count: e.rows.length })}</li>`;
        }).join('');
        return `<section class="ms-tl-month"><h2>${monthHtml(ctx, m)}</h2><ul class="ms-events">${items}</ul></section>`;
      }).join('');
    }
    if (!body) {
      const byM = new Map<string, RecordingDetail[]>();
      for (const r of yr) { const m = monthOf(r) ?? '—'; byM.set(m, [...(byM.get(m) ?? []), r]); }
      body = [...MONTH_ORDER, '—'].filter((m) => byM.has(m)).map((m) => group(m === '—' ? ctx.t('other') : monthHtml(ctx, m), ctx.list(sortInClass(byM.get(m) ?? []), { toolbar: false }), { count: byM.get(m)?.length ?? 0 })).join('');
    }
    return `${pageHead(ctx, yearHtml(y), ctx.statsHtml(yr))}<div data-ms-queue>${body}</div>${prevNext(ctx, nb(i - 1), nb(i + 1))}`;
  },
};
export default timeline;
