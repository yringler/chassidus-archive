/**
 * A notice-board index of one facet (the teacher's sefarim, his sugyos) and a shelf per value.
 *
 * Without `:key` in the path: a numbered board of the values with "N classes · N hours";
 * with `by: "work"` a work's parts sit under it. A value that has a `toc` / `site:toc` route of
 * its own (or whose parent has one) links there; the others link to this module's `:key` route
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
 *   maamar?: "/maamarim/:piece/"   a value with over 400 classes (Sefer HaMaamarim) becomes an
 *                        outline by decade (the year of the maamar), and each decade's page lists
 *                        its maamarim: a maamar whose page on that route holds exactly the classes
 *                        counted links there, the rest are listed in place under the maamar's name
 *                        (the owner's rule, AGENTS.md "Pagination and counts")
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import shelf from '../../../framework/modules/shelf/index';
import { level, outlinePages, type InlineHead, type OutlineAt, type OutlineEntry, type OutlinePage } from '../../../framework/modules/outline';
import { chunkGroups, hebYear, LIST_MAX, PAGE_SIZE, pagePath, pageTitle, sortInClass, type Chunk } from '../../../framework/modules/util';
import { afterHead, coursesOnHtml, findRoute, oneTeacher, params, strList, type Params } from './lib';
import ryPiece from './piece';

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
  return ctx.cache(`rc:index:${JSON.stringify([p['by'], p['where'] ?? null, p['skip'] ?? null, p['min'] ?? 1])}`, () => {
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
    const r = findRoute(ctx, 'toc', (q) => q['work'] === s) ?? findRoute(ctx, 'site:toc', (q) => q['work'] === s);
    if (r && !r.path.includes(':')) return ctx.base + r.path;
    const cut = s.lastIndexOf('/');
    if (cut < 0) return null;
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

/** Page 1 of each maamar on the `maamar` route, with the ids of the classes it holds. */
function piecePages(ctx: SiteCtx, pat: string): Map<string, { href: string; ids: Set<string> }> {
  return ctx.cache(`rc:piecePages:${pat}`, () => {
    const out = new Map<string, { href: string; ids: Set<string> }>();
    const route = ctx.routes.find((r) => r.module === 'site:piece' && r.path === pat);
    if (!route) throw new Error(`site:index: params.maamar ${pat} is not a site:piece route`);
    for (const pg of ryPiece.pages(route, ctx)) {
      const d = pg.data as { sid?: string; rows?: RecordingDetail[]; kind?: string };
      if (!d.sid || out.has(d.sid) || pg.path.includes('/page/')) continue;
      // An outlined piece page counts every row under it; a plain one lists `rows`.
      const rows = d.kind === 'outline' ? (pg.data as OutlinePage).rows : d.rows ?? [];
      out.set(d.sid, { href: ctx.base + pg.path, ids: new Set(rows.map((r) => r.id)) });
    }
    return out;
  });
}

function maamarLabel(ctx: SiteCtx, sid: string): string {
  const pc = ctx.model.pieces.get(sid);
  const s = ctx.subject(sid);
  const t = pc?.label_he ?? s?.label_he ?? s?.label_en ?? sid;
  return `<span dir="auto">${esc(t)}</span>${pc?.year ? ` <span class="ms-year" lang="he" dir="rtl">${hebYear(pc.year)}</span>` : ''}`;
}

/**
 * One decade (or any list of at most 400 rows) as an outline of its maamarim: entries for the
 * maamarim whose page holds exactly these rows, the others' rows inline under their names.
 */
function maamarPages(ctx: SiteCtx, pat: string, key: string, rows: RecordingDetail[], at: OutlineAt): PageSpec[] {
  const pp = piecePages(ctx, pat);
  const by = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) by.set(r.piece_sid, [...(by.get(r.piece_sid) ?? []), r]);
  const year = (sid: string | null) => (sid ? ctx.model.pieces.get(sid)?.year ?? 1e6 : 2e6);
  const sids = [...by.keys()].sort((a, b) => year(a) - year(b) || (a ?? '').localeCompare(b ?? '', 'he'));
  const entries: OutlineEntry[] = [];
  const groups: { group: InlineHead; rows: RecordingDetail[] }[] = [];
  for (const sid of sids) {
    const rs = by.get(sid) ?? [];
    const pg = sid ? pp.get(sid) : undefined;
    const exact = !!pg && pg.ids.size === rs.length && rs.every((r) => pg.ids.has(r.id));
    const label = sid ? maamarLabel(ctx, sid) : ctx.t('noKey');
    if (exact && pg) entries.push({ level: 'maamar', key: sid, label, count: rs.length, href: pg.href });
    else groups.push({ group: { key: sid, label, count: rs.length }, rows: sortInClass(rs) });
  }
  const pages: Chunk<InlineHead>[][] = groups.length ? chunkGroups(ctx, groups, PAGE_SIZE) : [[]];
  const inline = groups.flatMap((g) => g.rows);
  return pages.map((chunks, i): PageSpec => ({
    path: pagePath(at.path, i + 1),
    vars: at.vars,
    title: pageTitle(at.title, i + 1),
    data: { key, kind: 'outline', level: 'maamar', heading: ctx.b({ en: 'By maamar', he: 'לפי מאמר' }), entries, chunks, inline, rows, paging: { base: at.path, page: i + 1, pages: pages.length }, at } satisfies OutlinePage & { key: string },
  }));
}

