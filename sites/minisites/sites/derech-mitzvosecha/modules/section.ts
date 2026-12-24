/**
 * One mitzvah's classes: the framework `section`, with previous and next in the order of the printed sefer
 * (data/order.json) and not by the label's first letter, which is the only order the data has for them.
 * params: those of `section`.
 */
import section from '../../../framework/modules/section/index';
import { withAids } from '../../../framework/modules/aids';
import { need } from '../../../framework/modules/util';
import type { ModuleDef } from '../../../build/context';
import { mitzvos } from './toc';

const mitzvah: ModuleDef = {
  name: 'site:section',
  pages(route, ctx) {
    // The framework module keeps its list of siblings under this key: filled here first, it follows our order.
    const work = need(route.params ?? {}, 'work', 'site:section');
    ctx.cache(`sections:${work}`, () => mitzvos(ctx, work));
    return section.pages(route, ctx);
  },
  render: (page, route, ctx) => withAids(ctx, (page.data as { sid: string }).sid, section.render(page, route, ctx)),
};
export default mitzvah;
