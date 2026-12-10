/**
 * `site:calendar`: the framework `calendar`, linking each date to this site's day pages. Those
 * are `site:day` (the framework `today` with the luach's named days and Hebrew Rambam names,
 * _lib/day.ts), which the framework calendar does not know by name, so it is shown them as `today`.
 * Params: those of `calendar`.
 */
import type { ModuleDef, SiteCtx } from '../../../build/context';
import calendar from '../../../framework/modules/calendar/index';

function asToday(ctx: SiteCtx): SiteCtx {
  const view = Object.create(ctx) as SiteCtx;
  Object.defineProperty(view, 'routes', { value: ctx.routes.map((r) => (r.module === 'site:day' ? { ...r, module: 'today' as const } : r)) });
  return view;
}

const cal: ModuleDef = {
  name: 'site:calendar',
  pages: (route, ctx) => calendar.pages(route, asToday(ctx)),
  render: (page, route, ctx) => calendar.render(page, route, asToday(ctx)),
};
export default cal;
