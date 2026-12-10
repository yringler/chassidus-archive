/**
 * niggunim's track lists, each pair of editions once (the duplicate check):
 *   by: "kind" with `/kind/:kind/`: one page per kind of the home route's `kinds`, grouped by album
 *   cats?: [id], speakers?: [id]   tracks of these categories or singers (the Rebbe's farbrengens)
 *   neither: every track (the "all" shelf), with language chips and a title filter over every page
 * params: group?: true (album headings), intro?: {he,en}, link?: {href, label: {he,en}}, page_size?: 75
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, str, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { albumHref, albumOf, bar, conf, dedupe, inCats, listHtml, rowData, stats, type Kind, type Row } from './lib';

interface G { title: string; href: string | null; rows: Row[] }
interface TPage { groups: G[]; chunks: Chunk<number>[]; paging: Paging; all: Row[]; kind: Kind | null }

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
  const pages = chunkGroups(ctx, groups.map((g, n) => ({ group: n, rows: g.rows })), pageSize(p));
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
    rows = dedupe(ctx, rows);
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
    const body = d.chunks.map((c) => {
      const g = d.groups[c.group] as G;
      const h = heads ? `<h2 class="ng-group-h">${g.href ? `<a href="${esc(g.href)}">${g.title}</a>` : g.title}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ` <span class="ms-n">${g.rows.length}</span>`}</h2>` : '';
      return `<section class="ms-sub ng-group">${h}${listHtml(ctx, c.rows)}</section>`;
    }).join('');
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
    return `${pageHead(ctx, title, stats(ctx, d.all))}${intro}${link}${tools}<div class="ng-list" data-ms-filterable data-ms-queue${shard}>${bar(ctx, rows)}${body}</div>${pagerHtml(ctx, d.paging)}`;
  },
};
export default tracks;
