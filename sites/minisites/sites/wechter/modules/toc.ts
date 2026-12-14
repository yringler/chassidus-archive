/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and cells show the subject's short label where the data
 * gives one (`Subject.short`: "חלק א - תשרי-חשון" for "ספר המאמרים מלוקט - חלק א - …", whose
 * work the page already names).
 * With `drop`, the grid is built here with the dropped children left out first, so a section
 * whose children are all dropped is a cell and not an empty heading (see `grid`).
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*");
 *   `labels?: {sid: {he,en}}` hand-written cell labels where the data's label is wrong (see
 *   wechter.md "Data gaps"); `links?: [{href, label:{he,en}}]` a line of links under the heading.
 */
import type { Bilingual, Subject } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import toc from '../../../framework/modules/toc/index';
import { bigNumber, bool, numericTail, rowsUnder } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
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

function isDropped(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

/** A section's page: the `site:section` route whose `work` is the section's parent. */
function sectionHref(ctx: SiteCtx, parentSid: string, sid: string): string | null {
  return ctx.href('site:section', (p) => p['work'] === parentSid, { n: ctx.sectionKey(sid) });
}

/** The framework toc cell, linking to `site:section`. */
function cell(ctx: SiteCtx, s: Subject, parentSid: string, hideEmpty: boolean): string {
  const rows = rowsUnder(ctx, ctx.rows, s.sid);
  if (!rows.length && hideEmpty) return '';
  const n = numericTail(s.sid);
  const href = rows.length ? sectionHref(ctx, parentSid, s.sid) : null;
  const mark = n !== null ? `<span class="ms-cell-num">${bigNumber(n, s.sid)}</span>` : `<span class="ms-cell-label">${ctx.subjectHtml(s.sid)}</span>`;
  const meta = rows.length ? `<span class="ms-cell-meta"><span class="ms-n">${num(ctx.stats(rows).n)}</span></span>` : `<span class="ms-cell-meta ms-empty">${ctx.t('missing')}</span>`;
  const label = n !== null ? `<span class="ms-cell-sub">${ctx.subjectHtml(s.sid)}</span>` : '';
  const inner = `${mark}${label}${meta}`;
  return `<li class="ms-cell${rows.length ? '' : ' ms-cell-empty'}" data-sid="${esc(s.sid)}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
}

/**
 * The framework toc grid with `drop` applied first: a section whose only children are dropped
 * (Melukat volumes, Sefer HaMaamarim years, whose children are maamarim) is a cell, not an
 * empty heading, and a group heading links to its own page where the site has one.
 */
function grid(ctx: SiteCtx, parent: Subject, hideEmpty: boolean, depth: number, pats: string[]): string {
  const kidsOf = (s: Subject) => (ctx.model.children.get(s.i) ?? []).filter((k) => !isDropped(k.sid, pats));
  const kids = kidsOf(parent);
  const nested = kids.filter((k) => kidsOf(k).length);
  const leaves = kids.filter((k) => !kidsOf(k).length);
  const numbered = leaves.filter((k) => numericTail(k.sid) !== null).sort((a, b) => (numericTail(a.sid) ?? 0) - (numericTail(b.sid) ?? 0));
  const front = leaves.filter((k) => numericTail(k.sid) === null);
  const out: string[] = [];
  const fr = front.map((k) => cell(ctx, k, parent.sid, hideEmpty)).join('');
  if (fr) out.push(`<ul class="ms-toc-front" aria-label="front matter">${fr}</ul>`);
  const g = numbered.map((k) => cell(ctx, k, parent.sid, hideEmpty)).join('');
  if (g) out.push(`<ul class="ms-toc-grid">${g}</ul>`);
  for (const k of nested) {
    const rows = rowsUnder(ctx, ctx.rows, k.sid);
    if (!rows.length && hideEmpty) continue;
    const body = grid(ctx, k, hideEmpty, depth + 1, pats);
    if (!body) continue;
    const h = depth === 0 ? 'h2' : 'h3';
    const href = sectionHref(ctx, parent.sid, k.sid);
    const name = href ? `<a href="${esc(href)}">${ctx.subjectHtml(k.sid)}</a>` : ctx.subjectHtml(k.sid);
    out.push(`<section class="ms-toc-sub"><${h}>${name} ${ctx.statsHtml(rows)}</${h}>${body}</section>`);
  }
  return out.join('');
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
    const pats = strList(params(route), 'drop');
    const work = String(params(route)['work']);
    const ws = ctx.subject(work);
    const body = pats.length && ws
      ? pageHead(ctx, ctx.subjectHtml(work), ctx.statsHtml(rowsUnder(ctx, ctx.rows, work), true)) + `<div class="ms-toc">${grid(c, ws, bool(params(route), 'hide_empty', false), 0, pats)}</div>`
      : dropCells(toc.render(page, route, c), pats);
    const html = oneTeacher(ctx, frontOrder(body));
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
