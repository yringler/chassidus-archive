/**
 * rambam's chapter page (`/:book/:hal/:n/`): one chapter, one row per class (English first,
 * then Yiddish, the complete cycles first within each), with the language chips the visitor
 * set on the home page. The halachos' chapters as the framework's sibling strip (C8) on top, with
 * "Chapter 12 of 53"; prev / next walk the whole
 * Mishneh Torah, so "next" from the last chapter of a halachos opens the first of the next.
 */
import type { ModuleDef } from '../../../build/context';
import { withAids } from '../../../framework/modules/aids';
import { langChips, siblings } from '../../../framework/modules/util';
import { bookHref, bookName, chapHref, chapLabel, chapterOrder, chapTitle, chapWord, crumbs, halHref, halName, layout, numeral, pn, rambam, type Chap } from './lib';

const chapter: ModuleDef = {
  name: 'site:chapter',
  pages(route, ctx) {
    if (!/:book\/:hal\/:n\//.test(route.path)) throw new Error('site:chapter needs /:book/:hal/:n/ in the path');
    return rambam(ctx).chaps.map((c) => ({
      path: route.path.replace(':book', c.hal.book.key).replace(':hal', c.hal.key).replace(':n', String(c.n)),
      vars: { book: c.hal.book.key, hal: c.hal.key, n: String(c.n) },
      title: chapTitle(c),
      data: c.sid,
    }));
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const c = R.chapBySid.get(page.data as string) as Chap;
    const h = c.hal;
    const b = h.book;
    const rows = chapterOrder(ctx, c.rows);
    const prev = R.chaps[c.i - 1];
    const next = R.chaps[c.i + 1];
    const lab = (x: Chap) => (x.hal.sid === h.sid ? chapWord(x.n) : chapLabel(x));
    const head = crumbs(ctx, [{ href: bookHref(ctx, b), html: bookName(b), book: b.n }, { href: halHref(ctx, h), html: halName(h) }, { href: null, html: chapWord(c.n) }])
      + `<header class="ms-pagehead rb-head rb-chhead" data-book="${b.n}"><span class="rb-big">${numeral(c.n)}</span><div><h1>${halName(h)} <span class="rb-h1ch">${chapWord(c.n)}</span></h1><p class="ms-sub">${ctx.statsHtml(rows, true)}</p></div></header>`
      + `<div class="rb-stripbox" data-book="${b.n}">${siblings(ctx, {
        label: `${h.en}: chapters`,
        prev: prev ? { href: chapHref(ctx, prev), label: lab(prev) } : null,
        next: next ? { href: chapHref(ctx, next), label: lab(next) } : null,
        at: [c.n, h.chaps.length],
        strip: h.chaps.map((x) => ({ href: chapHref(ctx, x), label: chapWord(x.n), n: x.n, current: x.sid === c.sid })),
      })}</div>`;
    const play = rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const body = `${langChips(ctx, rows)}<div class="ms-groups rb-chlist" data-ms-queue data-ms-filterable>${play}${ctx.list(rows, { toolbar: false })}</div>`;
    const nav = pn(ctx, prev ? { href: chapHref(ctx, prev), label: lab(prev) } : null, next ? { href: chapHref(ctx, next), label: lab(next) } : null, 'Chapters');
    return layout(ctx, R, b, withAids(ctx, c.sid, head) + body + nav);
  },
};
export default chapter;
