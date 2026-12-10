/**
 * The framework's `prose` inside a wrapper that gives the page the build month's colour
 * (every moadim page carries `data-ms-month`, see theme.css). params: those of `prose`.
 */
import type { ModuleDef } from '../../../build/context';
import prose from '../../../framework/modules/prose/index';
import { hdOf, mmOf, todayIso } from './lib';

const moProse: ModuleDef = {
  name: 'site:prose',
  pages: (route, ctx) => prose.pages(route, ctx),
  render: (page, route, ctx) => `<div class="mo-prose" data-ms-month="${mmOf(hdOf(todayIso(ctx)))}">${prose.render(page, route, ctx)}</div>`,
};
export default moProse;
