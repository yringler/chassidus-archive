/**
 * rambam's book page (`/:book/`): the halachos of one book, in the Rambam's order, as a table:
 * name, chapters, classes, teachers, and the chapter strip. Prev / next cross to the next book.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { bookHref, bookName, bookTitle, crumbs, figures, halHref, halName, layout, numeral, pn, rambam, strip, t, trHtml, type Book } from './lib';

const book: ModuleDef = {
  name: 'site:book',
  pages(route, ctx) {
    if (!route.path.includes(':book')) throw new Error('site:book needs :book in the path');
    return rambam(ctx).books.map((b) => ({ path: route.path.replace(':book', b.key), vars: { book: b.key }, title: bookTitle(b), data: b.key }));
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const i = R.books.findIndex((b) => b.key === page.data);
    const b = R.books[i] as Book;
    const nCh = b.hals.reduce((s, h) => s + h.chaps.length, 0);
    const sp = new Set(b.rows.map((r) => r.speaker_id).filter((x) => x !== null));
    const head = `${crumbs(ctx, [{ href: null, html: bookName(b), book: b.n }])}<header class="ms-pagehead rb-head" data-book="${b.n}"><p class="rb-kicker">${numeral(b.n)} / ${numeral(14)}</p><h1>${bookName(b)}</h1>${figures([[b.hals.length, t('halachos')], [nCh, t('chapters')], [b.rows.length, t('classes')], [sp.size, ctx.t('teachers')]])}</header>`;
    const rows = b.hals.map((h, k) => {
      const tsp = new Set(h.rows.map((r) => r.speaker_id).filter((x) => x !== null));
      return `<tr><td class="rb-num">${numeral(k + 1)}</td><th scope="row"><a href="${esc(halHref(ctx, h))}">${halName(h)}</a>${h.tr ? `<span class="rb-tr ui-en">${trHtml(h)}</span>` : ''}</th><td class="rb-num">${num(h.chaps.length)}</td><td class="rb-num">${num(h.rows.length)}</td><td class="rb-num">${num(tsp.size)}</td><td class="rb-stripcell">${h.chaps.length ? strip(ctx, h, null, 'book') : ''}</td></tr>`;
    });
    const table = `<table class="rb-table rb-hal-table" data-book="${b.n}"><thead><tr><th scope="col"><span class="ms-vh">#</span></th><th scope="col">${t('halachos')}</th><th scope="col">${t('chapters')}</th><th scope="col">${t('classes')}</th><th scope="col">${ctx.t('teachers')}</th><th scope="col"><span class="ms-vh">${t('chapters')}</span></th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    const prev = R.books[i - 1];
    const next = R.books[i + 1];
    const nav = pn(ctx, prev ? { href: bookHref(ctx, prev), label: bookName(prev) } : null, next ? { href: bookHref(ctx, next), label: bookName(next) } : null, 'Books', [i + 1, R.books.length]);
    return layout(ctx, R, b, `${head}<div class="rb-scroll">${table}</div>${nav}`);
  },
};
export default book;
