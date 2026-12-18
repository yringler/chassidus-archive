/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) follow the data's sibling order (`Subject.ord`), and cells
 * show the subject's short label where the data gives one (`Subject.short`: "חלק א - תשרי-חשון"
 * for "ספר המאמרים מלוקט חלק א - …", whose work the page already names).
 * With `drop`, the grid is built here with the dropped children left out first, so a section
 * whose children are all dropped is a cell and not an empty heading (see `grid`).
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*");
 *   `links?: [{href, label:{he,en}, collection?: true}]` a line of links under the heading (site paths;
 *   `collection: true` for a path of the collection, another mini-site).
 *
 * Or, in place of `work`, a facet: `facet: "parsha"`. The page is then every subject of that facet that
 * has rows, under its parent (the parshiyos under their Chumash: `Subject.parent`, both in `Subject.ord`
 * order), each a named cell linking to the `site:section` route with the same `facet`. A subject with
 * no parent is a cell of its own group at the end. `hide_empty` is implied (only subjects with rows).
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

function isDropped(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

/** A section's page: the `site:section` route whose `work` is the section's parent. */
function sectionHref(ctx: SiteCtx, parentSid: string, sid: string): string | null {
  return ctx.href('site:section', (p) => p['work'] === parentSid, { n: ctx.sectionKey(sid) });
}

/** A facet subject's page: the `site:section` route with the same `facet`. */
function facetHref(ctx: SiteCtx, facet: string, sid: string): string | null {
  return ctx.href('site:section', (p) => p['facet'] === facet, { n: ctx.sectionKey(sid) });
}

/** The framework toc cell, linking to `site:section` (`to`: the page of a facet subject instead). */
function cell(ctx: SiteCtx, s: Subject, parentSid: string, hideEmpty: boolean, to?: (sid: string) => string | null): string {
  const rows = rowsUnder(ctx, ctx.rows, s.sid);
  if (!rows.length && hideEmpty) return '';
  const n = numericTail(s.sid);
  const href = rows.length ? (to ? to(s.sid) : sectionHref(ctx, parentSid, s.sid)) : null;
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

/** The subjects of a facet that have rows, grouped under their parents, both in `Subject.ord` order. */
export function facetTree(ctx: SiteCtx, facet: string): { parent: Subject | null; kids: Subject[] }[] {
  return ctx.cache(`wx:facetTree:${facet}`, () => {
    const by = new Map<number | null, Subject[]>();
    for (const s of ctx.model.subjects) {
      if (!s || s.facet !== facet || !rowsUnder(ctx, ctx.rows, s.sid).length) continue;
      by.set(s.parent, [...(by.get(s.parent) ?? []), s]);
    }
    const ord = (i: number | null) => (i === null ? 1e9 : ctx.model.subjects[i]?.ord ?? 1e8);
    return [...by.entries()]
      .sort((a, b) => ord(a[0]) - ord(b[0]))
      .map(([i, kids]) => ({ parent: i === null ? null : ctx.model.subjects[i] ?? null, kids: kids.sort((a, b) => a.ord - b.ord || a.sid.localeCompare(b.sid)) }));
  });
}

/** `facet` mode: a group per parent, its subjects as named cells. */
function facetBody(ctx: SiteCtx, facet: string): string {
  const to = (sid: string) => facetHref(ctx, facet, sid);
  return facetTree(ctx, facet).map(({ parent, kids }) => {
    const cells = kids.map((k) => cell(ctx, k, parent?.sid ?? '', true, to)).join('');
    const rows = kids.flatMap((k) => rowsUnder(ctx, ctx.rows, k.sid));
    const name = parent ? ctx.subjectHtml(parent.sid) : ctx.t('other');
    return `<section class="ms-toc-sub" id="${esc(`c-${parent ? ctx.sectionKey(parent.sid) : 'other'}`)}"><h2>${name} ${ctx.statsHtml([...new Set(rows)])}</h2><ul class="ms-toc-front">${cells}</ul></section>`;
  }).join('');
}

const ryToc: ModuleDef = {
  name: 'site:toc',
  pages(route, ctx) {
    const facet = params(route)['facet'];
    if (typeof facet === 'string') return [{ path: route.path, vars: {}, title: route.title ?? { he: facet, en: facet } }];
    return toc.pages(route, ctx);
  },
  render(page, route, ctx) {
    const facet = params(route)['facet'];
    if (typeof facet === 'string') {
      const rows = ctx.rows.filter((r) => r.f.some((i) => ctx.model.subjects[i]?.facet === facet));
      const body = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows, true)) + `<div class="ms-toc">${facetBody(ctx, facet)}</div>`;
      return withLinks(ctx, route, oneTeacher(ctx, body));
    }
    // Cells link to the `section` route of their parent; here that is `site:section`.
    const c = Object.create(ctx) as SiteCtx;
    c.href = (module, match, vars) => ctx.href(module === 'section' ? 'site:section' : module, match, vars) ?? ctx.href(module, match, vars);
    // Labels: the short label in each language that has one (the page names the work), else the label.
    c.subjectHtml = (sid) => {
      const s = ctx.subject(sid);
      return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid) : ctx.subjectHtml(sid);
    };
    const pats = strList(params(route), 'drop');
    const work = String(params(route)['work']);
    const ws = ctx.subject(work);
    const body = pats.length && ws
      ? pageHead(ctx, ctx.subjectHtml(work), ctx.statsHtml(rowsUnder(ctx, ctx.rows, work), true)) + `<div class="ms-toc">${grid(c, ws, bool(params(route), 'hide_empty', false), 0, pats)}</div>`
      : dropCells(toc.render(page, route, c), pats);
    const html = oneTeacher(ctx, body);
    return withLinks(ctx, route, html);
  },
};
export default ryToc;

/** `links` route param: a line of site-relative links under the page heading. */
export function withLinks(ctx: SiteCtx, route: { params?: Record<string, unknown> }, html: string): string {
  const links = (Array.isArray(route.params?.['links']) ? route.params['links'] : []) as { href: string; label: Bilingual; collection?: boolean }[];
  if (!links.length) return html;
  const line = `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(l.collection ? l.href : ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>`;
  const at = html.indexOf('</header>');
  return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
}
