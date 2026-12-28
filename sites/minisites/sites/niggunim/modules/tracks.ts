/**
 * niggunim's track lists, each pair of editions once (the duplicate check):
 *   by: "kind" with `/kind/:kind/`: one page per kind of the home route's `kinds`, grouped by album
 *   cats?: [id], speakers?: [id]   tracks of these categories or singers (the Rebbe's farbrengens)
 *   neither: every track (the "all" shelf), with language chips and a title filter over every page
 * params: group?: true (album headings), intro?: {he,en}, link?: {href, label: {he,en}}
 *
 * 200 rows a page, at most two (PAGE_SIZE). A list over 400 tracks (the "all" shelf, ~1,170) is an
 * outline instead (AGENTS.md "Pagination and counts"): its albums under their collections, each
 * linking to the album's own page with that page's track count (an album is linked only when every
 * track on its page is in this list), and the tracks no linked album holds listed inline,
 * a teacher's series of them in a section of its own.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import type { Album } from '../../../build/derive';
import { num } from '../../../framework/shared/format';
import { chunkGroups, langChips, LIST_MAX, secId, sections, type Sec, pagePath, pagerHtml, PAGE_SIZE, pageTitle, str, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { albumHref, albumOf, albums, bar, collectionOf, conf, dedupe, inCats, listHtml, rowData, stats, type Kind, type Row } from './lib';

interface G { title: string; href: string | null; rows: Row[] }
/** One collection of an outlined list: its albums, each linking to its page with that page's count. */
interface Shelf { title: string; items: { href: string; title: string; n: number }[] }
interface TPage {
  groups: G[];
  chunks: Chunk<number>[];
  paging: Paging;
  /** The rows listed (all pages): on an outlined list, only the tracks no linked album holds. */
  all: Row[];
  kind: Kind | null;
  /** An outlined list: its albums by collection, and every track of the list (for the stats). */
  shelves?: Shelf[];
  total?: Row[];
}

/**
 * The albums of a long list under their collections (conf order, then other parents), linked
 * only when every track on the album's page is in the list (`raw`, before the duplicate check),
 * and the tracks of `rows` that no linked album holds.
 */
function albumOutline(ctx: SiteCtx, rows: Row[], raw: Row[]): { shelves: Shelf[]; loose: Row[] } {
  const ids = new Set(raw.map((r) => r.id));
  const linked = albums(ctx).filter((a) => a.rows.length > 0 && a.rows.every((r) => ids.has(r.id)) && albumHref(ctx, a) !== null);
  const held = new Set(linked.flatMap((a) => a.rows.map((r) => r.id)));
  const cols = conf(ctx).collections;
  const key = (a: Album) => collectionOf(ctx, a)?.id ?? a.parent?.id ?? a.id;
  const by = new Map<number, Album[]>();
  for (const a of linked) by.set(key(a), [...(by.get(key(a)) ?? []), a]);
  const ord = (id: number) => (cols.findIndex((c) => c.id === id) + 1 || cols.length + 1);
  const shelves = [...by.entries()].sort((x, y) => ord(x[0]) - ord(y[0]) || x[0] - y[0]).map(([id, as]): Shelf => {
    const c = cols.find((x) => x.id === id);
    return {
      title: c ? ctx.b(c.title) : `<span dir="auto">${esc(ctx.model.hmCats.get(id)?.title ?? String(id))}</span>`,
      items: as.map((a) => ({ href: albumHref(ctx, a) as string, title: `<span dir="auto">${esc(a.title)}</span>`, n: a.rows.length })),
    };
  });
  return { shelves, loose: rows.filter((r) => !held.has(r.id)) };
}

