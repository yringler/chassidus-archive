/**
 * The framework `section`, for a single teacher's site:
 * - group headings use the cleaned series titles (lib.ts `seriesLabel`) instead of the raw
 *   category path, which repeats the teacher's name on every heading;
 * - `drop` leaves out non-section children (as `site:toc`), and prev / next links that
 *   would point at a dropped page become plain gaps.
 * - within a group, the parts of one class stay together (the framework sorts a group that spans
 *   several classes by part number, which interleaves "maamar A part 1, maamar B part 1, …").
 * params: those of `section`, and `drop?: [sid…]` (trailing * = prefix).
 */
import type { PageSpec } from '../../../build/context';
import { type ModuleDef } from '../../../build/context';
import section from '../../../framework/modules/section/index';
import type { RecordingDetail } from '@tlt/data/types';
import { orderIn } from '../../../build/derive';
import { seriesTitle } from '../../../framework/modules/util';
import { oneTeacher, params, seriesLabel, strList } from './lib';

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
    ctx.cache(`ry:dropped:${route.path}`, () => new Set(gone.map((pg) => ctx.base + pg.path)));
    for (const pg of all) for (const c of (pg.data as { chunks: { rows: RecordingDetail[] }[] }).chunks) c.rows = classesTogether(c.rows);
    return all.filter((pg) => !gone.includes(pg)) as PageSpec[];
  },
  render(page, route, ctx) {
    let html = oneTeacher(ctx, section.render(page, route, ctx));
    const rows = (page.data as { rows: { series_id: string | null }[] }).rows;
    for (const id of new Set(rows.map((r) => r.series_id))) {
      const s = id ? ctx.model.series.get(id) : undefined;
      if (!s) continue;
      html = html.split(`<span class="ms-group-t">${seriesTitle(ctx, s)}</span>`).join(`<span class="ms-group-t">${seriesLabel(ctx, s).html}</span>`);
      html = html.split(`<h3 class="ms-subhead">${seriesTitle(ctx, s)}</h3>`).join(`<h3 class="ms-subhead">${seriesLabel(ctx, s).html}</h3>`);
    }
    const gone = ctx.cache(`ry:dropped:${route.path}`, () => new Set<string>());
    if (gone.size) {
      html = html.replace(/<a class="(ms-prev|ms-next)" href="([^"]*)"[^>]*>.*?<\/a>/gs, (all, _c: string, href: string) => (gone.has(href.replace(/&amp;/g, '&')) ? '<span aria-hidden="true"></span>' : all));
    }
    return html;
  },
};
export default rySection;
