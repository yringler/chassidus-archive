/**
 * maamarim's "most taught" shelf: the maamarim with three or more voices (the Rebbe's
 * recording counts as one, as in the spec's [V] 168), most voices first, then most hours.
 * A wide table (the spec's "apparatus" look): rank, ד"ה and year, whose, voices, recordings,
 * hours, the teachers' names. One page while the list fits two of the framework's pages (400 rows): it is
 * split into closed groups by number of voices, with an index, so a 200-row cut would only break a tier
 * across pages (205 maamarim once chasidut.net became a default source, 2026-12-18). Longer: pages of 200.
 * params: { min?: 3 }
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { chunkList, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sections, type Paging, type Sec } from '../../../framework/modules/util';
import { hrs, ownerShort, pieceHref, pieces, REBBE, s, yearMark, type PieceInfo } from './lib';

function list(ctx: SiteCtx, min: number): PieceInfo[] {
  return ctx.cache(`maamarim:most:${min}`, () => [...pieces(ctx).values()].filter((p) => p.speakers.length >= min).sort((a, b) => b.speakers.length - a.speakers.length || b.seconds - a.seconds));
}

interface MostPage { paging: Paging; start: number; items: PieceInfo[] }

const most: ModuleDef = {
  name: 'site:most',
  pages(route, ctx) {
    const min = typeof route.params?.['min'] === 'number' ? route.params['min'] : 3;
    const size = PAGE_SIZE;
    const title = route.title ?? { en: 'Most taught', he: 'הנלמדים ביותר' };
    const all = list(ctx, min);
    const pages = all.length <= 2 * size ? [all] : chunkList(all, size);
    return pages.map((items, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { paging: { base: route.path, page: i + 1, pages: pages.length }, start: i * size, items } satisfies MostPage }));
  },
  render(page, route, ctx) {
    const min = typeof route.params?.['min'] === 'number' ? route.params['min'] : 3;
    const { paging, start, items } = page.data as MostPage;
    const sep = '<span class="ms-sep" aria-hidden="true">·</span>';
    const tr = (p: PieceInfo, i: number) => {
      const names = [...(p.hasRebbe ? [`<strong>${ctx.speakerHtml(REBBE)}</strong>`] : []), ...p.speakers.map((sp) => ctx.speakerHtml(sp))].join(sep);
      return `<tr><td class="mt-rank">${start + i + 1}</td><th scope="row"><a class="most-t" href="${esc(pieceHref(ctx, p))}"><span class="cat-dh" dir="auto">${esc(p.label)}</span>${yearMark(p, 'cat-y')}</a><div class="most-names">${names}</div></th><td class="mt-o" dir="auto">${esc(ownerShort(ctx, p.owner))}</td><td class="mt-n">${num(p.speakers.length)}</td><td class="mt-n">${num(p.rows.length)}</td><td class="mt-n">${num(hrs(p.seconds))}</td></tr>`;
    };
    const head = `<thead><tr><th scope="col">#</th><th scope="col">${s('maamar')}</th><th scope="col">${s('whose')}</th><th scope="col">${ctx.t('speakers')}</th><th scope="col">${ctx.t('recordings')}</th><th scope="col">${ctx.t('hours')}</th></tr></thead>`;
    const total = list(ctx, min).length;
    // The ranking by its number of voices (the field it is ranked by): the most-taught tier open,
    // the others closed groups with an index, so the page opens at two screens (check:heights).
    const tiers = new Map<number, number[]>();
    items.forEach((p, i) => tiers.set(p.speakers.length, [...(tiers.get(p.speakers.length) ?? []), i]));
    const table = (is: number[]) => `<div class="mt-wrap"><table class="most-table">${head}<tbody>${is.map((i) => tr(items[i] as PieceInfo, i)).join('')}</tbody></table></div>`;
    const secs: Sec[] = [...tiers].map(([v, is]) => ({ id: `v-${v}`, label: `${num(v)} ${ctx.t('speakers')}`, count: is.length, body: table(is) }));
    const first = secs[0]?.id;
    return `${pageHead(ctx, ctx.b(route.title ?? { en: 'Most taught', he: 'הנלמדים ביותר' }), `${num(total)} ${s('maamarim')} ${sep} ${s('mostTaughtSub')}`)}${secs.length > 1 ? sections(ctx, secs, { index: 'list', closed: true, open: first ? [first] : [] }) : table(items.map((_, i) => i))}${pagerHtml(ctx, paging)}`;
  },
};
export default most;
