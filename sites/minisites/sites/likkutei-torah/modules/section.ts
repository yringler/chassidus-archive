/**
 * likkutei-torah's section page: the maamarim of one parsha or section of a sefer, in the
 * draft order, each with its teachers and counts; then the classes on the parsha that are
 * not tied to one maamar (over 24: a closed group per teacher, series subheadings inside).
 * Prev / next follow the sefer; a link goes to the week's page in the sibling `parsha` site.
 * path: /<sefer>/:section/ ; params: { sefer }
 * With params.more: /<sefer>/more/, the sefer's classes with no section and no placed maamar.
 */
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { need } from '../../../framework/modules/util';
import { hrs, looseHtml, parshaSiteHref, pieceHref, pieceName, secName, sectionHref, secs, sefer, speakersOf } from './sefer';
import { textsHref } from './texts';

const section: ModuleDef = {
  name: 'site:section',
  pages(route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:section'));
    if (route.params?.['more']) {
      return sf.other.length ? [{ path: route.path, vars: {}, title: { he: `${sf.def.name.he}: בלי פרשה ובלי מאמר`, en: `${sf.def.name.en}: no section, no maamar` }, data: null }] : [];
    }
    return sf.sections.filter((s) => s.rows.length).map((s) => ({
      path: route.path.replace(':section', s.def.key),
      vars: { section: s.def.key },
      title: { he: `${s.def.name.he} · ${sf.def.name.he}`, en: `${s.def.name.en} · ${sf.def.name.en}` },
      data: s.def.key,
    }));
  },
  render(page, route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:section'));
    if (route.params?.['more']) {
      const crumb = `<p class="lt-crumb"><a href="${esc(`${ctx.base}/${sf.def.key}/`)}">${ctx.b(sf.def.name)}</a></p>`;
      const why = `<p class="lt-note"><span class="ui-en">Classes on ${esc(sf.def.name.en)} that the data ties to no parsha or section, and to no maamar that has one. They join their parsha when the data gives them a section.</span><span class="ui-he" lang="he" dir="rtl">שיעורים על ${esc(sf.def.name.he)} שבנתונים אינם משויכים לפרשה, ולא למאמר שיש לו פרשה. הם יעברו לפרשה כשיהיה להם ענין בנתונים.</span></p>`;
      return `${crumb}${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(sf.other, true))}${why}<div data-ms-queue>${looseHtml(ctx, sf.other)}</div><p><a href="${esc(`${ctx.base}/${sf.def.key}/`)}">${ctx.b(sf.def.name)} →</a></p>`;
    }
    const at = sf.sections.find((s) => s.def.key === page.data);
    if (!at) return '';
    const key = sf.def.key;
    const part = sf.def.parts[at.part];
    const crumb = `<p class="lt-crumb"><a href="${esc(`${ctx.base}/${key}/`)}">${ctx.b(sf.def.name)}</a>${part ? ` · ${ctx.b(part.name)}` : ''}</p>`;
    const items = at.pieces.filter((p) => p.rows.length).map((p) => {
      // A teacher's count opens his classes on this maamar (its group on the maamar page), not his whole run.
      const sp = speakersOf(p.rows).map(([id, n]) => `<li><a href="${esc(`${pieceHref(ctx, key, at.def, p)}#t${id}`)}">${ctx.speakerHtml(id)} <span class="ms-n">${num(n)}</span></a></li>`).join('');
      return `<li class="lt-mm"><a class="lt-mm-a" href="${esc(pieceHref(ctx, key, at.def, p))}"><span class="lt-t">${pieceName(p)}</span><span class="lt-n">${num(p.rows.length)}</span></a><span class="lt-mm-h"><span class="ui-en">${hrs(secs(p.rows))} h</span><span class="ui-he" lang="he" dir="rtl">${hrs(secs(p.rows))} שעות</span></span><ul class="lt-sp lt-chips">${sp}</ul></li>`;
    }).join('');
    const loose = at.loose.length
      ? `<section id="lt-loose" class="lt-loose-sec"><h2><span class="ui-en">Other classes on the parsha</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים על הפרשה</span> <span class="ms-n">${num(at.loose.length)}</span></h2><div data-ms-queue>${looseHtml(ctx, at.loose)}</div></section>`
      : '';
    const parsha = at.def.parsha ? `<p class="lt-parsha"><a href="${esc(parshaSiteHref(ctx, at.def.parsha))}"><span class="ui-en">This parsha in the weekly parsha site</span><span class="ui-he" lang="he" dir="rtl">הפרשה באתר פרשת השבוע</span> →</a></p>` : '';
    const texts = textsHref(ctx, sf.def.work.slice(5), at.def.sid);
    const follow = texts ? `<p class="lt-parsha"><a href="${esc(texts)}"><span class="ui-en">Follow along in the text</span><span class="ui-he" lang="he" dir="rtl">לעקוב בפנים</span> →</a></p>` : '';
    const note = at.def.uncertain ? `<p class="lt-note"><span class="ui-en">Draft: place in the sefer to be checked.</span><span class="ui-he" lang="he" dir="rtl">טיוטה: מקומו בספר עדיין לבדיקה.</span></p>` : '';
    const live = sf.sections.filter((s) => s.rows.length);
    const i = live.indexOf(at);
    const nav = (j: number) => {
      const s = live[j];
      return s ? { href: sectionHref(ctx, key, s.def), label: secName(s.def) } : null;
    };
    const sub = `${num(at.pieces.filter((p) => p.rows.length).length)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span> · ${ctx.statsHtml(at.rows, true)}`;
    return `${crumb}${pageHead(ctx, secName(at.def), sub)}${note}${follow}${items ? `<ol class="toc lt-section-toc">${items}</ol>` : ''}${loose}${parsha}${prevNext(ctx, nav(i - 1), nav(i + 1))}`;
  },
};
export default section;
