/**
 * `/series/:key/`: one series (`series_id`, two rows or more) in its order (`series_pos`: the order the classes went
 * up; a numbered run, `title_numbered_run`, in part order), with progress and mark-heard. A long series is shown
 * in groups: the periods site.json names for it (`periods`, by upload year), else by upload year.
 * params: periods?: { "<series id>": [{from: 2012, to: 2014, label: {he,en}}] }; group_at?: number (default 24)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { areaHref, areas, pagedSeries, params, rowX, SEP, seriesLabel, seriesList, upYear, yearNote, yearSpan } from './lib';

interface Period { from: number; to: number; label: Bilingual }

function trail(ctx: SiteCtx, area: string | null): Crumb[] {
  const t: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
  const a = area ? areas(ctx).find((x) => x.key === area) : undefined;
  if (a) {
    const h = ctx.href('site:halacha', (p) => Array.isArray(p['areas']));
    if (h) t.push({ href: h, label: ctx.b({ en: 'Halacha', he: 'הלכה' }) });
    const ah = areaHref(ctx, a);
    if (ah) t.push({ href: ah, label: ctx.b(a.label) });
  } else {
    const h = ctx.href('site:library');
    if (h) t.push({ href: h, label: ctx.b({ en: 'Library and history', he: 'הספרייה ותולדות' }) });
  }
  return t;
}

const series: ModuleDef = {
  name: 'site:series',
  pages(route, ctx) {
    return pagedSeries(ctx).map((s) => {
      const m = ctx.model.series.get(s.id);
      const t = m ? (m.label_parts[m.label_parts.length - 1] ?? m.name ?? s.id) : s.id;
      return { path: route.path.replace(':key', s.id), vars: { key: s.id }, title: { he: t, en: t }, data: s.id, trail: trail(ctx, s.area) };
    });
  },
  render(page, route, ctx) {
    const s = seriesList(ctx).find((x) => x.id === page.data);
    if (!s) return '';
    const p = params(route);
    const m = ctx.model.series.get(s.id);
    const rows = s.rows;
    const ids = ctx.shard(`series-${s.id}`, { ids: rows.map((r) => r.id), d: rows.map((r) => r.duration_s ?? 0) });
    const st = ctx.stats(rows);
    const total = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
    const progress = `<div class="rsb-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.h)} ${ctx.t('hoursHeard')}</span></div></div>`;
    const order = m?.name_method === 'title_numbered_run'
      ? { en: 'In the order of its parts.', he: 'לפי סדר החלקים.' }
      : { en: 'In the order the classes went up on chasidut.net.', he: 'לפי סדר העלאת השיעורים לחסידות.נט.' };
    const span = yearSpan(rows);
    const sub = `${ctx.statsHtml(rows)}${span ? `${SEP}<span class="rsb-span">${span}</span>` : ''}`;
    const head = `${pageHead(ctx, seriesLabel(ctx, s.id), sub)}<p class="rsb-gsub">${ctx.b(order)}</p>${progress}`;
    const list = (rs: RecordingDetail[]) => `<div data-ms-marks>${ctx.list(rs, { x: rowX })}</div>`;
    const at = typeof p['group_at'] === 'number' ? (p['group_at'] as number) : 24;
    const periods = ((p['periods'] ?? {}) as Record<string, Period[]>)[s.id];
    let body: string;
    if (periods?.length) {
      const secs: Sec[] = [];
      const left: RecordingDetail[] = [];
      const bins = periods.map(() => [] as RecordingDetail[]);
      for (const r of rows) {
        const y = upYear(r);
        const i = y === null ? -1 : periods.findIndex((q) => y >= q.from && y <= q.to);
        if (i < 0) left.push(r);
        else (bins[i] as RecordingDetail[]).push(r);
      }
      periods.forEach((q, i) => {
        const rs = bins[i] as RecordingDetail[];
        if (rs.length) secs.push({ id: secId('c-', `${q.from}-${q.to}`), label: `${ctx.b(q.label)} <span class="rsb-span">${q.from === q.to ? q.from : `${q.from}–${q.to}`}</span>`, count: rs.length, hours: ctx.stats(rs).h, body: list(rs) });
      });
      if (left.length) secs.push({ id: 'c-other', label: ctx.b({ en: 'Other years', he: 'שנים אחרות' }), count: left.length, hours: ctx.stats(left).h, body: list(left) });
      body = sections(ctx, secs, { index: 'none' });
    } else if (rows.length > at && new Set(rows.map(upYear)).size > 1) {
      const by = new Map<string, RecordingDetail[]>();
      for (const r of rows) {
        const k = String(upYear(r) ?? '');
        by.set(k, [...(by.get(k) ?? []), r]);
      }
      const secs: Sec[] = [...by].map(([y, rs]) => ({ id: secId('y-', y || 'x'), label: y ? `<span class="rsb-span">${y}</span>` : ctx.b({ en: 'No year', he: 'בלי שנה' }), count: rs.length, hours: ctx.stats(rs).h, body: list(rs) }));
      body = `<p class="rsb-gsub">${ctx.b({ en: 'By the year the classes went up.', he: 'לפי שנת העלאת השיעורים.' })}</p>${sections(ctx, secs, { closed: true })}`;
    } else body = list(rows);
    const n = rows.length;
    return `${head}${body}${n ? yearNote(ctx) : ''}`;
  },
};
export default series;
