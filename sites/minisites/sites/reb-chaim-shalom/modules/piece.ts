/**
 * One maamar on a teacher's site: the framework `piece` (his classes on it, in class order),
 * plus a link to the same maamar in the sister site `maamarim` when other teachers taught it,
 * a link to the study guide to it (`guides.json`), and a link back to the board.
 * params: those of `piece` (`:piece` in the path), and `drop`, `others`, `min_speakers` as in
 * `site:maamarim`.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { guideLine } from '../../../framework/modules/guide/index';
import piece from '../../../framework/modules/piece/index';
import { droppedPiece, othersLink } from './maamarim';
import { oneTeacher, params, strList } from './lib';

const ryPiece: ModuleDef = {
  name: 'site:piece',
  pages(route, ctx) {
    const drop = strList(params(route), 'drop');
    return piece.pages(route, ctx).filter((pg) => !droppedPiece((pg.data as { sid: string }).sid, drop));
  },
  render(page, route, ctx) {
    const html = oneTeacher(ctx, piece.render(page, route, ctx));
    const sid = (page.data as { sid: string }).sid;
    const back = ctx.href('site:maamarim');
    const bits = [guideLine(ctx, sid), othersLink(ctx, params(route), sid), back ? `<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All maamarim', he: 'כל המאמרים' })}</a>` : ''].filter(Boolean);
    if (!bits.length) return html;
    const line = `<p class="ry-course-tags">${bits.join(' ')}</p>`;
    const at = html.indexOf('</header>');
    return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
  },
};
export default ryPiece;
