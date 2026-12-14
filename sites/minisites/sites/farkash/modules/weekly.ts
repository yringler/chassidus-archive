/**
 * `/weekly/`: his weekly shiur on Heichal Menachem, one numbered list in the source's own order
 * (the rows' place in their HM category, `units[].ord`). The page says why it is one list: the
 * data gives these rows no parsha, no date and no series (see the spec's data gaps), so nothing
 * splits them yet; they are shown in ranges of 20 by that order.
 * params: where
 */
import { pageHead, type ModuleDef } from '../../../build/context';
import { orderIn } from '../../../build/derive';
import { partStrip, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { params } from './lib';

const weekly: ModuleDef = {
  name: 'site:weekly',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'שיעור שבועי', en: 'Weekly shiur' } }],
  render(page, route, ctx) {
    const rows = [...ctx.filter(ctx.rows, params(route)['where'])].sort((a, b) => orderIn(a, a.units[0]?.uid ?? null) - orderIn(b, b.units[0]?.uid ?? null) || a.o - b.o);
    const why = `<p class="ms-note fk-note">${ctx.b({
      en: 'One list, in the order Heichal Menachem files them. Most of these classes are titled only "weekly shiur on the parsha", and the catalogue has no parsha, date or series for them, so they cannot yet be put under their weeks. The few that name a parsha say so in their title.',
      he: 'רשימה אחת, בסדר שהיכל מנחם מתייק אותם. רוב השיעורים נקראים רק "שיעור שבועי על הפרשה", ובקטלוג אין להם פרשה, תאריך או סדרה, ולכן עדיין אי אפשר לסדרם לפי השבועות. המעטים שמזכירים פרשה אומרים זאת בשמם.',
    })}</p>`;
    // Ranges of 20 in that order (C6): the only split the data allows.
    const { strip, ranges } = partStrip(ctx, rows.length, 20);
    const secs: Sec[] = ranges.map((r) => {
      const rs = rows.slice(r.from - 1, r.to);
      return { id: r.id, label: `<span dir="ltr">${num(r.from)}–${num(r.to)}</span>`, count: rs.length, hours: ctx.stats(rs).h, body: `<div class="fk-range" style="counter-reset: fk ${r.from - 1}">${ctx.list(rs, { cls: 'fk-numbered' })}</div>` };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${why}${strip}${sections(ctx, secs, { index: 'none' })}`;
  },
};
export default weekly;
