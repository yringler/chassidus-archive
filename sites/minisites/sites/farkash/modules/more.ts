/**
 * `/more/`: his classes that no other door takes (doors.ts `more`), grouped by playlist or series (`series_id`), its parts in
 * order, and classes in no playlist by their course (`RecordingDetail.course`) when it has two or more here; series of one
 * class here are joined, and the classes in none come last.
 * params: door, intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, seriesName, sortInClass, type Sec } from '../../../framework/modules/util';
import { doorRows } from './doors';
import { courseIdOf, courseKey, courseName, params, taughtTag } from './lib';

/** Series of one class here, together. */
const ONE = '~one';
const rank = (k: string) => (k === '' ? 2 : k === ONE ? 1 : 0);

const more: ModuleDef = {
  name: 'site:more',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'עוד שיעורים', en: 'More classes' } }],
  render(page, route, ctx) {
    const p = params(route);
    const rows = doorRows(ctx, 'more');
    const by = new Map<string, RecordingDetail[]>();
    const n = (id: string | null) => rows.filter((r) => r.series_id === id).length;
    const nc = (r: RecordingDetail) => (r.course ? rows.filter((x) => x.series_id === null && x.course?.id === r.course?.id).length : 0);
    const name = (id: string) => {
      const c = courseIdOf(id);
      return c !== null ? courseName(ctx, c) ?? '' : seriesName(ctx, id);
    };
    for (const r of rows) {
      const k = r.series_id === null ? (nc(r) > 1 ? (courseKey(r) as string) : '') : n(r.series_id) > 1 ? r.series_id : ONE;
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const secs: Sec[] = [...by.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]) || (b[1].length - a[1].length) || a[0].localeCompare(b[0]))
      .map(([id, rs]) => ({
        id: secId('g-', id || 'other'), label: id === ONE ? ctx.t('oneEach') : id ? `<span dir="auto">${esc(name(id))}</span>` : ctx.b({ en: 'In no series', he: 'לא בסדרה' }),
        count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(sortInClass(rs), { x: taughtTag, toolbar: false }),
      }));
    const intro = p['intro'] as Bilingual | undefined;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro ? `<p class="fk-intro">${ctx.b(intro)}</p>` : ''}${sections(ctx, secs, { closed: true })}`;
  },
};
export default more;
