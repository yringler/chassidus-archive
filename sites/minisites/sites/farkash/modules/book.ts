/**
 * `/maamarim/:book/`: one year of Sefer HaMaamarim (or Melukat) as he taught it, in the order of
 * the year: the parshiyos by chumash, then the yamim tovim from Tishrei on (lib `byPlace`:
 * `parsha`, `cal`). A one-part maamar plays in place, titled by its ד"ה
 * (`pieces.json` `label_he`); a maamar in several parts links to its own page. Rows with no
 * `piece_sid` are listed last under their own heading. Melukat is grouped by volume instead.
 * params: where (the maamarim), others? (as reb-yoel `site:maamarim`)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, secId, type Sec } from '../../../framework/modules/util';
import { renderRow } from '../../../framework/shared/row';
import { toHtml } from '../../../framework/shared/vnode';
import { num } from '../../../framework/shared/format';
import { ROW_LABELS } from '../../../build/context';
import { othersLink } from '../../reb-yoel/modules/maamarim';
import { bookFullTitle, bookTitle, books, byPlace, catalogMaamarim, maamarim, nh, params, pieceKey, pieceOrd, placeLabel, placeTag, progress, type Book, type Maamar } from './lib';
import { resolved } from './doors';

/** A one-part maamar as a playable row titled by its ד"ה; a longer one as a line to its page. */
export function maamarItem(ctx: SiteCtx, b: Book, m: Maamar, others: Record<string, unknown>): string {
  const tag = placeTag(ctx, m.rows);
  const oth = othersLink(ctx, others, m.sid, true);
  if (m.rows.length === 1) {
    const r = m.rows[0] as RecordingDetail;
    const d = ctx.rowData(r, tag);
    d.t = m.label;
    const html = toHtml(renderRow(d, ROW_LABELS));
    return oth ? html.replace(/<span class="ms-row-links">/, `<span class="ms-row-links">${oth}`) : html;
  }
  const href = ctx.href('site:maamar', () => true, { book: b.key, piece: pieceKey(ctx, m.sid) });
  const t = `<span class="fk-dh" dir="auto">${esc(m.label)}</span>`;
  const meta = tag ? `<span class="fk-tag">${ctx.b({ en: tag[0], he: tag[1] })}</span>` : '';
  return `<li class="fk-multi" id="m-${esc(pieceKey(ctx, m.sid))}"><a href="${esc(href ?? '#')}"><span class="fk-multi-i" aria-hidden="true">${num(m.rows.length)}</span><span class="fk-multi-main">${t}${meta}</span><span class="fk-lead" aria-hidden="true"></span>${nh(ctx, m.rows, true)}</a>${oth ? ` ${oth}` : ''}</li>`;
}

function listOf(ctx: SiteCtx, b: Book, ms: Maamar[], others: Record<string, unknown>): string {
  const playable = ms.some((m) => m.rows.length === 1 && m.rows[0]?.play);
  const bar = playable && ms.filter((m) => m.rows.length === 1).length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  return `<div class="ms-listwrap">${bar}<ol class="ms-list fk-list" data-ms-list>${ms.map((m) => maamarItem(ctx, b, m, others)).join('')}</ol></div>`;
}

const book: ModuleDef = {
  name: 'site:book',
  pages(route, ctx) {
    return books(ctx, params(resolved(ctx, route))['where']).map((b) => ({
      path: route.path.replace(':book', b.key),
      vars: { book: b.key },
      title: bookFullTitle(ctx, b),
      data: b.key,
    }));
  },
  render(page, route, ctx) {
    const p = params(resolved(ctx, route));
    const all = books(ctx, p['where']);
    const i = all.findIndex((x) => x.key === page.data);
    const b = all[i] as Book;
    const { pieces, loose } = maamarim(ctx, b.rows);
    const secs: Sec[] = [];
    if (b.key === 'melukat') {
      for (const v of b.vols) {
        const ms = pieces.filter((m) => m.rows.some((r) => r.section.includes(v)));
        const rows = ms.flatMap((m) => m.rows);
        secs.push({ id: secId('v-', ctx.sectionKey(v)), label: `<span dir="auto">${esc(ctx.subject(v)?.short?.he ?? ctx.subject(v)?.label_he ?? v)}</span>`, count: rows.length, hours: ctx.stats(rows).h, body: listOf(ctx, b, ms, p) });
      }
      const none = pieces.filter((m) => !m.rows.some((r) => r.section.some((s) => b.vols.includes(s))));
      const rows = none.flatMap((m) => m.rows);
      if (none.length) secs.push({ id: 'v-none', label: ctx.b({ en: 'Volume not given', he: 'החלק לא צוין' }), count: rows.length, hours: ctx.stats(rows).h, body: listOf(ctx, b, none, p) });
    } else {
      for (const g of byPlace(ctx, pieces, (m) => m.rows, (m) => pieceOrd(ctx, m))) {
        const rows = g.items.flatMap((m) => m.rows);
        secs.push({ id: secId('g-', g.group), label: placeLabel(ctx, g.group), count: rows.length, hours: ctx.stats(rows).h, body: listOf(ctx, b, g.items, p) });
      }
    }
    if (loose.length) {
      secs.push({
        id: 'g-loose', label: ctx.b(b.key === 'melukat' ? { en: 'Also here: the maamar is not named in the data', he: 'עוד כאן: המאמר לא צוין בנתונים' } : { en: 'Also in this year: classes not filed under one maamar', he: 'עוד בשנה זו: שיעורים שאינם על מאמר אחד' }), count: loose.length, hours: ctx.stats(loose).h,
        body: `<p class="fk-note"${b.key === 'melukat' ? ' hidden' : ''}>${ctx.b({ en: 'A hemshech, a reshima or a biur: the catalogue gives these no maamar of their own.', he: 'המשך, רשימה או ביאור: בקטלוג אין להם מאמר משלהם.' })}</p>${ctx.list(loose, { x: (r) => (r.part_no !== null ? [`Part ${r.part_no}`, `חלק ${r.part_no}`] : null) })}`,
      });
    }
    const m = catalogMaamarim(ctx, b);
    const of = b.key !== 'melukat' && m ? ctx.b({ en: `${num(pieces.length)} of the ${num(m)} maamarim the archive files under this year`, he: `${num(pieces.length)} מתוך ${num(m)} המאמרים שהארכיון מתייק תחת שנה זו` }) : ctx.b({ en: `${num(pieces.length)} maamarim`, he: `${num(pieces.length)} מאמרים` });
    const sub = `${ctx.statsHtml(b.rows)} <span class="ms-sep" aria-hidden="true">·</span> ${of}`;
    const legend = `<p class="fk-legend">${ctx.b({ en: 'A maamar in one class plays here; a number before a maamar is its count of parts, and opens it.', he: 'מאמר בשיעור אחד מתנגן כאן; מספר לפני מאמר הוא מספר חלקיו, ופותח אותו.' })}</p>`;
    const nav = (x: Book | undefined) => {
      if (!x) return null;
      const href = ctx.href('site:book', () => true, { book: x.key });
      return href ? { href, label: ctx.b(bookTitle(ctx, x)) } : null;
    };
    return `${pageHead(ctx, ctx.b(bookFullTitle(ctx, b)), sub)}${progress(ctx, `book-${b.key}`, b.rows)}${legend}${sections(ctx, secs)}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default book;