/** Tracks in no album: a teacher's series of them (`series_id`; 20 or more) under its own heading, the rest first. */
function bySeries(ctx: SiteCtx, rows: Row[]): G[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) if (r.series_id !== null) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
  const big = [...m].filter(([, rs]) => rs.length >= 20);
  const held = new Set(big.flatMap(([, rs]) => rs.map((r) => r.id)));
  const rest = rows.filter((r) => !held.has(r.id));
  return [
    ...(rest.length || !big.length ? [{ title: ctx.b({ en: 'Single tracks', he: 'ניגונים בודדים' }), href: null, rows: rest }] : []),
    ...big.map(([id, rs]): G => {
      const sp = ctx.model.speakers.get(rs[0]?.speaker_id ?? -1);
      const name = `<span dir="auto">${esc(ctx.model.series.get(id)?.name ?? id)}</span>`;
      return { title: sp ? `${ctx.b({ en: sp.name_en ?? sp.name_he ?? '', he: sp.name_he ?? sp.name_en ?? '' })} · ${name}` : name, href: null, rows: rs };
    }),
  ];
}

function groupByAlbum(ctx: SiteCtx, rows: Row[], cats: number[] | null): G[] {
  const m = new Map<number, Row[]>();
  for (const r of rows) {
    const a = cats ? r.hm_paths.map((p) => p[p.length - 1] ?? -1).find((c) => cats.includes(c)) ?? -1 : (albumOf(ctx, r)?.id ?? -1);
    m.set(a, [...(m.get(a) ?? []), r]);
  }
  const cols = conf(ctx).collections.map((c) => c.id);
  const colIx = (id: number) => {
    const c = ctx.model.hmCats.get(id)?.parent ?? -1;
    const i = cols.indexOf(c) >= 0 ? cols.indexOf(c) : cols.indexOf(id);
    return i < 0 ? cols.length : i;
  };
  const order = (id: number) => (cats ? cats.indexOf(id) : colIx(id) * 1e6 + id);
  return [...m.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([id, rs]) => {
    const t = ctx.model.hmCats.get(id)?.title ?? '';
    const a = albumOf(ctx, rs[0] as Row);
    const parent = ctx.model.hmCats.get(ctx.model.hmCats.get(id)?.parent ?? -1)?.title;
    const label = parent ? `${parent} · ${t}` : t;
    return { title: `<span dir="auto">${esc(label)}</span>`, href: a && a.id === id ? albumHref(ctx, a) : null, rows: rs };
  });
}

function make(ctx: SiteCtx, route: { path: string; title?: Bilingual }, p: Params, path: string, title: Bilingual, vars: Record<string, string>, groups: G[], kind: Kind | null): PageSpec[] {
  const pages = chunkGroups(ctx, groups.map((g, n) => ({ group: n, rows: g.rows })), PAGE_SIZE);
  const all = groups.flatMap((g) => g.rows);
  void route;
  return pages.map((chunks, i) => ({ path: pagePath(path, i + 1), vars, title: pageTitle(title, i + 1), data: { groups, chunks, paging: { base: path, page: i + 1, pages: pages.length }, all, kind } satisfies TPage }));
}

