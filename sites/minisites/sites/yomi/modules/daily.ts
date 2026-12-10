/**
 * `site:daily`: one daily cycle as a list with headings, outlined when it is long (AGENTS.md
 * "Pagination and counts"). Up to 400 rows: the whole list on one or two pages of 200, under
 * headings. Longer: an outline (`outline` param, framework/modules/outline.ts) whose entries open
 * narrower pages that list exactly the rows they count, e.g. `/tanya/` → `/tanya/01/`.
 *
 * params:
 *   where:    expr          the cycle's rows
 *   outline?: levels         e.g. ["month", "day"] or ["book"]
 *   heads?:   "day" | "hilchos"
 *             "day": a heading per day of the luach with its count (the rows under it) and a
 *             separate "the whole day" link to `/d/<MM-DD>/`, which holds every cycle of the day. "hilchos": a heading per halachos of the
 *             Mishneh Torah in the Rambam's order, rows in chapter order (rambam/modules/lib).
 *             Default: no headings.
 *   chips?:   ["l", "sp"]    as shelf (default ["l"])
 * The day level never links `/d/<MM-DD>/` as a count: those pages hold every cycle of the day.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { STRINGS } from '../../../framework/shared/i18n';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../../../framework/modules/outline';
import { calOrder, chunkGroups, dayHtml, langChips, pagePath, pagerHtml, pageSize, pageTitle, speakerChips, str, type Chunk, type Params } from '../../../framework/modules/util';
import { chapterOrder, halName, rambam } from '../../rambam/modules/lib';

interface Head { key: string | null; html: string; href: string | null; count: number }
interface Data { chunks: Chunk<Head>[]; all: RecordingDetail[]; base: string; page: number; pages: number; trail: Crumb[]; label: string | null; unsplit: boolean }

const firstCal = (r: RecordingDetail) => Math.min(...r.cal.map(calOrder), 1e6);

/** Rows under a heading per luach day (each row once, under its first day in `month` if given). */
function byDay(ctx: SiteCtx, rows: RecordingDetail[], month: string | undefined): { group: Head; rows: RecordingDetail[] }[] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of [...rows].sort((a, b) => firstCal(a) - firstCal(b) || a.o - b.o)) {
    const days = r.cal.filter((c) => /^cal:\d\d-\d\d$/.test(c) && (!month || c.slice(4, 6) === month)).sort((a, b) => calOrder(a) - calOrder(b));
    const k = days[0] ?? null;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] === null ? 1e7 : calOrder(a[0])) - (b[0] === null ? 1e7 : calOrder(b[0])))
    .map(([k, rs]) => ({
      group: { key: k, html: k ? dayHtml(ctx, k) : ctx.t('noKey'), href: k ? ctx.href('site:day', () => true, { cal: k.slice(4) }) : null, count: rs.length },
      rows: rs,
    }));
}

/** Rows under a heading per halachos, in the Rambam's order (chapters in order); others last. */
function byHilchos(ctx: SiteCtx, rows: RecordingDetail[]): { group: Head; rows: RecordingDetail[] }[] {
  const R = rambam(ctx);
  const mine = new Set(rows.map((r) => r.id));
  const seen = new Set<string>();
  const out: { group: Head; rows: RecordingDetail[] }[] = [];
  for (const h of R.hals) {
    const rs: RecordingDetail[] = [];
    for (const c of h.chaps) for (const r of chapterOrder(ctx, c.rows)) if (mine.has(r.id) && !seen.has(r.id)) { seen.add(r.id); rs.push(r); }
    for (const r of h.loose) if (mine.has(r.id) && !seen.has(r.id)) { seen.add(r.id); rs.push(r); }
    if (rs.length) out.push({ group: { key: h.sid, html: halName(h), href: ctx.href('site:halachos', () => true, { book: h.book.key, hal: h.key }), count: rs.length }, rows: rs });
  }
  const rest = rows.filter((r) => !seen.has(r.id));
  if (rest.length) out.push({ group: { key: null, html: ctx.t('other'), href: null, count: rest.length }, rows: rest });
  return out;
}

const daily: ModuleDef = {
  name: 'site:daily',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const heads = str(p, 'heads');
    const rows = ctx.filter(ctx.rows, p['where']).sort((a, b) => firstCal(a) - firstCal(b) || a.o - b.o);
    const title = route.title ?? ctx.site.name;
    return outlinePages(ctx, rows, {
      path: route.path,
      title,
      levels: outlineLevels(ctx, p, ['month', 'day']),
      leaf: (rs, at): PageSpec[] => {
        const groups = heads === 'day' ? byDay(ctx, rs, at.keys['month']) : heads === 'hilchos' ? byHilchos(ctx, rs) : [{ group: { key: null, html: '', href: null, count: rs.length }, rows: rs }];
        const pages = chunkGroups(ctx, groups, pageSize(p));
        const all = groups.flatMap((g) => g.rows);
        return pages.map((chunks, i) => ({
          path: pagePath(at.path, i + 1),
          vars: at.vars,
          title: pageTitle(at.title, i + 1),
          data: { chunks, all, base: at.path, page: i + 1, pages: pages.length, trail: at.trail, label: at.label, unsplit: at.unsplit === true } satisfies Data,
        }));
      },
    });
  },
  render(page, route, ctx) {
    if (isOutline(page.data)) return renderOutline(ctx, page);
    const p = (route.params ?? {}) as Params;
    const d = page.data as Data;
    const heads = str(p, 'heads');
    const top = ctx.b(route.title ?? ctx.site.name);
    const title = d.label ? `${top} · ${d.label}` : top;
    const chips = (Array.isArray(p['chips']) ? p['chips'] : ['l']) as string[];
    let chipHtml = '';
    if (chips.includes('l')) chipHtml += langChips(ctx, d.all);
    if (chips.includes('sp')) chipHtml += speakerChips(ctx, d.all);
    const filter = d.all.length > 10
      ? `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(STRINGS.filterPlaceholder[0])}" data-he-placeholder="${esc(STRINGS.filterPlaceholder[1])}"></label>`
      : '';
    let shard = '';
    if (d.pages > 1) shard = ` data-ms-shard="${esc(ctx.shard(`daily-${d.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}`, d.all.map((r) => ctx.rowData(r))))}"`;
    const body = d.chunks
      .map((c) => {
        if (!c.group.html) return ctx.list(c.rows);
        const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
        // The heading's own count is the rows under it; the link beside it says what it opens.
        const more = c.group.href ? ` <a class="yo-more" href="${esc(c.group.href)}">${ctx.b(heads === 'day' ? { en: 'The whole day', he: 'כל לימוד היום' } : { en: 'On the Rambam site', he: 'באתר הרמב״ם' })} →</a>` : '';
        return `<section class="ms-outline-g"><h2>${c.group.html}${cont} <span class="ms-n">${num(c.group.count)}</span>${more}</h2>${ctx.list(c.rows, { toolbar: false })}</section>`;
      })
      .join('');
    const pager = pagerHtml(ctx, { base: d.base, page: d.page, pages: d.pages });
    return `${pageHead(ctx, title, ctx.statsHtml(d.all, true))}${trailHtml(ctx, d.trail, d.unsplit)}<div class="ms-tools-row">${chipHtml}${filter}</div><div class="ms-shelf" data-ms-filterable${shard} data-ms-queue>${d.chunks.some((c) => c.group.html) && d.all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${body}</div>${pager}`;
  },
};

export default daily;
