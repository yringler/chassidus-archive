/**
 * Any framework module, with a line of links under its page heading (e.g. the niggunim
 * queue linking to its albums and back).
 * params: `inner: "<module>"`, `links: [{href, label:{he,en}}]` (site-relative), and the
 * inner module's own params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { MODULE_DEFS } from '../../../framework/modules/index';
import { oneTeacher } from './lib';

/** Links the inner module makes to its own kind of route also find `site:plus` routes wrapping it. */
function wrapCtx(ctx: SiteCtx): SiteCtx {
  const c = Object.create(ctx) as SiteCtx;
  c.href = (module, match = () => true, vars = {}) => ctx.href(module, match, vars) ?? ctx.href('site:plus', (q) => q['inner'] === module && match(q), vars);
  return c;
}

function inner(route: RouteConfig): [ModuleDef, RouteConfig] {
  const name = String(route.params?.['inner'] ?? '');
  const m = MODULE_DEFS[name];
  if (!m) throw new Error(`site:plus: params.inner "${name}" is not a framework module`);
  return [m, { ...route, module: name as RouteConfig['module'] }];
}

const plus: ModuleDef = {
  name: 'site:plus',
  pages(route, ctx) {
    const [m, r] = inner(route);
    return m.pages(r, wrapCtx(ctx));
  },
  render(page, route, ctx) {
    const [m, r] = inner(route);
    const html = oneTeacher(ctx, m.render(page, r, wrapCtx(ctx)));
    const links = (Array.isArray(route.params?.['links']) ? route.params['links'] : []) as { href: string; label: Bilingual }[];
    if (!links.length) return html;
    const line = `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>`;
    const at = html.indexOf('</header>');
    return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
  },
};
export default plus;
