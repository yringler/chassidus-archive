/**
 * The framework `section`, for a single teacher's site:
 * - group headings use the cleaned series titles (lib.ts `seriesLabel`) instead of the raw
 *   category path, which repeats the teacher's name on every heading;
 * - `drop` leaves out non-section children (as `site:toc`), and prev / next links that
 *   would point at a dropped page become plain gaps.
 * - within a group, the parts of one class stay together (the framework sorts a group that spans
 *   several classes by part number, which interleaves "maamar A part 1, maamar B part 1, …").
 * params: those of `section`, and `drop?: [sid…]` (trailing * = prefix); `labels?: {sid: {he,en}}`
 * as in `site:toc`; `natural?: true` puts prev / next and "All N" in natural sid order (v1 … v37).
 */
import type { PageSpec } from '../../../build/context';
import { type ModuleDef } from '../../../build/context';
import section from '../../../framework/modules/section/index';
import type { RecordingDetail } from '@tlt/data/types';
import { orderIn } from '../../../build/derive';
import { seriesTitle } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { oneTeacher, params, seriesLabel, strList } from './lib';
import { labelMap } from './toc';
import type { SiteCtx } from '../../../build/context';

/** Rows grouped by class (in order of each class's first recording), parts in class order. */
export function classesTogether(rows: RecordingDetail[]): RecordingDetail[] {
  const first = new Map<number, number>();
  for (const r of rows) {
    const u = r.units[0]?.uid;
    if (u !== undefined) first.set(u, Math.min(first.get(u) ?? Infinity, r.o));
  }
  const k = (r: RecordingDetail) => (r.units[0] ? (first.get(r.units[0].uid) ?? r.o) : r.o);
  return [...rows].sort((a, b) => k(a) - k(b) || orderIn(a, a.units[0]?.uid ?? null) - orderIn(b, b.units[0]?.uid ?? null) || a.o - b.o);
}

function dropped(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

const rySection: ModuleDef = {
  name: 'site:section',
  pages(route, ctx) {
    const pats = strList(params(route), 'drop');
    const all = section.pages(route, ctx);
    const gone = all.filter((pg) => dropped((pg.data as { sid: string }).sid, pats));
    // The framework's sibling list (prev / next, "All N") is its cached `sections:<work>` array:
    // take the dropped children out of it in place, so no sibling link points at a dropped page.
    // With `natural: true` the siblings go in natural sid order (v1, v2 … v37), as `site:toc` shows them.
    const natural = params(route)['natural'] === true;
    if (pats.length || natural) {
      const sibs = ctx.cache(`sections:${String(params(route)['work'])}`, () => [] as { sid: string }[]);
      const keep = sibs.filter((x) => !dropped(x.sid, pats));
      if (natural) keep.sort((a, b) => a.sid.localeCompare(b.sid, 'en', { numeric: true }));
      sibs.splice(0, sibs.length, ...keep);
    }
    ctx.cache(`ry:dropped:${route.path}`, () => new Set(gone.map((pg) => ctx.base + pg.path)));
    for (const pg of all) for (const c of (pg.data as { chunks: { rows: RecordingDetail[] }[] }).chunks) c.rows = classesTogether(c.rows);
    // Hand-written labels also name the page (its title and breadcrumb); only on unpaged sections.
    const labels = labelMap(route);
    for (const pg of all) {
      const l = labels[(pg.data as { sid: string }).sid];
      const paging = (pg.data as { paging?: { pages: number } }).paging;
      if (l && (!paging || paging.pages <= 1)) pg.title = l;
    }
    return all.filter((pg) => !gone.includes(pg)) as PageSpec[];
  },
  render(page, route, ctx0) {
    const labels = labelMap(route);
    const ctx = Object.keys(labels).length ? (Object.create(ctx0) as SiteCtx) : ctx0;
    if (ctx !== ctx0) ctx.subjectHtml = (sid) => (labels[sid] ? ctx0.b(labels[sid]) : ctx0.subjectHtml(sid));
    // One teacher, one sefer: every list is a list of parts, so rows are compact (the framework's
    // `ms-list-c`, which it otherwise keeps for long lists).
    let html = oneTeacher(ctx, section.render(page, route, ctx)).replace(/<ul class="ms-list(?! ms-list-c)/g, '<ul class="ms-list ms-list-c');
    const rows = (page.data as { rows: { series_id: string | null }[] }).rows;
    for (const id of new Set(rows.map((r) => r.series_id))) {
      const s = id ? ctx.model.series.get(id) : undefined;
      if (!s) continue;
      // group() headings are `<h2|h3 class="ms-group-t"[ data-lv]>` (older: a span).
      const from = seriesTitle(ctx, s);
      const to = seriesLabel(ctx, s).html;
      html = html.replace(/(<(span|h[23]) class="ms-group-t"(?: data-lv)?>)([\s\S]*?)(<\/\2>)/g, (m, open: string, _t: string, inner: string, close: string) => (inner === from ? `${open}${to}${close}` : m));
      html = html.split(`<h3 class="ms-subhead">${seriesTitle(ctx, s)}</h3>`).join(`<h3 class="ms-subhead">${seriesLabel(ctx, s).html}</h3>`);
    }
    // Page 1 of a paged section says why it is paged (the framework section does not).
    const pg = (page.data as { paging?: { page: number; pages: number } }).paging;
    if (pg && pg.pages > 1 && pg.page <= 1 && !html.includes('data-paged-why')) {
      const n = num(rows.length);
      const note = `<p class="ms-note" data-paged-why><span class="ui-en">${n} recordings, 200 a page: the groups run on across pages, and nothing finer than a section splits them.</span><span class="ui-he" lang="he" dir="rtl">${n} הקלטות, 200 בעמוד: הקבוצות ממשיכות מעמוד לעמוד, ואין חלוקה דקה יותר מסימן.</span></p>`;
      html = html.replace(/<nav class="ms-pager"/, (m) => `${note}${m}`);
    }
    const gone = ctx.cache(`ry:dropped:${route.path}`, () => new Set<string>());
    if (gone.size) {
      html = html.replace(/<a class="(ms-prev|ms-next)" href="([^"]*)"[^>]*>.*?<\/a>/gs, (all, _c: string, href: string) => (gone.has(href.replace(/&amp;/g, '&')) ? '<span aria-hidden="true"></span>' : all));
    }
    return html;
  },
};
export default rySection;
