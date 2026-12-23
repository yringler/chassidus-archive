/**
 * One maamar on a teacher's site: the framework `piece` (his classes on it, in class order),
 * plus a link to the same maamar in the sister site `maamarim` when other teachers taught it,
 * a link back to the board, and the study guide and teachers side by side on it (framework/modules/aids.ts).
 * params: those of `piece` (`:piece` in the path), and `drop`, `others`, `min_speakers` as in
 * `site:maamarim`.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { withAids } from '../../../framework/modules/aids';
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
    const sid = (page.data as { sid: string }).sid;
    const html = withAids(ctx, sid, oneTeacher(ctx, piece.render(page, route, ctx)));
    const back = ctx.href('site:maamarim');
    const bits = [othersLink(ctx, params(route), sid), back ? `<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All maamarim', he: 'כל המאמרים' })}</a>` : ''].filter(Boolean);
    if (!bits.length) return html;
    const line = `<p class="ry-course-tags">${bits.join(' ')}</p>`;
    const at = html.indexOf('</header>');
    return at < 0 ? line + html : html.slice(0, at + 9) + line + html.slice(at + 9);
  },
};
export default ryPiece;
