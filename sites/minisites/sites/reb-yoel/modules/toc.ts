/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and a cell label that repeats the work's name
 * ("ספר המאמרים מלוקט - חלק א - …") loses that prefix.
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*").
 */
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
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
    let html = frontOrder(dropCells(toc.render(page, route, c), strList(params(route), 'drop')));
    const w = ctx.subject(String(route.params?.['work'] ?? ''));
    if (w?.label_he) html = html.split(`>${esc(w.label_he)} - `).join('>');
    return oneTeacher(ctx, html);
  },
};
export default ryToc;
