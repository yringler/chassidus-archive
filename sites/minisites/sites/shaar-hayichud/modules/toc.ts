/** `site:toc`: the chapters, each with its classes and links to its text and its study guides, each by its teacher. */
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { rowsUnder } from '../../../framework/modules/util';
import { guidePath, guides } from '../../../framework/modules/guide/index';
import { chapterHref, chapters, current, textOf } from './lib';

const toc: ModuleDef = {
  name: 'site:toc',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const list = chapters(ctx);
    const link = (href: string, name: string): string => `<a class="sh-follow" href="${esc(href)}">${name}</a>`;
    const items = list.map((s) => {
      const text = textOf(ctx, s.sid);
      const guide = guides(ctx).filter((g) => g.chapters.some((c) => c.sid === s.sid))
        .map((g) => link(guidePath(g, s.n ?? undefined), g.by ? bi(`Guide: ${g.by[0]}`, `מדריך: ${g.by[1]}`) : bi('Study guide', 'מדריך לימוד'))).join('');
      return `<li data-sid="${esc(s.sid)}"><a class="sh-ch" href="${esc(chapterHref(ctx, s))}"><span class="sh-ch-n">${ctx.subjectHtml(s.sid)}</span><span class="sh-ch-m">${ctx.statsHtml(rowsUnder(ctx, current(ctx), s.sid))}</span></a>`
        + `<span class="sh-links">${text ? link(text.page, bi('Text', 'טקסט')) : ''}${guide}</span></li>`;
    }).join('');
    const lede = `<p class="sh-note">${bi('Open a chapter for its classes, its text to follow along while a class plays, or a teacher’s study guide of it.', 'פותחים פרק ורואים את שיעוריו, או את הטקסט שלו כדי לעקוב בזמן השיעור, או את מדריך הלימוד של אחד ממגידי השיעור (באנגלית).')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(current(ctx).filter((r) => list.some((s) => r.section.includes(s.sid)))))}${lede}<ul class="sh-chapters sh-two" data-sec-index>${items}</ul>`;
  },
};
export default toc;
