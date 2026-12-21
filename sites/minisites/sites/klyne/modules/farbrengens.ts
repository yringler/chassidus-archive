/**
 * `/farbrengens/`: his farbrengens (the route's `where`) by occasion, in the order of the year (lib.occasionOf:
 * `cal` with role "occasion"), each occasion's farbrengens newest year first (`class_date.taught_year`), the
 * visitor's month stamped; then the farbrengens with no occasion in the data, newest first. Where the shiurim
 * page has the same occasion, the group links there.
 * params: where: expr; intro?: {he,en}; door?: {label, sub} (the home page's door)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { byOccasion, intro, monthKey, newestYearFirst, nowStamp, occasionOf, occId, params, partition, partRows, rowX } from './lib';

const farbrengens: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    partition(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }];
  },
  render(page, route, ctx) {
    const rows = partRows(ctx, route);
    const shiurim = partition(ctx).find((x) => x.route.module === 'site:shiurim');
    const shiurOcc = new Set(shiurim ? byOccasion(ctx, shiurim.rows).map(([sid]) => sid) : []);
    const secs: Sec[] = byOccasion(ctx, rows).map(([sid, rs]) => {
      const mk = monthKey(ctx, sid);
      const also = shiurim && shiurOcc.has(sid)
        ? `<a href="${esc(`${shiurim.href}#${occId(ctx, sid)}`)}">${ctx.b({ en: 'His shiurim for this day', he: 'שיעוריו ליום זה' })} <span aria-hidden="true">→</span></a>`
        : '';
      return {
        id: occId(ctx, sid),
        label: `${ctx.subjectHtml(sid)}${mk ? `<span class="kl-mk" data-month="${esc(mk)}">${nowStamp(ctx)}</span>` : ''}`,
        count: rs.length, hours: ctx.stats(rs).h,
        body: ctx.list(newestYearFirst(rs), { x: rowX }),
        ...(also ? { links: also } : {}),
      };
    });
    const other: RecordingDetail[] = newestYearFirst(rows.filter((r) => occasionOf(ctx, r) === null));
    if (other.length) secs.push({ id: 'o-other', label: ctx.b({ en: 'Other farbrengens', he: 'התוועדויות נוספות' }), count: other.length, hours: ctx.stats(other).h, body: `<p class="kl-gsub">${ctx.b({ en: 'No occasion in the data; newest first.', he: 'בלי מועד בנתונים; החדשות קודם.' })}</p>${ctx.list(other, { x: rowX })}` });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, params(route))}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default farbrengens;
