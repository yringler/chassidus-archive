/**
 * `/maamarim/`: Sefer HaMaamarim as he taught it, a מפתח of years. One group per Rebbe (`rebbes`
 * order), one line per year: the year as a large numeral, "N of M maamarim", his classes and
 * hours; each line opens the year's page (`site:book`), which holds exactly the classes counted.
 * Melukat comes last, by volume; then the page of the Rebbe's maamarim by the year they were said (`rebbe`: its route
 * path), and the classes on a Sefer HaMaamarim whose year the data does not give.
 * params: where (the maamarim), rebbes?: [sid…], intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { bookTitle, books, catalogMaamarim, maamarim, nh, params, partX, SEP, yearNumeral, type Book } from './lib';
import { doorRows, resolved } from './doors';
import { group, hebYear, yearNum } from '../../../framework/modules/util';

const years: ModuleDef = {
  name: 'site:years',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'ספר המאמרים', en: 'Sefer HaMaamarim' } }],
  render(page, route, ctx) {
    const p = params(resolved(ctx, route));
    const bs = books(ctx, p['where'], Array.isArray(p['rebbes']) ? p['rebbes'].map(String) : []);
    const line = (b: Book) => {
      const href = ctx.href('site:book', () => true, { book: b.key });
      const { pieces, loose } = maamarim(ctx, b.rows);
      const m = catalogMaamarim(ctx, b);
      const of = m ? `<span class="fk-of">${ctx.b({ en: `${num(pieces.length)} of ${num(m)} maamarim`, he: `${num(pieces.length)} מתוך ${num(m)} מאמרים` })}</span>` : `<span class="fk-of">${ctx.b({ en: `${num(pieces.length)} maamarim`, he: `${num(pieces.length)} מאמרים` })}</span>`;
      const more = loose.length ? `<span class="fk-loose">${ctx.b({ en: `+ ${num(loose.length)} other classes`, he: `ועוד ${num(loose.length)} שיעורים` })}</span>` : '';
      const big = b.year !== null ? `<span class="fk-yr">${yearNumeral(b)}</span>` : '';
      // A year line: the numeral is its name; Melukat's line is named by its volumes.
      const t = b.year !== null ? of : `<span dir="rtl" lang="he">${b.vols.map((v) => `<span>${esc(ctx.subject(v)?.short?.he ?? ctx.subject(v)?.label_he ?? v)}</span>`).join(SEP)}</span>`;
      const meta = [b.year === null ? of : '', more].filter(Boolean).join('');
      return `<li class="fk-year"><a href="${esc(href ?? '#')}">${big}<span class="fk-year-t">${t}</span><span class="fk-lead" aria-hidden="true"></span>${nh(ctx, b.rows)}${meta ? `<span class="fk-year-m">${meta}</span>` : ''}</a></li>`;
    };
    const groups = new Map<string, Book[]>();
    for (const b of bs) {
      const k = b.key === 'melukat' ? 'melukat' : (b.rebbe ?? '');
      groups.set(k, [...(groups.get(k) ?? []), b]);
    }
    const body = [...groups.entries()].map(([k, list]) => {
      const head = k === 'melukat' ? ctx.b({ en: 'Sefer HaMaamarim Melukat', he: 'ספר המאמרים מלוקט' }) : k ? ctx.subjectHtml(k) : ctx.t('other');
      const rows = list.flatMap((b) => b.rows);
      return `<section class="fk-rebbe"><h2>${head} <span class="fk-h2-n">${ctx.statsHtml([...new Set(rows)])}</span></h2><ol class="fk-mafteach">${list.map(line).join('')}</ol></section>`;
    }).join('');
    const all = ctx.filter(ctx.rows, p['where']);
    const inBook = new Set(bs.flatMap((b) => b.rows));
    const loose = all.filter((r) => !inBook.has(r));
    const inTwo = bs.reduce((a, b) => a + b.rows.length, 0) - inBook.size;
    // The Rebbe's maamarim on no volume: a page of their own.
    const rr = ctx.routes.find((r) => r.module === 'site:rebbe');
    const said = rr ? doorRows(ctx, 'rebbe') : [];
    const ys = said.flatMap((r) => r.year.map((y) => yearNum(y) ?? 0)).filter(Boolean).sort((a, b) => a - b);
    const rebbe = rr && said.length ? `<section class="fk-rebbe"><h2>${ctx.b(rr.title)} <span class="fk-h2-n">${ctx.statsHtml(said)}</span></h2><ol class="fk-mafteach"><li class="fk-year"><a href="${esc(ctx.base + rr.path)}"><span class="fk-year-t">${ctx.b({ en: `By the year each was said, ${ys[0]} to ${ys[ys.length - 1]}`, he: `לפי השנה שבה נאמר כל מאמר, ${hebYear(ys[0] ?? 0)} עד ${hebYear(ys[ys.length - 1] ?? 0)}` })}</span><span class="fk-lead" aria-hidden="true"></span>${nh(ctx, said)}</a></li></ol></section>` : '';
    const lists = [...new Set(loose.map((r) => r.series_id))].map((id) => {
      const rs = loose.filter((r) => r.series_id === id).sort((a, b) => (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
      const name = id ? ctx.model.series.get(id)?.name : null;
      return `${name ? `<h3 class="fk-sub"><span dir="auto">${esc(name)}</span> <span class="ms-n">${num(rs.length)}</span></h3>` : ''}${ctx.list(rs, { x: partX, toolbar: false })}`;
    }).join('');
    const also = loose.length ? `<div class="fk-extra">${group(ctx.b({ en: 'Also here: the year is not given in the data', he: 'עוד כאן: השנה לא צוינה בנתונים' }), lists, { open: false, count: loose.length, hours: ctx.stats(loose).h, id: 'g-loose' })}</div>` : '';
    const note = inTwo > 0 ? `<p class="fk-note">${ctx.b({ en: `${num(inTwo)} ${inTwo === 1 ? 'class is' : 'classes are'} filed under two books and counted in each.`, he: `${num(inTwo)} ${inTwo === 1 ? 'שיעור מתויק' : 'שיעורים מתויקים'} בשני ספרים ונספר בכל אחד.` })}</p>` : '';
    const intro = p['intro'] ? `<p class="fk-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const legend = `<p class="fk-legend">${ctx.b({ en: '"N of M": the maamarim of that year he taught, of those the archive files under that year of Sefer HaMaamarim. Most of the Rebbe\'s maamarim are filed under Melukat or Toras Menachem instead.', he: '"N מתוך M": המאמרים של השנה שלימד, מתוך אלה שהארכיון מתייק תחת אותה שנה בספר המאמרים. רוב מאמרי הרבי מתויקים במלוקט או בתורת מנחם.' })}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}${body}${rebbe}${also}${legend}${note}`;
  },
};
export default years;
