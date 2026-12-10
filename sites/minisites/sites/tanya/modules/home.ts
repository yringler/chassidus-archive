/**
 * tanya's home: the framework `home`, with a link under the hero to today's daily-Tanya portion
 * on the sister site `yomi` (tanya.md, "Link to today's portion in yomi"). The Worker's
 * /yomi/today redirect picks the visitor's day, so the link stays right without a rebuild.
 * params: those of `home`, and `today?: {href, label: {he,en}}`.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';

const tanyaHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const html = home.render(page, route, ctx);
    const t = route.params?.['today'] as { href?: unknown; label?: Bilingual } | undefined;
    if (!t || typeof t.href !== 'string' || !t.label) return html;
    const link = `<p class="ms-today-link"><a class="ms-btn" href="${esc(t.href)}">${ctx.b(t.label)} <span aria-hidden="true">→</span></a></p>`;
    const at = html.indexOf('</header>');
    return at < 0 ? link + html : html.slice(0, at + 9) + link + html.slice(at + 9);
  },
};
export default tanyaHome;
