/**
 * (Copied from reb-yoel's site:index, less its Sefer HaMaamarim decade outline, which no list
 * here needs; a work's page may also be a `site:grouped` route with `params.work`.)
 * A board of one facet (the teacher's sefarim) and a shelf per value.
 *
 * Without `:key` in the path: a numbered board of the values with "N classes · N hours";
 * with `by: "work"` a work's parts sit under it. A value that has a `toc` / `site:toc` route of
 * its own (or whose parent has one), or a `site:grouped` route for it, links there; the others link to this module's `:key` route
 * with the same `by` and `where`.
 * With `:key`: the framework `shelf` for one value, built only for values the board links to.
 *
 * params:
 *   by: "work" | "topic"
 *   where?: expr
 *   min?: 1              values with fewer rows are left out
 *   skip?: [sid…]        values left out (a trailing * matches a prefix); tag: sids are always left out
 *   first?: [prefix…]    values starting with these come first (in this order), then by count
 *   extra?: [{href, label:{he,en}, sub?:{he,en}, where?: expr}]   more entries at the end of the board
 *   intro?: {he,en}
 *   sort, chips, text_filter, outline: passed to `shelf` on the :key pages
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import shelf from '../../../framework/modules/shelf/index';
import { rowsUnder } from '../../../framework/modules/util';
import { findRoute, oneTeacher, params, strList, type Params } from './lib';

type By = 'work' | 'topic';

function byOf(p: Params): By {
  const b = p['by'];
  if (b !== 'work' && b !== 'topic') throw new Error('site:index: params.by must be "work" or "topic"');
  return b;
}

function matches(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

/** Rows per value, after `where`, `skip` and `min`. */
function values(ctx: SiteCtx, p: Params): Map<string, RecordingDetail[]> {
  return ctx.cache(`ry:index:${JSON.stringify([p['by'], p['where'] ?? null, p['skip'] ?? null, p['min'] ?? 1])}`, () => {
    const by = byOf(p);
    const skip = strList(p, 'skip');
    const min = typeof p['min'] === 'number' ? p['min'] : 1;
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, p['where'])) {
      for (const k of by === 'work' ? r.work : r.topics) {
        if (k.startsWith('tag:') || matches(k, skip)) continue;
        const l = m.get(k) ?? [];
        l.push(r);
        m.set(k, l);
      }
    }
    for (const [k, l] of m) if (l.length < min) m.delete(k);
    return m;
  });
}

/** The toc route that covers a work (its own or its nearest ancestor's), as an absolute href. */
function tocHref(ctx: SiteCtx, sid: string): string | null {
  for (let s = sid; ; ) {
    const r = findRoute(ctx, 'toc', (q) => q['work'] === s) ?? findRoute(ctx, 'site:toc', (q) => q['work'] === s) ?? findRoute(ctx, 'site:grouped', (q) => q['work'] === s);
    if (r && !r.path.includes(':')) return ctx.base + r.path;
    const cut = s.lastIndexOf('/');
    if (cut < 0) return null;
    s = s.slice(0, cut);
  }
}

/** Whether a work's page is a `toc` / `site:toc` route (its own or its nearest ancestor's). */
function tocOnly(ctx: SiteCtx, sid: string): boolean {
  for (let s = sid; ; ) {
    if (findRoute(ctx, 'site:grouped', (q) => q['work'] === s)) return false;
    const r = findRoute(ctx, 'toc', (q) => q['work'] === s) ?? findRoute(ctx, 'site:toc', (q) => q['work'] === s);
    if (r && !r.path.includes(':')) return true;
    const cut = s.lastIndexOf('/');
    if (cut < 0) return false;
    s = s.slice(0, cut);
  }
}

function keyRoute(ctx: SiteCtx, p: Params): RouteConfig | undefined {
  return ctx.routes.find((r) => r.module === 'site:index' && r.path.includes(':key') && r.params?.['by'] === p['by'] && JSON.stringify(r.params?.['where'] ?? null) === JSON.stringify(p['where'] ?? null));
}

function keyHref(ctx: SiteCtx, p: Params, sid: string): string | null {
  const r = keyRoute(ctx, p);
  return r ? ctx.base + r.path.replace(':key', encodeURIComponent(ctx.sectionKey(sid))) : null;
}

function ordered(ctx: SiteCtx, p: Params, m: Map<string, RecordingDetail[]>): string[] {
  const first = strList(p, 'first');
  const rank = (s: string) => {
    const i = first.findIndex((x) => s.startsWith(x));
    return i < 0 ? first.length : i;
  };
  return [...m.keys()].sort((a, b) => rank(a) - rank(b) || (m.get(b)?.length ?? 0) - (m.get(a)?.length ?? 0) || a.localeCompare(b));
}

function entry(ctx: SiteCtx, href: string | null, label: string, rows: RecordingDetail[] | null, sub = ''): string {
  const n = rows ? `<span class="ry-board-n">${ctx.statsHtml(rows)}</span>` : '';
  const inner = `<span class="ry-board-t">${label}</span>${n}`;
  return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}${sub}</li>`;
}

const ryIndex: ModuleDef = {
  name: 'site:index',
  pages(route, ctx) {
    const p = params(route);
    const by = byOf(p);
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    const m = values(ctx, p);
    const own = new Set([...m.keys()].filter((k) => by !== 'work' || tocHref(ctx, k) === null));
    return shelf.pages({ ...route, params: { ...p, by } }, ctx).filter((pg) => own.has((pg.data as { key: string | null }).key ?? ''));
  },
  render(page, route, ctx) {
    const p = params(route);
    const by = byOf(p);
    if (route.path.includes(':key')) return oneTeacher(ctx, shelf.render(page, { ...route, params: { ...p, by } }, ctx));
    const m = values(ctx, p);
    const keys = ordered(ctx, p, m);
    const link = (k: string) => (by === 'work' ? tocHref(ctx, k) : null) ?? keyHref(ctx, p, k);
    // A value that links to a toc counts what the toc counts (rows tagged with the work or one of
    // its sections, framework rowsUnder), so the count matches the page it opens.
    const count = (k: string) => (by === 'work' && tocOnly(ctx, k) ? rowsUnder(ctx, ctx.rows, k) : (m.get(k) ?? []));
    const items: string[] = [];
    const nested = by === 'work';
    for (const k of keys) {
      if (nested && k.includes('/') && m.has(k.slice(0, k.lastIndexOf('/')))) continue;
      const kids = nested ? keys.filter((x) => x.startsWith(`${k}/`)) : [];
      const sub = kids.length ? `<ul class="ry-board-sub">${kids.map((x) => entry(ctx, link(x), ctx.subjectHtml(x), count(x))).join('')}</ul>` : '';
      items.push(entry(ctx, link(k), ctx.subjectHtml(k), count(k), sub));
    }
    const extra = (Array.isArray(p['extra']) ? p['extra'] : []) as { href: string; label: Bilingual; sub?: Bilingual; where?: unknown }[];
    const more = extra.map((x) => entry(ctx, ctx.base + x.href, `${ctx.b(x.label)}${x.sub ? ` <span class="ry-board-sub-t">${ctx.b(x.sub)}</span>` : ''}`, x.where !== undefined ? ctx.filter(ctx.rows, x.where) : null)).join('');
    const all = ctx.filter(ctx.rows, p['where']);
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}<ol class="ry-board">${items.join('')}</ol>${more ? `<ul class="ry-board ry-board-more">${more}</ul>` : ''}`;
  },
};
export default ryIndex;
