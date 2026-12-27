/**
 * `site:toc`: the introduction and the chapters, in the order of the sefer, each with its classes and a link to its text. It
 * is the list of the texts as well (`BOOKS.derech_chaim` in packages/data/src/follow.ts): there are seventeen of both.
 */
import { esc, bi, pageHead, type ModuleDef } from '../../../build/context';
import { rowsUnder } from '../../../framework/modules/util';
import { chapterHref, chapters, textOf } from './lib';

const toc: ModuleDef = {
  name: 'site:toc',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const list = chapters(ctx);
    const items = list.map((s) => {
      const text = textOf(ctx, s.sid);
      const follow = text ? `<a class="dc-follow" href="${esc(text.page)}">${bi('Follow in the text', 'לעקוב בפנים')}</a>` : '';
      return `<li data-sid="${esc(s.sid)}"><a class="dc-ch" href="${esc(chapterHref(ctx, s))}"><span class="dc-ch-n">${ctx.subjectHtml(s.sid)}</span><span class="dc-ch-m">${ctx.statsHtml(rowsUnder(ctx, ctx.rows, s.sid))}</span></a>${follow}</li>`;
    }).join('');
    const lede = `<p class="dc-note">${bi('Open a chapter for its classes, or its text to follow along while a class plays: AI marks the place as the teacher reads.',
      'פותחים פרק ורואים את שיעוריו, או את הטקסט שלו כדי לעקוב בזמן השיעור: הבינה המלאכותית מסמנת את המקום בזמן הקריאה.')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows.filter((r) => list.some((s) => r.section.includes(s.sid)))))}${lede}<ul class="dc-chapters" data-sec-index>${items}</ul>`;
  },
};
export default toc;
