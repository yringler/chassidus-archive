/**
 * rambam's halachos page (`/:book/:hal/`): the chapters as a strip of numbered squares, then
 * a table of chapters × teachers (which teachers cover each chapter), then any classes on the
 * halachos as a whole. Prev / next cross into the neighbouring halachos, also across books.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { bySpeaker, langChips } from '../../../framework/modules/util';
import { bookHref, bookName, chapHref, chapterOrder, crumbs, figures, halHref, halName, halTitle, layout, numeral, pn, rambam, strip, t, trHtml, type Hal } from './lib';

const halachos: ModuleDef = {
  name: 'site:halachos',
  pages(route, ctx) {
    if (!route.path.includes(':book') || !route.path.includes(':hal')) throw new Error('site:halachos needs :book and :hal in the path');
    return rambam(ctx).hals.map((h) => ({
      path: route.path.replace(':book', h.book.key).replace(':hal', h.key),
      vars: { book: h.book.key, hal: h.key },
      title: halTitle(h),
      data: h.sid,
    }));
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const h = R.hals.find((x) => x.sid === page.data) as Hal;
    const b = h.book;
    const teachers = bySpeaker(h.rows).filter(([id]) => id !== null);
    const head = `${crumbs(ctx, [{ href: bookHref(ctx, b), html: bookName(b), book: b.n }, { href: null, html: halName(h) }])}`
      + `<header class="ms-pagehead rb-head" data-book="${b.n}"><p class="rb-kicker">${bookName(b)}</p><h1>${halName(h)}</h1>${h.tr ? `<p class="rb-tr ui-en">${trHtml(h)}</p>` : ''}`
      + `${figures([[h.chaps.length, t('chapters')], [h.rows.length, t('classes')], [teachers.length, ctx.t('teachers')]])}</header>`;
    const parts: string[] = [head];
    if (h.chaps.length) {
      parts.push(`<div class="rb-stripbox" data-book="${b.n}">${strip(ctx, h, null, 'hal')}</div>`);
      const cols = teachers.map(([id, rs]) => `<th scope="col"><span class="rb-colh">${ctx.speakerHtml(id)}</span>${rs[0]?.l ? `<span class="rb-coll">${ctx.t(rs[0].l)}</span>` : ''}</th>`).join('');
      const body = h.chaps.map((c) => {
        const cells = teachers.map(([id]) => {
          const n = c.rows.filter((r) => r.speaker_id === id).length;
          return n ? `<td class="rb-on"><span aria-hidden="true">●</span><span class="ms-vh">✓</span>${n > 1 ? `<sup>${n}</sup>` : ''}</td>` : '<td class="rb-off"><span aria-hidden="true">·</span></td>';
        }).join('');
        return `<tr><th scope="row"><a class="rb-chlink" href="${esc(chapHref(ctx, c))}">${numeral(c.n)}</a></th>${cells}<td class="rb-num">${num(c.rows.length)}</td></tr>`;
      }).join('');
      parts.push(`<h2 class="rb-h2">${t('coverage')}</h2><div class="rb-scroll"><table class="rb-table rb-cov" data-book="${b.n}"><thead><tr><th scope="col">${t('chapter')}</th>${cols}<th scope="col">${t('classes')}</th></tr></thead><tbody>${body}</tbody></table></div>`);
    }
    if (h.loose.length) {
      const rows = chapterOrder(ctx, h.loose);
      parts.push(`<section class="rb-loose"><h2 class="rb-h2">${t('whole')}</h2>${langChips(ctx, rows)}<div data-ms-queue data-ms-filterable>${ctx.list(rows)}</div></section>`);
    }
    const prev = R.hals[h.i - 1];
    const next = R.hals[h.i + 1];
    const lab = (x: Hal) => (x.book.key !== b.key ? `${bookName(x.book)} · ${halName(x)}` : halName(x));
    parts.push(pn(ctx, prev ? { href: halHref(ctx, prev), label: lab(prev) } : null, next ? { href: halHref(ctx, next), label: lab(next) } : null, 'Halachos', [h.i + 1, R.hals.length]));
    return layout(ctx, R, b, parts.join(''));
  },
};
export default halachos;
