/**
 * `/history/`: the rooms of talks (lib.rooms, from his playlists), the Rebbe and family first and in a block of their
 * own. `/history/:room/`: one room, by the year posted, newest first; a room with `order` "series" is one series in its order.
 * params (index): intro: {he,en}; rooms: [{key, label, playlists?: [pn], source?: src, genre?: sid, rest?: true, first?: true, order?: "series"}]
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { runSections, sections } from '../../../framework/modules/util';
import { checkReach, groupBy, intro, list, params, postedYear, progress, rooms, talkRows } from './lib';

const mod: ModuleDef = {
  name: 'site:history',
  pages(route, ctx) {
    checkReach(ctx);
    if (!route.path.includes(':room')) return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    const trail = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: `${ctx.base}/history/`, label: ctx.b({ en: 'History and people', he: 'תולדות ואנשים' }) }];
    return rooms(ctx).map((x) => ({ path: route.path.replace(':room', x.room.key), vars: { room: x.room.key }, title: x.room.label, data: x.room.key, trail }));
  },
  render(page, route, ctx) {
    const rs = rooms(ctx);
    if (typeof page.data !== 'string') {
      const door = (x: (typeof rs)[number]) => `<li><a class="ms-door" href="${esc(`${ctx.base}/history/${x.room.key}/`)}"><span class="ms-door-t">${ctx.b(x.room.label)}</span><span class="ms-door-n">${ctx.statsHtml(x.rows)}</span></a></li>`;
      const nav = (first: boolean) => `<nav class="ms-doors${first ? ' df-first' : ''}"><ul>${rs.filter((x) => !!x.room.first === first).map(door).join('')}</ul></nav>`;
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(talkRows(ctx)))}${intro(ctx, params(route))}${nav(true)}${nav(false)}`;
    }
    const x = rs.find((r) => r.room.key === page.data);
    if (!x) return '';
    const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(x.rows));
    if (x.room.order === 'series') return `${head}<div data-ms-queue data-ms-course data-ms-marks>${progress(ctx, `room-${x.room.key}`, x.rows)}${runSections(ctx, x.rows, (r) => list(ctx, r), { openFirst: true })}</div>`;
    const ys = [...groupBy(x.rows, postedYear)].sort((a, b) => b[0].localeCompare(a[0]));
    const secs = ys.map(([y, r]) => ({ id: `y-${y}`, label: ctx.b({ en: `Posted in ${y}`, he: `פורסם ב־${y}` }), count: r.length, hours: ctx.stats(r).h, body: list(ctx, r) }));
    return `${head}<div data-ms-queue>${sections(ctx, secs)}</div>`;
  },
};
export default mod;
