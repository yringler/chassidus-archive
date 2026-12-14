/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and cells show the subject's short label where the data
 * gives one (`Subject.short`: "חלק א - תשרי-חשון" for "ספר המאמרים מלוקט - חלק א - …", whose
 * work the page already names).
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*");
 *   `labels?: {sid: {he,en}}` hand-written cell labels where the data's label is wrong (see
 *   wechter.md "Data gaps"); `links?: [{href, label:{he,en}}]` a line of links under the heading.
 */
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import toc from '../../../framework/modules/toc/index';
import { oneTeacher, params, strList } from './lib';

export function dropCells(html: string, pats: string[]): string {
  if (!pats.length) return html;
  return html.replace(/<li class="ms-cell[^"]*" data-sid="([^"]*)">.*?<\/li>/gs, (all, sid: string) => {
    const s = sid.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    return pats.some((x) => (x.endsWith('*') ? s.startsWith(x.slice(0, -1)) : s === x)) ? '' : all;
  }).replace(/<ul class="ms-toc-front" aria-label="front matter"><\/ul>/g, '');
}

function frontOrder(html: string): string {
  return html.replace(/(<ul class="ms-toc-front"[^>]*>)(.*?)(<\/ul>)/gs, (_a, open: string, body: string, close: string) => {
    const cells = body.match(/<li class="ms-cell[^"]*" data-sid="[^"]*">.*?<\/li>/gs) ?? [];
    const sid = (c: string) => /data-sid="([^"]*)"/.exec(c)?.[1] ?? '';
    cells.sort((a, b) => sid(a).localeCompare(sid(b), 'en', { numeric: true }));
    return open + cells.join('') + close;
  });
}

const ryToc: ModuleDef = {
  name: 'site:toc',
  pages: (route, ctx) => toc.pages(route, ctx),
  render(page, route, ctx) {
    // Cells link to the `section` route of their parent; here that is `site:section`.
    const c = Object.create(ctx) as SiteCtx;
    c.href = (module, match, vars) => ctx.href(module === 'section' ? 'site:section' : module, match, vars) ?? ctx.href(module, match, vars);
    // Labels: the short label in each language that has one (the page names the work), else the label.
    const labels = labelMap(route);
    c.subjectHtml = (sid) => {
      const l = labels[sid];
      if (l) return ctx.b(l);
      const s = ctx.subject(sid);
      return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid) : ctx.subjectHtml(sid);
    };
    const html = oneTeacher(ctx, frontOrder(dropCells(toc.render(page, route, c), strList(params(route), 'drop'))));
    return withLinks(ctx, route, html);
  },
};
export default ryToc;

/** `labels` route param: hand-written labels by subject sid. */
export function labelMap(route: { params?: Record<string, unknown> }): Record<string, Bilingual> {
  const l = route.params?.['labels'];
  return l && typeof l === 'object' ? (l as Record<string, Bilingual>) : {};
}

/** `links` route param: a line of site-relative links under the page heading. */
export function withLinks(ctx: SiteCtx, route: { params?: Record<string, unknown> }, html: string): string {
  const links = (Array.isArray(route.params?.['links']) ? route.params['links'] : []) as { href: string; label: Bilingual }[];
  if (!links.length) return html;
  const line = `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>`;
  const at = html.indexOf('</header>');
  return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
}
