/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and cells show the subject's short label where the data
 * gives one (`Subject.short`: "חלק א - תשרי-חשון" for "ספר המאמרים מלוקט - חלק א - …", whose
 * work the page already names).
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*"),
 *   `whole?: true` (below the grid, the rows filed under a part of the work with no chapter of it: the weekly shiur on
 *   Igeres HaKodesh, whose letter the data does not give), `grid?: true` (numbered parts as a compact grid of chapter numbers, an index of the part).
 */
import { bi, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RecordingDetail } from '@tlt/data/types';
import toc from '../../../framework/modules/toc/index';
import { group, rowsUnder, sortInClass, subtree } from '../../../framework/modules/util';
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

/** The work's rows with no section of it, by their most specific work. */
function whole(ctx: SiteCtx, work: string): string {
  const tree = subtree(ctx, work);
  const by = new Map<string, RecordingDetail[]>();
  for (const r of rowsUnder(ctx, ctx.rows, work)) {
    if (r.section.some((s) => tree.has(s))) continue;
    const leaf = r.work.filter((w) => tree.has(w)).sort((a, b) => b.length - a.length)[0] ?? work;
    by.set(leaf, [...(by.get(leaf) ?? []), r]);
  }
  return [...by].map(([w, rs]) => group(`${ctx.subjectHtml(w)}: ${bi('the chapter is not given', 'הפרק לא צוין')}`, ctx.list(sortInClass(rs), { toolbar: false }), { count: rs.length, open: false })).join('');
}

const ryToc: ModuleDef = {
  name: 'site:toc',
  pages: (route, ctx) => toc.pages(route, ctx),
  render(page, route, ctx) {
    // Cells link to the `section` route of their parent; here that is `site:section`.
    const c = Object.create(ctx) as SiteCtx;
    c.href = (module, match, vars) => ctx.href(module === 'section' ? 'site:section' : module, match, vars) ?? ctx.href(module, match, vars);
    // Labels: the short label in each language that has one (the page names the work), else the label.
    c.subjectHtml = (sid) => {
      const s = ctx.subject(sid);
      return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid) : ctx.subjectHtml(sid);
    };
    let html = frontOrder(dropCells(toc.render(page, route, c), strList(params(route), 'drop')));
    // A numbered part is a grid of chapter cells, each linking its own page: an index of the
    // part, drawn small (theme.css), and marked as such for the page checks (`[data-grid]`).
    if (params(route)['grid'] === true) html = html.replace(/<ul class="ms-toc-grid"/g, '<ul class="ms-toc-grid rl-toc-grid" data-sec-index data-grid="parts"');
    if (params(route)['whole'] === true) html += whole(ctx, String(params(route)['work']));
    return oneTeacher(ctx, html);
  },
};
export default ryToc;
