/**
 * tanya's toc: the framework `toc`, plus two things the spec asks for.
 * - The front-matter cells (דף השער, הקדמת המלקט …) sit under one "Front matter" label.
 * - Section sids listed in `params.drop` are left out. `sec:tanya/likkutei_amarim:v1` holds three
 *   Otzer rows titled "הקדמת המלקט חלק א/ב/ג" (the "חלק א" was read as volume 1); all three
 *   also carry `הקדמת_המלקט`, so the v1 cell is a duplicate of that one.
 * - Cells link to the chapter routes, which are `site:section` here (./section.ts).
 * params: those of `toc`, and `drop?: [sid, …]`.
 */
import type { ModuleDef, SiteCtx } from '../../../build/context';
import toc from '../../../framework/modules/toc/index';

const FRONT = { en: 'Front matter', he: 'פתיחה' };

const tanyaToc: ModuleDef = {
  name: 'site:toc',
  pages: (route, ctx) => toc.pages(route, ctx),
  render(page, route, ctx) {
    const c = Object.create(ctx) as SiteCtx;
    c.href = (module, match, vars) => ctx.href(module === 'section' ? 'site:section' : module, match, vars) ?? ctx.href(module, match, vars);
    let html = toc.render(page, route, c);
    const drop = Array.isArray(route.params?.['drop']) ? (route.params['drop'] as unknown[]).map(String) : [];
    for (const sid of drop) {
      const re = new RegExp(`<li class="ms-cell[^"]*" data-sid="${sid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">.*?</li>`, 's');
      html = html.replace(re, '');
    }
    html = html.replace('<ul class="ms-toc-front"', `<h2 class="ms-toc-fronthead">${ctx.b(FRONT)}</h2><ul class="ms-toc-front"`);
    return html;
  },
};
export default tanyaToc;
