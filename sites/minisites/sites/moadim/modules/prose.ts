/**
 * The framework's `prose` inside a wrapper that gives the page the visitor's month colour
 * (`data-ms-local` with site.json `local_date`, see theme.css). params: those of `prose`.
 */
import type { ModuleDef } from '../../../build/context';
import prose from '../../../framework/modules/prose/index';

const moProse: ModuleDef = {
  name: 'site:prose',
  pages: (route, ctx) => prose.pages(route, ctx),
  render: (page, route, ctx) => `<div class="mo-prose" data-ms-local>${prose.render(page, route, ctx)}</div>`,
};
export default moProse;
