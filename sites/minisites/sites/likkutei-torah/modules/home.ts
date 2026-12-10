/**
 * likkutei-torah's home: the two sefarim side by side as two printed title pages (name,
 * author, the parts with their counts, each count opening that part in the table of contents), a "this week in the sefer" link through the Worker's
 * /likkutei-torah/today, "continue listening", and the teachers.
 * params: { people?: 12 }
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { numParam } from '../../../framework/modules/util';
import { allSefarim, hrs, partId, secs, speakersOf, teacherHref } from './sefer';
import { archiveHtml, scopeHtml, subjectTotal } from '../../_lib/headline';

const AUTHOR = { he: 'מאת רבינו הזקן', en: 'by the Alter Rebbe' };

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const n = numParam(route.params ?? {}, 'people', 12);
    const sfs = allSefarim(ctx);
    const pages = sfs.map((sf) => {
      const toc = `${ctx.base}/${sf.def.key}/`;
      // Each part's count is the recordings its table-of-contents block lists (the same unique
      // count as the part heading there) and links to that block, not to the whole contents.
      const parts = sf.def.parts.map((part, pi) => {
        const inPart = new Set(sf.sections.filter((s) => s.part === pi).flatMap((s) => s.rows));
        const rows = sf.rows.filter((r) => inPart.has(r)).length;
        const body = `<span class="lt-t">${ctx.b(part.name)}</span><span class="lt-n">${num(rows)}</span>`;
        return rows ? `<li><a href="${esc(`${toc}#${partId(pi)}`)}">${body}</a></li>` : `<li><span class="lt-tp-part">${body}</span></li>`;
      }).join('');
      const maamarim = sf.sections.reduce((k, s) => k + s.pieces.filter((p) => p.rows.length).length, 0);
      return `<li><div class="lt-title-page">`
        + `<a class="lt-tp-name" href="${esc(toc)}">${ctx.b(sf.def.name)}</a><span class="lt-tp-by">${ctx.b(AUTHOR)}</span><hr class="lt-rule">`
        + `<ul class="toc lt-tp-parts">${parts}</ul>`
        + `<span class="lt-tp-stats">${num(maamarim)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span> · ${num(sf.rows.length)} <span class="ui-en">recordings</span><span class="ui-he" lang="he" dir="rtl">שיעורים</span> · ${hrs(secs(sf.rows))} <span class="ui-en">hours</span><span class="ui-he" lang="he" dir="rtl">שעות</span></span>`
        + `<a class="lt-tp-open" href="${esc(toc)}"><span class="ui-en">Table of contents</span><span class="ui-he" lang="he" dir="rtl">תוכן העניינים</span> →</a></div></li>`;
    }).join('');
    const week = `<p class="lt-week-link"><a class="ms-btn" href="${esc(`${ctx.base}/today`)}"><span class="ui-en">This week's maamarim</span><span class="ui-he" lang="he" dir="rtl">המאמרים של השבוע</span> →</a></p>`;
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    const top = speakersOf(ctx.rows).slice(0, n).map(([id, k]) => `<li><a href="${esc(teacherHref(ctx, id))}"><span class="lt-t">${ctx.speakerHtml(id)}</span><span class="lt-n">${num(k)}</span></a></li>`).join('');
    const teachers = top ? `<section class="lt-home-teachers"><h2>${ctx.t('teachers')} <a class="ms-more" href="${esc(`${ctx.base}/teachers/`)}">${ctx.t('all')} →</a></h2><ul class="toc lt-teacher-list">${top}</ul></section>` : '';
    const hero = `<header class="ms-hero lt-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${['work:torah_or', 'work:likkutei_torah'].map((w) => `<p class="ms-headline">${archiveHtml(ctx, ctx.subjectHtml(w), subjectTotal(ctx, w))}</p>`).join('')}<p class="ms-headline-scope">${scopeHtml(ctx, ctx.rows)}</p></header>`;
    return `${hero}${week}${cont}<ul class="lt-book">${pages}</ul>${teachers}`;
  },
};
export default home;
