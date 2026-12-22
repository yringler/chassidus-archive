/**
 * `site:parsha`: the framework `today` module by parsha, its cards' rows named by door (doors.ts `resolveDoor`).
 * params: those of `today`; a card may say `door` instead of `where`.
 */
import type { RouteConfig } from '../../../build/config';
import type { ModuleDef, SiteCtx } from '../../../build/context';
import today from '../../../framework/modules/today/index';
import { resolveDoor } from './doors';

const at = (ctx: SiteCtx, route: RouteConfig): RouteConfig => ({
  ...route, params: { ...route.params, cards: ((route.params?.['cards'] ?? []) as Record<string, unknown>[]).map((c) => resolveDoor(ctx, c)) },
});
const mod: ModuleDef = {
  name: 'site:parsha',
  pages: (route, ctx) => today.pages(at(ctx, route), ctx),
  render: (page, route, ctx) => today.render(page, at(ctx, route), ctx),
};
export default mod;
