/**
 * timeline: years on one axis, with counts; one page per year with its events or rows by month, and one
 * `undated` page (`:year` = `undated`) for the rows with no `year` sid, which the axis's count links to.
 * A row's year is its first `year` sid (a farbrengen's is when it was held: unified HM, chasidut `farbrengen_class_year`).
 * params:
 *   where?: expr
 *   events?: false   true = group a year's rows into derived events (build/derive.ts) linking to
 *                    the `course` route with params.by = "event"
 * Without `:year` in the path: the axis. With it: one page per year (the year number).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { outlineLevels, placeGroups } from '../outline';
import { num } from '../../shared/format';
import { STRINGS } from '../../shared/i18n';
import { hebYear } from '../course/index';
import { bool, dayHtml, group, MONTH_ORDER, monthHtml, siblings, sortInClass, yearGrid, yearNum, type Params } from '../util';

function byYear(rows: RecordingDetail[]): Map<number, RecordingDetail[]> {
  const m = new Map<number, RecordingDetail[]>();
  for (const r of rows) {
    const y = yearNum(r.year[0] ?? '');
    if (y === null) continue;
    m.set(y, [...(m.get(y) ?? []), r]);
  }
  return new Map([...m.entries()].sort((a, b) => a[0] - b[0]));
}

/** Rows with no year sid (the axis has no place for them; the `undated` page lists them). */
function undatedOf(rows: RecordingDetail[]): RecordingDetail[] {
  return rows.filter((r) => yearNum(r.year[0] ?? '') === null);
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
    const rows = ctx.filter(ctx.rows, p['where']);
    const years = byYear(rows);
    const pages = [...years.keys()].map((y) => ({ path: route.path.replace(':year', String(y)), vars: { year: String(y) }, title: { he: hebYear(y), en: String(y) }, data: y as number | 'undated' }));
    if (undatedOf(rows).length) pages.push({ path: route.path.replace(':year', 'undated'), vars: { year: 'undated' }, title: { he: STRINGS.noYear[1], en: STRINGS.noYear[0] }, data: 'undated' });
    return pages;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const rows = ctx.filter(ctx.rows, p['where']);
    const years = byYear(rows);
    const link = (y: number | 'undated' | null) => ctx.href('timeline', (q) => JSON.stringify(q['where'] ?? null) === JSON.stringify(p['where'] ?? null), y === null ? {} : { year: String(y) });
    if (page.data === undefined) {
      const max = Math.max(1, ...[...years.values()].map((r) => r.length));
      const items = [...years.entries()].map(([y, rs]) => {
        const href = link(y);
        const inner = `<span class="ms-tl-y">${yearHtml(y)}</span><span class="ms-tl-bar" aria-hidden="true" style="--w:${((rs.length / max) * 100).toFixed(1)}%"></span><span class="ms-n">${num(rs.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      });
      const undated = undatedOf(rows).length;
      const uHref = undated > 0 ? link('undated') : null;
      // 12 or more years: the decade grid (C5); fewer: the bars.
      const grid = years.size >= 12 && [...years.keys()].every((y) => link(y)) ? yearGrid(ctx, new Map([...years.entries()].map(([y, rs]) => [y, { n: rs.length, href: link(y) ?? `#y-${y}` }]))) : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${grid || (items.length ? `<ol class="ms-timeline">${items.join('')}</ol>` : '')}${undated > 0 ? `<p class="ms-note">${uHref ? `<a href="${esc(uHref)}">${ctx.t('noYear')}: ${num(undated)} ${ctx.t('recordings')}</a>` : `${num(undated)} ${ctx.t('recordings')} · ${ctx.t('year')}: ${ctx.t('missing')}`}</p>` : ''}`;
    }
    if (page.data === 'undated') {
      // rows with no year: by the month of their occasion (their `cal` day), else split by the first level that divides them
      const un = undatedOf(rows);
      const byM = new Map<string, RecordingDetail[]>();
      for (const r of un) { const m = monthOf(r) ?? '—'; byM.set(m, [...(byM.get(m) ?? []), r]); }
      const ms = [...MONTH_ORDER, '—'].filter((m) => byM.has(m));
      const body = ms.length === 1 && ms[0] === '—'
        ? placeGroups(ctx, sortInClass(un), outlineLevels(ctx, p, ['series', 'speaker', 'genre', 'book']))
        : ms.map((m) => group(m === '—' ? ctx.t('other') : monthHtml(ctx, m), ctx.list(sortInClass(byM.get(m) ?? []), { toolbar: false }), { count: byM.get(m)?.length ?? 0 })).join('');
      const back = link(null);
      const up = back ? `<p class="ms-note"><a href="${esc(back)}">${ctx.b(route.title ?? { he: 'ציר הזמן', en: 'Timeline' })}</a></p>` : '';
      const bar = un.some((r) => r.play) && un.length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(un))}${up}<p class="ms-note">${ctx.t('noYearWhy')}</p><div data-ms-queue>${bar}${body}</div>`;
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
      const ms = [...MONTH_ORDER, '—'].filter((m) => byM.has(m));
      // Undated rows only: split them by the first level that divides them, else in ranges.
      if (ms.length === 1 && ms[0] === '—') body = placeGroups(ctx, sortInClass(yr), outlineLevels(ctx, p, ['series', 'speaker', 'genre', 'book']));
      else body = ms.map((m) => group(m === '—' ? ctx.t('other') : monthHtml(ctx, m), ctx.list(sortInClass(byM.get(m) ?? []), { toolbar: false }), { count: byM.get(m)?.length ?? 0 })).join('');
    }
    const nav = siblings(ctx, { label: STRINGS.byYear[0], prev: nb(i - 1), next: nb(i + 1), at: [i + 1, keys.length] });
    const bar = yr.some((r) => r.play) && yr.length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${pageHead(ctx, yearHtml(y), ctx.statsHtml(yr))}${nav}<div data-ms-queue>${bar}${body}</div>${nav}`;
  },
};
export default timeline;
