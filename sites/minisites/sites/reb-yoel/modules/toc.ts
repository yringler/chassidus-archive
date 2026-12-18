/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and cells show the subject's short label where the data
 * gives one (`Subject.short`: "חלק א - תשרי-חשון" for "ספר המאמרים מלוקט - חלק א - …", whose
 * work the page already names).
 * params: those of `toc`, `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*"), and `whole?: true`:
 * below the grid, the rows filed under the work or one of its parts with no section of it (`work` set, no
 * `section` in the work's subtree: "כמה פרקים" classes, sichos on Igeres HaTeshuva as a whole), grouped by
 * their most specific work, so no row of the work is left without a page.
 */
import { bi, type ModuleDef, type SiteCtx } from '../../../build/context';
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

/** The work's rows with no section of it, by their most specific work (`whole: true`). */
function wholeWork(ctx: SiteCtx, work: string): string {
  const tree = subtree(ctx, work);
  const rows = rowsUnder(ctx, ctx.rows, work).filter((r) => !r.section.some((s) => tree.has(s)));
  const by = new Map<string, typeof rows>();
  for (const r of rows) {
    const ws = r.work.filter((w) => tree.has(w));
    const leaf = ws.find((w) => !ws.some((o) => o !== w && subtree(ctx, w).has(o))) ?? work;
    by.set(leaf, [...(by.get(leaf) ?? []), r]);
  }
  return [...by.entries()].sort((a, b) => (ctx.subject(a[0])?.ord ?? 0) - (ctx.subject(b[0])?.ord ?? 0)).map(([w, rs]) =>
    group(`${ctx.subjectHtml(w)}: ${bi('on the whole part, no chapter', 'על החלק בכלל, בלי פרק')}`, ctx.list(sortInClass(rs), { toolbar: false }), { count: rs.length, open: false })).join('');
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
    const html = frontOrder(dropCells(toc.render(page, route, c), strList(params(route), 'drop')));
    return oneTeacher(ctx, html + (params(route)['whole'] === true ? wholeWork(ctx, String(params(route)['work'])) : ''));
  },
};
export default ryToc;
