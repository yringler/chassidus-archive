/**
 * The framework `toc`, leaving out children that are not sections. Some works list their
 * maamarim (`piece:` subjects) beside their volumes (Sefer HaMaamarim Melukat): those cells
 * would duplicate the maamarim index, so `drop` leaves them out.
 * Named cells (volumes, front matter) are put in natural sid order (`v1` … `v6`; the data's
 * sibling order can put v5 first), and cells show the subject's short label where the data
 * gives one (`Subject.short`: "חלק א - תשרי-חשון" for "ספר המאמרים מלוקט - חלק א - …", whose
 * work the page already names).
 * params: those of `toc`, and `drop?: [sid…]` (a trailing * matches a prefix, e.g. "piece:*").
 */
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, pageHead, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { rowsUnder } from '../../../framework/modules/util';
import toc from '../../../framework/modules/toc/index';
import { afterHead, coursesOnHtml, oneTeacher, params, strList } from './lib';
import { openTexts } from '../../../framework/modules/follow-text';
import { home, intro, linkLine, nOf, yearSpan } from './rcs';
import { BOOK } from './text';

/** On the pages of Tehillim and its books: the way to the text, when there is one. */
function toText(ctx: SiteCtx, work: string): string {
  if (!/^(work|sec):tehillim/.test(work) || !openTexts(ctx, BOOK).length) return '';
  return linkLine(ctx, [{ href: `${ctx.base}/tehillim/text/`, label: ctx.b({ en: 'Follow along in the text, with Rashi', he: 'לעקוב בפנים, עם רש"י' }) }]);
}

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

/**
 * `shallow: true`: the work's children (the books of Tehillim) as cards, each linking to its own toc page with its
 * count, chapter range and years; the chapters are on those pages (a grid of 150 cells is too tall for one page).
 */
function shallow(title: Bilingual, route: RouteConfig, ctx: SiteCtx): string {
  const work = String(params(route)['work'] ?? '');
  const w = ctx.subject(work);
  const kids = w ? (ctx.model.children.get(w.i) ?? []).filter((k) => k.facet === 'section') : [];
  const all = rowsUnder(ctx, ctx.rows, work);
  const cards = kids.map((k) => {
    const rows = rowsUnder(ctx, ctx.rows, k.sid);
    if (!rows.length) return '';
    const r = ctx.routes.find((x) => x.module === 'site:toc' && x.params?.['work'] === k.sid && !x.path.includes(':'));
    const chs = (ctx.model.children.get(k.i) ?? []).filter((c) => c.facet === 'section');
    const ns = chs.map((c) => c.n).filter((n): n is number => typeof n === 'number');
    const taught = chs.filter((c) => rowsUnder(ctx, ctx.rows, c.sid).length).length;
    const range = ns.length ? `<span class="rcs-gsub">${ctx.b({ en: `Chapters ${Math.min(...ns)}–${Math.max(...ns)} · ${taught} of ${chs.length} taught`, he: `פרקים ${Math.min(...ns)}–${Math.max(...ns)} · ${taught} מתוך ${chs.length}` })}</span>` : '';
    const inner = `<span class="rcs-door-t">${ctx.subjectHtml(k.sid)}</span>${range}${nOf(ctx, rows)} ${yearSpan(ctx, rows)}`;
    return `<li>${r ? `<a class="rcs-door" href="${esc(ctx.base + r.path)}">${inner}</a>` : `<span class="rcs-door">${inner}</span>`}</li>`;
  }).join('');
  return `${pageHead(ctx, ctx.b(title), `${ctx.statsHtml(all)} ${yearSpan(ctx, all)}`)}${intro(ctx, params(route))}${toText(ctx, work)}<ol class="rcs-doors rcs-books">${cards}</ol>`;
}

const ryToc: ModuleDef = {
  name: 'site:toc',
  pages: (route, ctx) => toc.pages(route, ctx).map((pg) => {
    // params.up: the breadcrumb above this page (the URL's own folders are not always pages).
    const up = (route.params?.['up'] ?? []) as { href: string; label: Bilingual }[];
    if (!up.length) return pg;
    const trail: Crumb[] = [home(ctx), ...up.map((u) => ({ href: ctx.base + u.href, label: ctx.b(u.label) }))];
    return { ...pg, trail };
  }),
  render(page, route, ctx) {
    if (params(route)['shallow'] === true) return shallow(page.title, route, ctx);
    // Cells link to the `section` route of their parent; here that is `site:section`.
    const c = Object.create(ctx) as SiteCtx;
    c.href = (module, match, vars) => ctx.href(module === 'section' ? 'site:section' : module, match, vars) ?? ctx.href(module, match, vars);
    // Labels: the short label in each language that has one (the page names the work), else the label.
    c.subjectHtml = (sid) => {
      const s = ctx.subject(sid);
      return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid) : ctx.subjectHtml(sid);
    };
    let html = frontOrder(dropCells(toc.render(page, route, c), strList(params(route), 'drop')));
    // A nested group (a book of Tehillim) links to its own toc page where the site has one.
    for (const r of ctx.routes) {
      const w = r.params?.['work'];
      if (r.module !== 'site:toc' || typeof w !== 'string' || r === route || r.path.includes(':')) continue;
      const label = ctx.subjectHtml(w);
      html = html.split(`<section class="ms-toc-sub"><h2>${label} `).join(`<section class="ms-toc-sub"><h2><a href="${esc(ctx.base + r.path)}">${label}</a> `);
    }
    const work = String(params(route)['work'] ?? '');
    return afterHead(oneTeacher(ctx, html), work ? toText(ctx, work) + coursesOnHtml(ctx, work) : '');
  },
};
export default ryToc;
