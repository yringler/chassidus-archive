/**
 * likkutei-torah's table of contents: one sefer in its printed order, set like the printed
 * page: two justified columns, a part heading per chumash, each section (parsha) with its
 * maamarim under it and dotted leaders to the counts. Each chumash is a collapsible group
 * (closed when there are two or more), so the page opens as a short outline. A section with no recordings yet is
 * listed greyed (the coverage map).
 * params: { sefer: "torah-or" | "lt" }
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { need, sections, type Sec } from '../../../framework/modules/util';
import { hrs, moreHref, partId, pieceHref, pieceName, secName, sectionHref, secs, sefer } from './sefer';
import { textsHref } from './texts';
import { withStories } from '../../_lib/stories';

const toc: ModuleDef = {
  name: 'site:toc',
  pages(route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:toc'));
    return [{ path: route.path, vars: {}, title: route.title ?? sf.def.name }];
  },
  render(_page, route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:toc'));
    const key = sf.def.key;
    const parts: Sec[] = sf.def.parts.map((part, pi): Sec => {
      const secsHtml = sf.sections.filter((s) => s.part === pi).map((s) => {
        const n = s.rows.length;
        const head = n
          ? `<a class="lt-sec-a" href="${esc(sectionHref(ctx, key, s.def))}"><span class="lt-t">${secName(s.def)}</span><span class="lt-n">${num(n)}</span></a>`
          : `<span class="lt-sec-a"><span class="lt-t">${secName(s.def)}</span><span class="lt-n lt-none">${ctx.t('missing')}</span></span>`;
        const items = s.pieces.filter((p) => p.rows.length).map((p) => {
          const sp = new Set(p.rows.map((r) => r.speaker_id).filter((x) => x !== null)).size;
          return `<li class="lt-m${sp <= 1 ? ' lt-thin' : ''}"><a href="${esc(pieceHref(ctx, key, s.def, p))}"><span class="lt-t">${pieceName(p)}</span><span class="lt-n">${num(p.rows.length)}</span></a></li>`;
        }).join('');
        const loose = s.loose.length ? `<li class="lt-m lt-loose"><a href="${esc(sectionHref(ctx, key, s.def))}#lt-loose"><span class="lt-t"><span class="ui-en">other classes on the parsha</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים על הפרשה</span></span><span class="lt-n">${num(s.loose.length)}</span></a></li>` : '';
        return `<li class="lt-sec${n ? '' : ' lt-empty'}">${head}${items || loose ? `<ul>${items}${loose}</ul>` : ''}</li>`;
      }).join('');
      const pr = sf.rows.filter((r) => sf.sections.some((s) => s.part === pi && s.rows.includes(r)));
      return { id: partId(pi), label: ctx.b(part.name), count: pr.length, body: `<div class="toc lt-toc"><ul class="lt-secs">${secsHtml}</ul></div>` };
    });
    const maamarim = sf.sections.reduce((n, s) => n + s.pieces.filter((p) => p.rows.length).length, 0);
    const sub = `${num(maamarim)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span> · ${ctx.statsHtml(sf.rows, true)}`;
    const texts = textsHref(ctx, sf.def.work.slice(5));
    const follow = texts ? `<p class="lt-parsha"><a href="${esc(texts)}"><span class="ui-en">Follow along in the text</span><span class="ui-he" lang="he" dir="rtl">לעקוב בפנים</span> →</a></p>` : '';
    const legend = `<p class="lt-legend"><span class="ui-en">Numbers are recordings. A maamar in grey has one teacher only; a parsha in grey has no class yet. The order of the parshiyos follows the printed sefer; the order of the maamarim inside a parsha is a draft (alphabetical) awaiting review.</span><span class="ui-he" lang="he" dir="rtl">המספרים הם מספר השיעורים. מאמר באפור: מגיד שיעור אחד בלבד; פרשה באפור: אין עדיין שיעור. סדר הפרשיות כסדר הספר; סדר המאמרים בתוך פרשה הוא טיוטה (לפי א״ב) הממתינה לבדיקה.</span></p>`;
    const other = sf.other.length ? `<p class="lt-other"><a href="${esc(moreHref(ctx, key))}"><span class="ui-en">${num(sf.other.length)} recordings on the sefer are not tied to a parsha or maamar</span><span class="ui-he" lang="he" dir="rtl">${num(sf.other.length)} שיעורים על הספר אינם משויכים לפרשה או למאמר</span> →</a></p>` : '';
    return `${pageHead(ctx, `<span class="lt-title">${ctx.b(sf.def.name)}</span>`, sub)}<hr class="lt-rule">${follow}${legend}${sections(ctx, parts, { index: 'auto' })}${other}<p class="lt-hours"><span class="ui-en">${hrs(secs(sf.rows))} hours in all</span><span class="ui-he" lang="he" dir="rtl">${hrs(secs(sf.rows))} שעות בסך הכול</span></p>`;
  },
};
export default withStories(toc, (route) => ({ 'torah-or': 'work:torah_or', lt: 'work:likkutei_torah' } as Record<string, string>)[String(route.params?.['sefer'] ?? '')] ?? null);