const ryIndex: ModuleDef = {
  name: 'site:index',
  pages(route, ctx) {
    const p = params(route);
    const by = byOf(p);
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    const m = values(ctx, p);
    const own = new Set([...m.keys()].filter((k) => by !== 'work' || tocHref(ctx, k) === null));
    const pat = typeof p['maamar'] === 'string' ? p['maamar'] : null;
    const long = new Set(pat ? [...own].filter((k) => (m.get(k)?.length ?? 0) > LIST_MAX) : []);
    const out = shelf.pages({ ...route, params: { ...p, by } }, ctx).filter((pg) => {
      const k = (pg.data as { key: string | null }).key ?? '';
      return own.has(k) && !long.has(k);
    });
    for (const k of long) {
      // By decade, then each decade by maamar (see `maamar` above).
      const rows = sortInClass(m.get(k) ?? []);
      const s = ctx.subject(k);
      const title = { he: s?.label_he ?? k, en: s?.label_en ?? s?.label_he ?? k };
      const uk = ctx.sectionKey(k);
      out.push(...outlinePages(ctx, rows, {
        path: route.path.replace(':key', uk),
        title,
        vars: { key: uk },
        levels: [level(ctx, 'decade')],
        stamp: { key: k },
        leaf: (rs, at) => maamarPages(ctx, pat as string, k, rs, at),
      }));
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const by = byOf(p);
    if (route.path.includes(':key')) {
      const html = oneTeacher(ctx, shelf.render(page, { ...route, params: { ...p, by } }, ctx));
      const key = (page.data as { key?: string | null } | undefined)?.key;
      return by === 'work' && key && page.path === route.path.replace(':key', ctx.sectionKey(key)) ? afterHead(html, coursesOnHtml(ctx, key)) : html;
    }
    const m = values(ctx, p);
    const keys = ordered(ctx, p, m);
    const link = (k: string) => (by === 'work' ? tocHref(ctx, k) : null) ?? keyHref(ctx, p, k);
    const items: string[] = [];
    const nested = by === 'work';
    // A work that prints the same maamarim as another (`Subject.also_in`, unified vocab/work_relations.json:
    // Melukat and Sefer HaMaamarim) is shown as a sub-entry beside it, not as a part of it; and a part of a
    // work (`work:tanya/likkutei_amarim` under `work:tanya`) under the work.
    const parentOf = (k: string): string | null => {
      const n = by === 'work' ? ctx.subject(k)?.also_in?.sid : undefined;
      if (n && m.has(n)) return n;
      const cut = k.lastIndexOf('/');
      return cut > 0 && m.has(k.slice(0, cut)) ? k.slice(0, cut) : null;
    };
    for (const k of keys) {
      if (nested && parentOf(k) !== null) continue;
      const kids = nested ? keys.filter((x) => x !== k && (parentOf(x) === k || x.startsWith(`${k}/`))) : [];
      const sub = kids.length ? `<ul class="ry-board-sub">${kids.map((x) => entry(ctx, link(x), ctx.subjectHtml(x), m.get(x) ?? [])).join('')}</ul>` : '';
      items.push(entry(ctx, link(k), ctx.subjectHtml(k), m.get(k) ?? [], sub));
    }
    const extra = (Array.isArray(p['extra']) ? p['extra'] : []) as { href: string; label: Bilingual; sub?: Bilingual; where?: unknown }[];
    const more = extra.map((x) => entry(ctx, ctx.base + x.href, `${ctx.b(x.label)}${x.sub ? ` <span class="ry-board-sub-t">${ctx.b(x.sub)}</span>` : ''}`, x.where !== undefined ? ctx.filter(ctx.rows, x.where) : null)).join('');
    const all = ctx.filter(ctx.rows, p['where']);
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}<ol class="ry-board">${items.join('')}</ol>${more ? `<ul class="ry-board ry-board-more">${more}</ul>` : ''}`;
  },
};
export default ryIndex;
