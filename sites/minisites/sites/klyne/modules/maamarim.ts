/**
 * `/maamarim/`: maamarim he learned in depth (the route's `where`), by whose maamar it is (`rebbe`, in the
 * Rebbeim's order, `Subject.ord`), then by maamar (lib.coursesOf: `piece_sid`, else the playlist, `series_id`).
 * A maamar of two classes or more is one line linking to its own page (`site:coursepage`, which holds exactly
 * its rows); single classes are listed under their Rebbe. Rows with no `rebbe` in the data are a last group.
 * params: where: expr; intro?: {he,en}; door?: {label, sub}
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { COURSE_MIN, courseLine, coursesOf, courseSlug, intro, params, partition, partRows, rowX } from './lib';

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    partition(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מאמרים', en: 'Maamarim' } }];
  },
  render(page, route, ctx) {
    const rows = partRows(ctx, route);
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) by.set(r.rebbe[0] ?? '', [...(by.get(r.rebbe[0] ?? '') ?? []), r]);
    const keys = [...by.keys()].sort((a, b) => (a ? ctx.subject(a)?.ord ?? 1e8 : 1e9) - (b ? ctx.subject(b)?.ord ?? 1e8 : 1e9));
    const secs: Sec[] = keys.map((k) => {
      const rs = by.get(k) ?? [];
      const cs = coursesOf(ctx, rs);
      const paged = cs.filter((c) => c.rows.length >= COURSE_MIN);
      const singles = cs.filter((c) => c.rows.length < COURSE_MIN).flatMap((c) => c.rows);
      const lines = paged.length
        ? `<ul class="kl-cl">${paged.map((c) => courseLine(ctx, c, ctx.href('site:coursepage', (p) => p['of'] === route.path, { course: courseSlug(c) }))).join('')}</ul>`
        : '';
      const single = singles.length ? `<h3 class="kl-h3">${ctx.b({ en: 'Single classes', he: 'שיעורים בודדים' })}</h3>${ctx.list(singles, { x: rowX })}` : '';
      const sub = k ? '' : `<p class="kl-gsub">${ctx.b({ en: 'The data names no Rebbe for these maamarim.', he: 'בנתונים אין שם רבי למאמרים אלה.' })}</p>`;
      return {
        id: secId('rb-', k ? k.slice(6) : 'other'),
        label: k ? ctx.subjectHtml(k) : ctx.b({ en: 'Other maamarim', he: 'מאמרים נוספים' }),
        count: rs.length, hours: ctx.stats(rs).h,
        body: sub + lines + single,
      };
    });
    // Short bodies (course lines and a few single classes): every group starts open.
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, params(route))}${sections(ctx, secs, { index: 'none', open: secs.map((s) => s.id) })}`;
  },
};
export default maamarim;
