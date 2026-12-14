/**
 * The framework `section`, for a single teacher's site:
 * - group headings use the cleaned series titles (lib.ts `seriesLabel`) instead of the raw
 *   category path, which repeats the teacher's name on every heading;
 * - `drop` leaves out non-section children (as `site:toc`), and prev / next links that
 *   would point at a dropped page become plain gaps.
 * - within a group, rows follow their series' order (`series_pos`: section, then class, then part;
 *   unified `placements.series_pos`), so the parts of one class stay together; with `group: "piece"`
 *   the pieces (a volume's sichos) follow their `Subject.ord` in the volume.
 * Sibling order (prev / next, "All N") is the framework's: `Subject.ord`.
 * params: those of `section`, and `drop?: [sid…]` (trailing * = prefix).
 */
import type { PageSpec } from '../../../build/context';
import { type ModuleDef } from '../../../build/context';
import section from '../../../framework/modules/section/index';
import type { RecordingDetail } from '@tlt/data/types';
import { seriesTitle, sortInClass } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { oneTeacher, params, seriesLabel, strList } from './lib';
import type { SiteCtx } from '../../../build/context';

/** Rows in series order (`series_pos`) where every row has one; else the framework's class order. */
export function seriesOrder(rows: RecordingDetail[]): RecordingDetail[] {
  if (!rows.every((r) => r.series_pos !== undefined)) return sortInClass(rows);
  return [...rows].sort((a, b) => (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos as number) - (b.series_pos as number) || a.o - b.o);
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
    if (pats.length) {
      const sibs = ctx.cache(`sections:${String(params(route)['work'])}`, () => [] as { sid: string }[]);
      const keep = sibs.filter((x) => !dropped(x.sid, pats));
      sibs.splice(0, sibs.length, ...keep);
    }
    ctx.cache(`ry:dropped:${route.path}`, () => new Set(gone.map((pg) => ctx.base + pg.path)));
    const byPiece = params(route)['group'] === 'piece';
    const pieceOrd = (rows: RecordingDetail[]) => (rows[0]?.piece_sid ? (ctx.model.pieces.get(rows[0].piece_sid)?.ord ?? 1e6) : 2e6);
    for (const pg of all) {
      const d = pg.data as { chunks: { group: { one?: boolean }; rows: RecordingDetail[] }[]; paging?: { pages: number } };
      for (const c of d.chunks) c.rows = seriesOrder(c.rows);
      // One page: its sichos in the volume's order (`Subject.ord`); the "one each" group stays last.
      if (byPiece && (!d.paging || d.paging.pages <= 1)) d.chunks.sort((a, b) => Number(!!a.group.one) - Number(!!b.group.one) || pieceOrd(a.rows) - pieceOrd(b.rows));
    }
    return all.filter((pg) => !gone.includes(pg)) as PageSpec[];
  },
  render(page, route, ctx) {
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
