/**
 * maamarim's alphabetical index of every ד"ה, grouped by first letter in dense columns,
 * with a letter bar. Split into pages (`page/<n>/`) at letter boundaries when the entries pass
 * about 100 KB, so no page nears the 150 KB cap.
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { pagePath, pagerHtml, pageTitle, type Paging } from '../../../framework/modules/util';
import { entry, legend, pieces, s, sortKey, type PieceInfo } from './lib';

const BUDGET = 100 * 1024;

function letterOf(p: PieceInfo): string {
  const k = sortKey(p.label);
  const c = [...k].find((ch) => /[א-ת]/.test(ch));
  return c ?? '#';
}

interface Letter { l: string; items: PieceInfo[]; html: string }

function letters(ctx: SiteCtx): Letter[][] {
  return ctx.cache('maamarim:alefbeis', () => {
    const list = [...pieces(ctx).values()].sort((a, b) => sortKey(a.label).localeCompare(sortKey(b.label), 'he') || (a.year ?? 0) - (b.year ?? 0));
    const by = new Map<string, PieceInfo[]>();
    for (const p of list) by.set(letterOf(p), [...(by.get(letterOf(p)) ?? []), p]);
    const ls: Letter[] = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], 'he')).map(([l, items]) => ({ l, items, html: `<section class="ab-letter" id="l-${encodeURIComponent(l)}"><h2 lang="he">${esc(l)}</h2><ul lang="he" dir="rtl" class="cat-list cat-cols">${items.map((p) => entry(ctx, p, { owner: (p.siblings.length > 0) })).join('')}</ul></section>` }));
    const pages: Letter[][] = [];
    let cur: Letter[] = [];
    let bytes = 0;
    for (const x of ls) {
      const b = Buffer.byteLength(x.html);
      if (cur.length && bytes + b > BUDGET) {
        pages.push(cur);
        cur = [];
        bytes = 0;
      }
      cur.push(x);
      bytes += b;
    }
    if (cur.length) pages.push(cur);
    return pages;
  });
}

const alefbeis: ModuleDef = {
  name: 'site:alefbeis',
  pages(route, ctx) {
    const title = route.title ?? { en: 'Alef-beis', he: 'א-ב' };
    const pg = letters(ctx);
    return pg.map((_, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { base: route.path, page: i + 1, pages: pg.length } satisfies Paging }));
  },
  render(page, _route, ctx) {
    const paging = page.data as Paging;
    const pg = letters(ctx);
    const mine = pg[paging.page - 1] ?? [];
    const bar = pg.flatMap((ls, i) => ls.map((x) => {
      const href = i + 1 === paging.page ? `#l-${encodeURIComponent(x.l)}` : `${ctx.base}${pagePath(paging.base, i + 1)}#l-${encodeURIComponent(x.l)}`;
      return `<li><a href="${esc(href)}">${esc(x.l)}</a></li>`;
    })).join('');
    const labels = pg.map((ls) => `<span lang="he">${esc(ls[0]?.l ?? '')}–${esc(ls[ls.length - 1]?.l ?? '')}</span>`);
    const n = pieces(ctx).size;
    return `${pageHead(ctx, s('alefBeis'), `${num(n)} ${s('maamarim')} · ${s('alefBeisSub')}`)}<nav class="ab-bar" lang="he" dir="rtl" aria-label="א-ב"><ul>${bar}</ul></nav>${legend(ctx)}${mine.map((x) => x.html).join('')}${pagerHtml(ctx, { ...paging, labels })}`;
  },
};
export default alefbeis;
