/**
 * The framework `calendar`, linking its days to this site's `site:days` pages (the calendar
 * looks for a `today` route by module name) and its month names to this module's own month pages.
 * params: those of `calendar`.
 */
import { type ModuleDef, type SiteCtx } from '../../../build/context';
import calendar from '../../../framework/modules/calendar/index';
import { oneTeacher } from './lib';

function dayCtx(ctx: SiteCtx): SiteCtx {
  const c = Object.create(ctx) as SiteCtx;
  Object.defineProperty(c, 'routes', { value: ctx.routes.map((r) => (r.module === 'site:days' ? { ...r, module: 'today' as const } : r.module === 'site:year' ? { ...r, module: 'calendar' as const } : r)) });
  c.href = (module, match, vars) => (module === 'today' ? ctx.href('site:days', match, vars) : module === 'calendar' ? ctx.href('site:year', match, vars) : ctx.href(module, match, vars));
  return c;
}

const year: ModuleDef = {
  name: 'site:year',
  pages: (route, ctx) => calendar.pages(route, dayCtx(ctx)),
  render: (page, route, ctx) => oneTeacher(ctx, calendar.render(page, route, dayCtx(ctx))),
};
export default year;
