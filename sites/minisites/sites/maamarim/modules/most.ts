/**
 * maamarim's "most taught" shelf: the maamarim with three or more voices (the Rebbe's
 * recording counts as one, as in the spec's [V] 168), most voices first, then most hours.
 * A wide table (the spec's "apparatus" look): rank, ד"ה and year, whose, voices, recordings,
 * hours, the teachers' names. Paged at `page_size` rows (default 60) to stay under the page cap.
 * params: { min?: 3, page_size?: 60 }
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { chunkList, pagePath, pagerHtml, pageTitle, type Paging } from '../../../framework/modules/util';
import { hrs, ownerShort, pieceHref, pieces, REBBE, s, yearMark, type PieceInfo } from './lib';

function list(ctx: SiteCtx, min: number): PieceInfo[] {
  return ctx.cache(`maamarim:most:${min}`, () => [...pieces(ctx).values()].filter((p) => p.speakers.length >= min).sort((a, b) => b.speakers.length - a.speakers.length || b.seconds - a.seconds));
}

interface MostPage { paging: Paging; start: number; items: PieceInfo[] }

const most: ModuleDef = {
  name: 'site:most',
  pages(route, ctx) {
    const min = typeof route.params?.['min'] === 'number' ? route.params['min'] : 3;
    const size = typeof route.params?.['page_size'] === 'number' ? route.params['page_size'] : 60;
    const title = route.title ?? { en: 'Most taught', he: 'הנלמדים ביותר' };
    const pages = chunkList(list(ctx, min), size);
    return pages.map((items, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { paging: { base: route.path, page: i + 1, pages: pages.length }, start: i * size, items } satisfies MostPage }));
  },
  render(page, route, ctx) {
    const min = typeof route.params?.['min'] === 'number' ? route.params['min'] : 3;
    const { paging, start, items } = page.data as MostPage;
    const sep = '<span class="ms-sep" aria-hidden="true">·</span>';
    const rows = items.map((p, i) => {
      const names = p.speakers.map((sp) => (sp === REBBE ? `<strong>${ctx.speakerHtml(sp)}</strong>` : ctx.speakerHtml(sp))).join(sep);
      return `<tr><td class="mt-rank">${start + i + 1}</td><th scope="row"><a class="most-t" href="${esc(pieceHref(ctx, p))}"><span class="cat-dh" dir="auto">${esc(p.label)}</span>${yearMark(p.year, 'cat-y', p.label)}</a><div class="most-names">${names}</div></th><td class="mt-o" dir="auto">${esc(ownerShort(ctx, p.owner))}</td><td class="mt-n">${num(p.speakers.length)}</td><td class="mt-n">${num(p.rows.length)}</td><td class="mt-n">${num(hrs(p.seconds))}</td></tr>`;
    });
    const head = `<thead><tr><th scope="col">#</th><th scope="col">${s('maamar')}</th><th scope="col">${s('whose')}</th><th scope="col">${ctx.t('speakers')}</th><th scope="col">${ctx.t('recordings')}</th><th scope="col">${ctx.t('hours')}</th></tr></thead>`;
    const total = list(ctx, min).length;
    return `${pageHead(ctx, ctx.b(route.title ?? { en: 'Most taught', he: 'הנלמדים ביותר' }), `${num(total)} ${s('maamarim')} ${sep} ${s('mostTaughtSub')}`)}<div class="mt-wrap"><table class="most-table">${head}<tbody>${rows.join('')}</tbody></table></div>${pagerHtml(ctx, paging)}`;
  },
};
export default most;
