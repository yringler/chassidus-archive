/** `site:teachers`: the teachers, each with his classes in the order of the sefer. The recordings that later ones replaced are not counted: they are under More. */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { bySpeaker } from '../../../framework/modules/util';
import { current } from './lib';

const teachers: ModuleDef = {
  name: 'site:teachers',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const named = bySpeaker(current(ctx)).filter((x): x is [number, (typeof x)[1]] => x[0] !== null);
    const items = named.map(([sp, rs]) => {
      const href = ctx.href('site:teacher', () => true, { speaker: String(sp) }) as string;
      return `<li><a class="sh-ch" href="${esc(href)}"><span class="sh-ch-n">${ctx.speakerHtml(sp)}</span><span class="sh-ch-m">${ctx.statsHtml(rs)} · ${[...new Set(rs.map((r) => r.l))].flatMap((l) => (l ? [ctx.t(l)] : [])).join(', ')}</span></a></li>`;
    }).join('');
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(named.flatMap(([, rs]) => rs)))}<ul class="sh-chapters">${items}</ul>`;
  },
};
export default teachers;
