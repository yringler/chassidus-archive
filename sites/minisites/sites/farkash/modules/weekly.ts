/**
 * `/weekly/`: his weekly shiur on Heichal Menachem: the series `series` (unified `hm_shelf` series
 * 391490085, `שיעורים מיוחדים / ר' אשר פרקש`), one numbered list in the series' order (`Series.r`,
 * `order_method` `class_part`), in ranges of 20. A row whose class date the data states
 * (`class_date.taught_year`, never the `ceiling`) shows the year. The page says why it is one list:
 * the data gives most of these rows no parsha and no date (see the spec's data gaps), so nothing
 * splits them yet.
 * params: where, series
 */
import { pageHead, type ModuleDef } from '../../../build/context';
import { hebYear, partStrip, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { params, taughtTag } from './lib';

const weekly: ModuleDef = {
  name: 'site:weekly',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'שיעור שבועי', en: 'Weekly shiur' } }],
  render(page, route, ctx) {
    const p = params(route);
    const s = ctx.model.series.get(String(p['series']));
    if (!s) throw new Error(`farkash /weekly/: series ${String(p['series'])} is not in the data`);
    const at = new Map(s.r.map((o, i) => [o, i]));
    const rows = [...ctx.filter(ctx.rows, p['where'])].sort((a, b) => (at.get(a.o) ?? 1e9) - (at.get(b.o) ?? 1e9) || a.o - b.o);
    const dated = rows.filter((r) => taughtTag(r)).length;
    const years = [...new Set(rows.map((r) => r.class_date?.taught_year).filter((y): y is number => !!y))].sort();
    const span = years.length ? `${years[0]}${years.length > 1 ? `–${years[years.length - 1]}` : ''}` : '';
    const spanHe = years.length ? `${hebYear(years[0] as number)}${years.length > 1 ? `–${hebYear(years[years.length - 1] as number)}` : ''}` : '';
    const why = `<p class="ms-note fk-note">${ctx.b({
      en: `One list, in the order of the series on Heichal Menachem. Most of these classes are titled only "weekly shiur on the parsha", and the data has no parsha for them, so they cannot yet be put under their weeks. ${dated ? `${num(dated)} of the ${num(rows.length)} carry the year they were given (${span}), shown on the row.` : ''}`,
      he: `רשימה אחת, בסדר הסדרה בהיכל מנחם. רוב השיעורים נקראים רק "שיעור שבועי על הפרשה", ובנתונים אין להם פרשה, ולכן עדיין אי אפשר לסדרם לפי השבועות. ${dated ? `ל־${num(dated)} מתוך ${num(rows.length)} ידועה השנה שבה נאמרו (${spanHe}), והיא מופיעה בשורה.` : ''}`,
    })}</p>`;
    // Ranges of 20 in that order (C6): the only split the data allows.
    const { strip, ranges } = partStrip(ctx, rows.length, 20);
    const secs: Sec[] = ranges.map((r) => {
      const rs = rows.slice(r.from - 1, r.to);
      return { id: r.id, label: `<span dir="ltr">${num(r.from)}–${num(r.to)}</span>`, count: rs.length, hours: ctx.stats(rs).h, body: `<div class="fk-range" style="counter-reset: fk ${r.from - 1}">${ctx.list(rs, { cls: 'fk-numbered', x: taughtTag })}</div>` };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${why}${strip}${sections(ctx, secs, { index: 'none' })}`;
  },
};
export default weekly;
