/** `/nigunim/`: the nigunim he sings and explains (lib.nigunim), by the year posted, newest first. params: intro: {he,en} */
import { pageHead, type ModuleDef } from '../../../build/context';
import { byYear, checkReach, intro, nigunim, params } from './lib';

const mod: ModuleDef = {
  name: 'site:nigunim',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const rows = nigunim(ctx);
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, params(route))}${byYear(ctx, rows)}`;
  },
};
export default mod;
