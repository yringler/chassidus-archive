/**
 * `/farbrengens/`: his farbrengens in the order of the year (lib `placeOf`: `cal`). A farbrengen in two parts or more is a
 * group, its parts in order: one HM event (`hm_event`, named by its label), or one `event.key` (chasidut.net and the
 * channel: speaker, day and year), named by its day and year. The farbrengens of one recording are one list after them,
 * each row naming its day and year, since a group for each would be a page of one-row groups.
 * params: door
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear, sections, secId, yearNum, type Sec } from '../../../framework/modules/util';
import { doorRows } from './doors';
import { inClassOrder, partX, placeOf, placeTag, taughtTag } from './lib';

/** The farbrengen's day, then its year (the class year a source states, else the row's `year`). */
function dayYear(ctx: SiteCtx, r: RecordingDetail): [string, string] {
  const y = yearNum(r.year[0] ?? '');
  const year = taughtTag(r) ?? (y ? [String(y), hebYear(y)] as [string, string] : null);
  const parts = [placeTag(ctx, [r]), year].filter((x): x is [string, string] => x !== null);
  return [parts.map((x) => x[0]).join(' · '), parts.map((x) => x[1]).join(' · ')];
}

const farbrengens: ModuleDef = {
  name: 'site:farbrengens',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }],
  render(page, _route, ctx) {
    const rows = doorRows(ctx, 'farbrengens');
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) {
      const k = r.hm_event ? String(r.hm_event.hm_category_id) : (r.event?.key ?? `r${r.id}`);
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const inYear = (a: RecordingDetail[], b: RecordingDetail[]) => placeOf(ctx, a).pos - placeOf(ctx, b).pos
      || (a[0]?.class_date?.taught_year ?? 0) - (b[0]?.class_date?.taught_year ?? 0) || (a[0]?.o ?? 0) - (b[0]?.o ?? 0);
    const events = [...by.entries()].sort((a, b) => inYear(a[1], b[1]));
    const secs: Sec[] = events.filter(([, rs]) => rs.length > 1).map(([k, rs]) => {
      const label = rs[0]?.hm_event ? `<span dir="auto">${esc(rs[0].hm_event.label)}</span>` : ctx.b((([en, he]) => ({ en, he }))(dayYear(ctx, rs[0] as RecordingDetail)));
      const ordered = rs[0]?.hm_event ? inClassOrder(rs) : [...rs].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
      return { id: secId('e-', k), label, count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(ordered, { x: partX }) };
    });
    const single = events.filter(([, rs]) => rs.length === 1).flatMap(([, rs]) => rs);
    if (single.length) secs.push({ id: 'e-single', label: ctx.b({ en: 'In one recording each', he: 'בהקלטה אחת כל אחת' }), count: single.length, hours: ctx.stats(single).h, body: ctx.list(single, { x: (r) => dayYear(ctx, r), toolbar: false }) });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${sections(ctx, secs, { index: 'list', closed: true })}`;
  },
};
export default farbrengens;
