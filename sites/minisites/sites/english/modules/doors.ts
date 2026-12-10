/**
 * english `site:doors`: a page of large cards, each a door to a shelf on this site or to the
 * English page of a sister site (/topics/ and /sefarim/ in english.md).
 * params:
 *   intro?: {he,en}
 *   doors: [{ href, label:{he,en}, sub?:{he,en}, where?: expr }]
 *          href starting with "/" + another slug is a sister site (marked as such); a relative
 *          href ("tanya/") is on this site. `where` counts the rows behind an in-site door.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';

interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown }

const doors: ModuleDef = {
  name: 'site:doors',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = route.params ?? {};
    const list = (Array.isArray(p['doors']) ? p['doors'] : []) as Door[];
    const intro = p['intro'] ? `<p class="page-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const cells = list.map((d) => {
      const abs = d.href.startsWith('/');
      const out = abs && !d.href.startsWith(`${ctx.base}/`);
      const href = abs ? d.href : `${ctx.base}${route.path}${d.href}`;
      const rows = d.where !== undefined ? ctx.filter(ctx.rows, d.where) : [];
      const stats = rows.length ? `<span class="ms-door-n">${ctx.statsHtml(rows)}</span>` : '';
      const tag = out ? `<span class="door-away"><span class="ui-en">On a sister site</span><span class="ui-he" lang="he" dir="rtl">באתר אחר באוסף</span> →</span>` : '';
      return `<li><a class="ms-door${out ? ' is-away' : ''}" href="${esc(href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}${stats}${tag}</a></li>`;
    });
    return `${pageHead(ctx, ctx.b(page.title))}${intro}<nav class="ms-doors big-doors"><ul>${cells.join('')}</ul></nav>`;
  },
};
export default doors;
