/**
 * queue: a shuffle / play-through list for short items.
 * params:
 *   where?: expr
 *   by?: "album"         albums derived from HM categories (build/derive.ts); with `:album` in the
 *                        path one page per album, without it the album shelf (generated sleeves,
 *                        200 per page)
 *   min?: 2              smallest album
 *   sort?: "class" (default) | "ordinal" | "duration"
 *   outline?: [levels]   a list (or album) over 400 rows becomes an outline (framework/modules/
 *                        outline.ts; default album, series, speaker, genre, decade, year, letter);
 *                        up to 400 rows: 200 a page at /page/2/; play-all and shuffle work on the
 *                        page shown. Over 20 rows a page's rows sit in closed groups (placeGroups:
 *                        the first level that splits them, else ranges of 20).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { isOutline, outlineLevels, outlinePages, placeGroups, renderOutline, trailHtml, type Crumb, type Level } from '../outline';
import { chunkGroups, chunkList, INDEX_SIZE, numParam, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sortInClass, str, type Paging, type Params } from '../util';

interface QueuePage { album: number | null; rows: RecordingDetail[]; all: RecordingDetail[]; paging: Paging; trail: Crumb[]; label: string | null; unsplit?: boolean }

const LEVELS = ['album', 'series', 'speaker', 'genre', 'decade', 'year', 'letter'];

function split(ctx: SiteCtx, path: string, rows: RecordingDetail[], size: number, title: { he: string; en: string }, vars: Record<string, string>, album: number | null, levels: Level[]): PageSpec[] {
  return outlinePages(ctx, rows, {
    path,
    title,
    vars,
    levels: album === null ? levels : levels.filter((l) => l.name !== 'album'),
    stamp: { album },
    leaf: (rs, at) => {
      const pages = chunkGroups(ctx, [{ group: 0, rows: rs }], size);
      return pages.map((c, i) => ({ path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data: { album, rows: c.flatMap((x) => x.rows), all: rs, paging: { base: at.path, page: i + 1, pages: pages.length }, trail: at.trail, label: at.label, unsplit: at.unsplit === true } satisfies QueuePage }));
    },
  });
}

function sorted(ctx: SiteCtx, p: Params): RecordingDetail[] {
  const rows = ctx.filter(ctx.rows, p['where']);
  const sort = str(p, 'sort') ?? 'class';
  return sort === 'ordinal' ? rows : sort === 'duration' ? [...rows].sort((a, b) => (a.duration_s ?? 0) - (b.duration_s ?? 0)) : sortInClass(rows);
}

function bar(ctx: SiteCtx, rows: RecordingDetail[]): string {
  if (!rows.some((r) => r.play)) return '';
  return `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button><button type="button" class="ms-btn" data-ms-shuffle>${ctx.t('shuffle')}</button></div>`;
}

/** A stable hue from an id (sleeves). */
export function hueOf(id: number | string): number {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

const queue: ModuleDef = {
  name: 'queue',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const title = route.title ?? ctx.site.name;
    if (str(p, 'by') === 'album' && route.path.includes(':album')) {
      return ctx.albums(p['where'], numParam(p, 'min', 2)).flatMap((a) => split(ctx, route.path.replace(':album', String(a.id)), a.rows, PAGE_SIZE, { he: a.title, en: a.title }, { album: String(a.id) }, a.id, outlineLevels(ctx, p, LEVELS)));
    }
    if (str(p, 'by') === 'album') {
      const pages = chunkList(ctx.albums(p['where'], numParam(p, 'min', 2)), INDEX_SIZE);
      return pages.map((_, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { index: i + 1, pages: pages.length } }));
    }
    return split(ctx, route.path, sorted(ctx, p), PAGE_SIZE, title, {}, null, outlineLevels(ctx, p, LEVELS));
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (isOutline(page.data)) return renderOutline(ctx, page);
    if (str(p, 'by') === 'album') {
      const albums = ctx.albums(p['where'], numParam(p, 'min', 2));
      if (!route.path.includes(':album')) {
        const ix = page.data as { index: number; pages: number };
        const items = (chunkList(albums, INDEX_SIZE)[ix.index - 1] ?? []).map((a) => {
          const href = ctx.href('queue', (q) => q['by'] === 'album', { album: String(a.id) });
          const inner = `<span class="ms-sleeve" style="--h:${hueOf(a.id)}" aria-hidden="true"><span dir="auto">${esc(a.title)}</span></span><span class="ms-album-t" dir="auto">${esc(a.title)}</span>${a.parent ? `<span class="ms-album-p" dir="auto">${esc(a.parent.title)}</span>` : ''}<span class="ms-n">${num(a.rows.length)}</span>`;
          return `<li class="ms-album">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
        });
        return pageHead(ctx, ctx.b(route.title ?? ctx.site.name)) + (items.length ? `<ul class="ms-albums">${items.join('')}</ul>` : '') + pagerHtml(ctx, { base: route.path, page: ix.index, pages: ix.pages });
      }
      const q = page.data as QueuePage;
      const a = albums.find((x) => x.id === q.album);
      return `${pageHead(ctx, `<span dir="auto">${esc(a?.title ?? '')}</span>${q.label ? ` · ${q.label}` : ''}`, ctx.statsHtml(q.all))}${trailHtml(ctx, q.trail, q.unsplit)}<div class="ms-queue" data-ms-queue>${bar(ctx, q.rows)}${placeGroups(ctx, q.rows, outlineLevels(ctx, p, LEVELS))}</div>${pagerHtml(ctx, q.paging)}`;
    }
    const q = page.data as QueuePage;
    return `${pageHead(ctx, `${ctx.b(route.title ?? ctx.site.name)}${q.label ? ` · ${q.label}` : ''}`, ctx.statsHtml(q.all))}${trailHtml(ctx, q.trail, q.unsplit)}<div class="ms-queue" data-ms-queue>${bar(ctx, q.rows)}${placeGroups(ctx, q.rows, outlineLevels(ctx, p, LEVELS))}</div>${pagerHtml(ctx, q.paging)}`;
  },
};
export default queue;
