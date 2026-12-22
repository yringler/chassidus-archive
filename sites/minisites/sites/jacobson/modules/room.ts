/**
 * jacobson's hub of one room (his Yiddish, his Hebrew, his other English classes): its doors, each counting exactly the
 * rows of the page it opens.
 * params:
 *   where: expr                 every row of the room
 *   rtl?: true                  Hebrew type for the titles
 *   intro?: {he,en}
 *   doors: [{href, label, sub?}]  each href a route of this site with a `where` param; its count is that route's rows
 *
 * The build fails when a row of the room is on no door's page or on two.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { bil, params, t2 } from './lib';

interface DoorP { href: string; label: unknown; sub?: unknown }

export function doorRows(ctx: SiteCtx, href: string): RecordingDetail[] {
  const r = ctx.routes.find((x) => x.path === href);
  if (!r) throw new Error(`jacobson: no route ${href}`);
  return ctx.filter(ctx.rows, params(r)['where']);
}

function check(ctx: SiteCtx, hub: string, all: RecordingDetail[], doors: DoorP[]): void {
  const seen = new Map<string, string>();
  for (const d of doors) {
    for (const r of doorRows(ctx, d.href)) {
      const was = seen.get(r.id);
      if (was) throw new Error(`jacobson ${hub}: row ${r.id} is on ${was} and ${d.href}`);
      seen.set(r.id, d.href);
    }
  }
  const missing = all.filter((r) => !seen.has(r.id));
  if (missing.length) throw new Error(`jacobson ${hub}: ${missing.length} rows are on no page (${missing.slice(0, 5).map((r) => r.id).join(', ')})`);
  if (seen.size !== all.length) throw new Error(`jacobson ${hub}: the doors hold ${seen.size} rows, the hub ${all.length}`);
}

const room: ModuleDef = {
  name: 'site:room',
  pages(route, ctx) {
    const p = params(route);
    check(ctx, route.path, ctx.filter(ctx.rows, p['where']), (p['doors'] ?? []) as DoorP[]);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const all = ctx.filter(ctx.rows, p['where']);
    const intro = bil(p['intro']);
    const doors = ((p['doors'] ?? []) as DoorP[]).map((d) => {
      const rows = doorRows(ctx, d.href);
      const lab = bil(d.label);
      const sub = bil(d.sub);
      return `<li><a class="ms-door jc-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${lab ? ctx.b(lab) : esc(d.href)}</span>${sub ? `<span class="ms-door-sub">${ctx.b(sub)}</span>` : ''}<span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>`;
    }).join('');
    const back = `<p class="jc-back"><a href="${esc(ctx.base + '/')}">${t2('The Tanya course is on the home page', 'הקורס בתניא בדף הבית')}</a></p>`;
    return `<div class="${p['rtl'] === true ? 'jc-yi' : ''}"><header class="ms-pagehead"><h1>${ctx.b(page.title)}</h1><p class="ms-sub">${ctx.statsHtml(all)}</p></header>${intro ? `<p class="jc-intro">${ctx.b(intro)}</p>` : ''}<nav class="ms-doors jc-doors"><ul>${doors}</ul></nav>${back}</div>`;
  },
};
export default room;
