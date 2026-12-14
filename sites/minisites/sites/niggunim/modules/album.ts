/**
 * niggunim's album page: the sleeve, the track list in the order of the titles' leading
 * numbers (else HM order), play all and shuffle, the neighbouring albums of its collection.
 * path: /album/:album/   params: none
 */
import { esc, prevNext, type ModuleDef } from '../../../build/context';
import { chunkGroups, pagePath, pagerHtml, PAGE_SIZE, pageTitle, RUN_AT, sections, type Sec } from '../../../framework/modules/util';
import type { Album } from '../../../build/derive';
import { albumHref, albums, bar, collectionOf, dupes, listHtml, sleeve, stats, trackNo } from './lib';

interface AlbumPage { id: number; page: number; pages: number; start: number; rows: Album['rows'] }

const album: ModuleDef = {
  name: 'site:album',
  pages(route, ctx) {
    const size = PAGE_SIZE;
    return albums(ctx).flatMap((a) => {
      const chunks = chunkGroups(ctx, [{ group: 0, rows: a.rows }], size);
      const path = route.path.replace(':album', String(a.id));
      return chunks.map((c, i) => ({
        path: pagePath(path, i + 1),
        vars: { album: String(a.id) },
        title: pageTitle({ he: a.title, en: a.title }, i + 1),
        data: { id: a.id, page: i + 1, pages: chunks.length, start: c[0]?.start ?? 0, rows: c.flatMap((x) => x.rows) } satisfies AlbumPage,
      }));
    });
  },
  render(page, route, ctx) {
    const d = page.data as AlbumPage;
    const all = albums(ctx);
    const a = all.find((x) => x.id === d.id) as Album;
    const col = collectionOf(ctx, a);
    const colTitle = col ? `<p class="ng-album-col">${ctx.b(col.title)}</p>` : '';
    // A pair of editions: say so, and link the other edition.
    const pair = dupes(ctx).pairs.find(([y, e]) => y.id === a.id || e.id === a.id);
    const other = pair ? (pair[0].id === a.id ? pair[1] : pair[0]) : null;
    const otherHref = other ? albumHref(ctx, other) : null;
    const twin = other && otherHref
      ? `<p class="ng-twin">${ctx.b({ en: 'Also in the other-language edition:', he: 'גם במהדורה בשפה השנייה:' })} <a href="${esc(otherHref)}" dir="auto">${esc(other.title)}</a></p>`
      : '';
    const head = `<header class="ng-albumhead">${sleeve(ctx, a, { big: true, n: false })}<div><h1 dir="auto">${esc(a.title)}</h1>${colTitle}<p class="ms-sub">${stats(ctx, a.rows)}</p>${twin}${bar(ctx, d.rows)}</div></header>`;
    const x = (r: Album['rows'][number], i: number): [string, string] => {
      const n = trackNo(r, a.id) ?? d.start + i + 1;
      return [`#${n}`, `#${n}`];
    };
    // Over RUN_AT (24) tracks: runs of 20 ("Tracks 1–20"), collapsible, so the sleeve and the run index
    // fit one screen; play all still plays the whole album in order.
    let inner = listHtml(ctx, d.rows, x);
    if (d.rows.length > RUN_AT) {
      const runs: Sec[] = [];
      for (let k = 0; k < d.rows.length; k += 20) {
        const rs = d.rows.slice(k, k + 20);
        const a0 = d.start + k + 1;
        const b0 = d.start + k + rs.length;
        runs.push({ id: `p-${a0}`, label: ctx.b({ en: `Tracks ${a0}–${b0}`, he: `רצועות ${a0}–${b0}` }), count: rs.length, body: listHtml(ctx, rs, (r, j) => x(r, k + j)) });
      }
      inner = sections(ctx, runs, { index: 'auto' });
    }
    const list = `<div data-ms-queue>${inner}</div>`;
    const sibs = all.filter((s) => collectionOf(ctx, s)?.id === col?.id);
    const i = sibs.indexOf(a);
    const link = (s: Album | undefined) => (s ? { href: albumHref(ctx, s) ?? '#', label: `<span dir="auto">${esc(s.title)}</span>` } : null);
    const pn = col && d.page === d.pages ? prevNext(ctx, link(sibs[i - 1]), link(sibs[i + 1])) : '';
    return head + list + pagerHtml(ctx, { base: route.path.replace(':album', String(a.id)), page: d.page, pages: d.pages }) + pn;
  },
};
export default album;
