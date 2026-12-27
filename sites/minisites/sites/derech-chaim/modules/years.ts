/** `site:years`: the years the sefer was taught in, each with the chapters its classes are on, and the sets that state no year. */
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { courseHref, courses, reached } from './lib';

const years: ModuleDef = {
  name: 'site:years',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const items = courses(ctx).map((c) => {
      const on = reached(ctx, c.rows);
      const [a, z] = [on[0], on[on.length - 1]];
      const span = !a || !z ? '' : a === z ? ctx.subjectHtml(a.sid) : `${ctx.subjectHtml(a.sid)} – ${ctx.subjectHtml(z.sid)}`;
      return `<li><a class="dc-ch" href="${esc(courseHref(ctx, c))}"><span class="dc-ch-n">${c.html}</span><span class="dc-ch-m">${ctx.statsHtml(c.rows)}</span>${span ? `<span class="dc-ch-s">${span}</span>` : ''}</a></li>`;
    }).join('');
    const lede = `<p class="dc-note">${bi('Hear the sefer the way it was taught: each year’s classes in order, one after the other.', 'לשמוע את הספר כפי שנלמד: שיעורי כל שנה לפי הסדר, בזה אחר זה.')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows))}${lede}<ul class="dc-chapters" data-sec-index>${items}</ul>`;
  },
};
export default years;
