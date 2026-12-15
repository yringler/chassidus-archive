/**
 * `/parsha/`: every parsha of the year as a grid by chumash (the `parsha` facet), each cell with
 * the number of his classes on it (the `parsha` field) and a link to its page (the `today` route,
 * `/parsha/:parsha/`); parshiyos he has nothing on are greyed. Below, the same parshiyos as a list
 * of his courses, for reading without the grid.
 */
import type { Sid } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { courseOf, parshaOrd, t2 } from './lib';

const parsha: ModuleDef = {
  name: 'site:parsha',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'פרשה', en: 'Parsha' } }];
  },
  render(page, _route, ctx) {
    const all = ctx.model.subjects.filter((s) => s.facet === 'parsha').sort((a, b) => parshaOrd(ctx, a.sid) - parshaOrd(ctx, b.sid));
    const rowsOn = (sid: Sid) => ctx.rows.filter((r) => r.parsha.includes(sid));
    const books = new Map<number | null, typeof all>();
    for (const s of all) books.set(s.parent, [...(books.get(s.parent) ?? []), s]);
    const grid = [...books.entries()].map(([b, ps]) => {
      const book = b !== null ? ctx.model.subjects[b] : undefined;
      const cells = ps.map((s) => {
        const n = rowsOn(s.sid).length;
        const lab = ctx.subjectHtml(s.sid);
        if (!n) return `<li class="kp-cell is-empty"><span>${lab}</span></li>`;
        const href = ctx.href('today', (q) => q['by'] === 'parsha', { parsha: ctx.sectionKey(s.sid) });
        return `<li class="kp-cell"><a href="${esc(href ?? '#')}">${lab}<span class="kp-cell-n">${num(n)}</span></a></li>`;
      }).join('');
      const name = book ? ctx.subjectHtml(book.sid) : '';
      return `<section class="kp-book"><h2>${name}</h2><nav data-sec-index data-grid="parsha" aria-label="${esc(book?.label_en ?? 'Parshiyos')}"><ol class="kp-grid">${cells}</ol></nav></section>`;
    }).join('');
    const rows = ctx.rows.filter((r) => r.parsha.length);
    const co = courseOf(ctx);
    const courses = new Set(rows.map((r) => co.get(r.id)).filter(Boolean));
    const sub = `${ctx.statsHtml(rows)} · ${t2(`${courses.size} courses on ${all.filter((s) => rowsOn(s.sid).length).length} parshiyos`, `${courses.size} קורסים על ${all.filter((s) => rowsOn(s.sid).length).length} פרשיות`)}`;
    return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="kp-intro">${t2('His maamarim in Torah Or and Likkutei Torah and his Likkutei Sichos classes, by the parsha they are on. The number is the count of sessions.', 'מאמריו בתורה אור ובלקוטי תורה ושיעוריו בלקוטי שיחות, לפי הפרשה. המספר הוא מספר השיעורים.')}</p>${grid}`;
  },
};
export default parsha;
