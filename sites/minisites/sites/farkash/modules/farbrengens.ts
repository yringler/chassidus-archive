/**
 * `/farbrengens/`: his farbrengens, one group per event (the HM category, `hm_event`), named by the
 * event's label (`hm_event.label`, else the farbrengen's `occasion`), in the order they were held
 * (`class_date.recorded_date`: stated by the HM file names), parts in class order.
 * params: where
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { sections, secId, type Sec } from '../../../framework/modules/util';
import { inClassOrder, params } from './lib';

const farbrengens: ModuleDef = {
  name: 'site:farbrengens',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }],
  render(page, route, ctx) {
    const rows = ctx.filter(ctx.rows, params(route)['where']);
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) {
      const k = r.hm_event ? String(r.hm_event.hm_category_id) : `u${r.units[0]?.uid ?? r.id}`;
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const when = (rs: RecordingDetail[]) => rs.map((r) => r.class_date?.recorded_date ?? '').filter(Boolean).sort()[0] ?? '9999';
    const groups = [...by.entries()].sort((a, b) => when(a[1]).localeCompare(when(b[1])) || a[0].localeCompare(b[0]));
    const secs: Sec[] = groups.map(([k, rs]) => {
      const ordered = inClassOrder(rs);
      const lab = rs[0]?.hm_event?.label ?? rs[0]?.occasion?.label ?? k;
      return { id: secId('e-', k), label: `<span dir="auto">${esc(lab)}</span>`, count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(ordered, { x: (r) => (r.part_no !== null ? [`Part ${r.part_no}`, `חלק ${r.part_no}`] : null) }) };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default farbrengens;