const tracks: ModuleDef = {
  name: 'site:tracks',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const title = route.title ?? ctx.site.name;
    if (str(p, 'by') === 'kind') {
      return conf(ctx).kinds.flatMap((k) => {
        // Rows in the order of the kind's categories, so an English-edition track keeps its own album.
        const rows = dedupe(ctx, k.cats.flatMap((c) => inCats(ctx, [c])));
        if (!rows.length) return [];
        const groups = groupByAlbum(ctx, rows, k.cats);
        return make(ctx, route, p, route.path.replace(':kind', k.slug), k.title, { kind: k.slug }, groups, k);
      });
    }
    const cats = (p['cats'] ?? null) as number[] | null;
    const sp = (p['speakers'] ?? null) as number[] | null;
    let rows = ctx.rows;
    if (cats || sp) {
      const inC = new Set(cats ? inCats(ctx, cats).map((r) => r.id) : []);
      rows = rows.filter((r) => inC.has(r.id) || (sp !== null && r.speaker_id !== null && sp.includes(r.speaker_id)));
    }
    const raw = rows;
    rows = dedupe(ctx, rows);
    if (rows.length > LIST_MAX && p['group'] !== false) {
      const { shelves, loose } = albumOutline(ctx, rows, raw);
      const groups = bySeries(ctx, loose);
      const pages = loose.length ? chunkGroups(ctx, groups.map((g, n) => ({ group: n, rows: g.rows })), PAGE_SIZE) : [[]];
      return pages.map((chunks, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { groups, chunks, paging: { base: route.path, page: i + 1, pages: pages.length }, all: loose, kind: null, shelves, total: rows } satisfies TPage }));
    }
    const groups = p['group'] === false ? [{ title: '', href: null, rows: [...rows].sort((a, b) => a.title.localeCompare(b.title, 'he')) }] : groupByAlbum(ctx, rows, cats);
    return make(ctx, route, p, route.path, title, {}, groups, null);
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const d = page.data as TPage;
    const title = d.kind ? ctx.b(d.kind.title) : ctx.b(route.title ?? ctx.site.name);
    const intro = p['intro'] ? `<p class="ng-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const lk = (d.kind?.link ?? p['link']) as { href: string; label: Bilingual } | undefined;
    const link = lk ? `<p class="ng-cross"><a href="${esc(lk.href)}">${ctx.b(lk.label)} →</a></p>` : '';
    const heads = d.groups.length > 1;
    // Album groups: collapsible (closed when the page holds two or more and over 20 tracks), the
    // album's own page linked first inside each.
    const secs: Sec[] = d.chunks.map((c): Sec => {
      const g = d.groups[c.group] as G;
      const links = g.href ? `<p class="ng-album-link"><a href="${esc(g.href)}">${ctx.b({ en: 'The album →', he: 'האלבום ←' })}</a></p>` : '';
      return { id: secId('a-', `${c.group}${c.cont ? '-c' : ''}`), label: `${g.title}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`, count: c.rows.length, body: listHtml(ctx, c.rows), links };
    });
    const body = heads ? sections(ctx, secs, { index: 'auto' }) : d.chunks.map((c) => `<section class="ms-sub ng-group">${listHtml(ctx, c.rows)}</section>`).join('');
    let shard = '';
    if (d.paging.pages > 1) {
      const url = ctx.shard(`ng-${d.paging.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`, d.all.map((r) => rowData(ctx, r)));
      shard = ` data-ms-shard="${esc(url)}"`;
    }
    const filter = d.all.length > 10
      ? `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="Filter by title" data-he-placeholder="סינון לפי כותרת"></label>`
      : '';
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${filter}</div>`;
    const rows = d.chunks.flatMap((c) => c.rows);
    let outline = '';
    if (d.shelves) {
      const shelves = d.paging.page === 1
        ? `<section class="ms-outline ng-outline"><h2>${ctx.b({ en: 'By album', he: 'לפי אלבום' })}</h2>${sections(ctx, d.shelves.map((s, i): Sec => ({ id: secId('c-', i + 1), label: s.title, count: s.items.reduce((n, x) => n + x.n, 0), body: `<ul class="ms-index ms-outline-list">${s.items.map((x) => `<li><a href="${esc(x.href)}"><span class="ms-idx-t">${x.title}</span> <span class="ms-n">${num(x.n)}</span></a></li>`).join('')}</ul>` })), { index: 'auto' })}</section>`
        : '';
      outline = shelves + (d.all.length ? `<h2>${ctx.b({ en: 'Tracks in no album', he: 'ניגונים שאינם באלבום' })} <span class="ms-n">${num(d.all.length)}</span></h2>` : '');
    }
    return `${pageHead(ctx, title, stats(ctx, d.total ?? d.all))}${intro}${link}${outline}${d.all.length ? tools : ''}<div class="ng-list" data-ms-filterable data-ms-queue${shard}>${bar(ctx, rows)}${body}</div>${pagerHtml(ctx, d.paging)}`;
  },
};
export default tracks;
