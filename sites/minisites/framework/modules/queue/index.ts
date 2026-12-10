/**
 * queue: a shuffle / play-through list for short items.
 * params:
 *   where?: expr
 *   by?: "album"         albums derived from HM categories (build/derive.ts); with `:album` in the
 *                        path one page per album, without it the album shelf (generated sleeves)
 *   min?: 2              smallest album
 *   sort?: "class" (default) | "ordinal" | "duration"
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { numParam, sortInClass, str, type Params } from '../util';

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
      return ctx.albums(p['where'], numParam(p, 'min', 2)).map((a) => ({ path: route.path.replace(':album', String(a.id)), vars: { album: String(a.id) }, title: { he: a.title, en: a.title }, data: a.id }));
    }
    return [{ path: route.path, vars: {}, title }];
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (str(p, 'by') === 'album') {
      const albums = ctx.albums(p['where'], numParam(p, 'min', 2));
      if (page.data === undefined) {
        const items = albums.map((a) => {
          const href = ctx.href('queue', (q) => q['by'] === 'album', { album: String(a.id) });
          const inner = `<span class="ms-sleeve" style="--h:${hueOf(a.id)}" aria-hidden="true"><span dir="auto">${esc(a.title)}</span></span><span class="ms-album-t" dir="auto">${esc(a.title)}</span>${a.parent ? `<span class="ms-album-p" dir="auto">${esc(a.parent.title)}</span>` : ''}<span class="ms-n">${num(a.rows.length)}</span>`;
          return `<li class="ms-album">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
        });
        return pageHead(ctx, ctx.b(page.title)) + (items.length ? `<ul class="ms-albums">${items.join('')}</ul>` : '');
      }
      const a = albums.find((x) => x.id === page.data);
      const rows = a?.rows ?? [];
      return `${pageHead(ctx, `<span dir="auto">${esc(a?.title ?? '')}</span>`, ctx.statsHtml(rows))}<div class="ms-queue" data-ms-queue>${bar(ctx, rows)}${ctx.list(rows, { toolbar: false })}</div>`;
    }
    let rows = ctx.filter(ctx.rows, p['where']);
    const sort = str(p, 'sort') ?? 'class';
    rows = sort === 'ordinal' ? rows : sort === 'duration' ? [...rows].sort((a, b) => (a.duration_s ?? 0) - (b.duration_s ?? 0)) : sortInClass(rows);
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}<div class="ms-queue" data-ms-queue>${bar(ctx, rows)}${ctx.list(rows, { toolbar: false })}</div>`;
  },
};
export default queue;
