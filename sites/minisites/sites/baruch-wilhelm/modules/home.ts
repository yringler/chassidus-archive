/**
 * baruch-wilhelm's home: a course syllabus. The start-here line (the first class of his first Tanya
 * series), this week's parsha (the Worker's /today → `/parsha/:parsha/`), "continue listening", then the
 * stages, numbered: Tanya (each book with its progress and next part), Chassidus on the parsha, Pirkei
 * Avos, the talks. Every count is the rows of the page it links to.
 */
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { AVOS_WORKS, chapters, nextUpHtml, PARSHA_WORKS, progressHtml, SEP, seriesRows, speakerName, stats, t2, talkRows, tanyaBooks, workName } from './lib';

function path(ctx: SiteCtx, module: string, withVar = false): string {
  const r = ctx.routes.find((x) => x.module === module && x.path.includes(':') === withVar);
  return r ? r.path : '/';
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, _route, ctx) {
    const books = tanyaBooks(ctx);
    const tanyaAll = books.flatMap((b) => b.rows);
    const parsha = seriesRows(ctx, PARSHA_WORKS);
    const avos = seriesRows(ctx, AVOS_WORKS);
    const talks = talkRows(ctx);
    const bookPath = (slug: string) => path(ctx, 'site:tanya', true).replace(':book', slug);
    const out: string[] = [];

    // Start here: the first class of the first book, in the book's order.
    const first = books[0];
    const ch0 = first ? chapters(ctx, first.rows, first.work)[0] : undefined;
    const c0 = ch0?.classes[0];
    const start = first && c0
      ? `<a class="bw-start-a" href="${esc(`${ctx.base}${bookPath(first.slug)}#r${c0.rows[0]?.id}`)}"><span class="bw-start-k">${t2('Start here', 'מתחילים כאן')}</span> ${ctx.b(workName(ctx, first.work))}: <span dir="auto">${esc(c0.title)}</span></a>`
      : '';

    out.push(`<header class="ms-hero bw-hero"><p class="bw-kicker">${t2('A course in Chassidus', 'סדר לימוד בחסידות')}</p><h1>${speakerName(ctx)}</h1>
<p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>
<p class="bw-total">${stats(ctx, ctx.rows)}${SEP}${t2('the classes in Hebrew, from Otzar HaChassidus; short talks, mostly in Yiddish, from chasidut.net and the @chassidus YouTube channel', 'השיעורים בלשון הקודש, מאוצר החסידות; שיחות קצרות, רובן באידיש, מחסידות.נט ומערוץ היוטיוב \u200e@chassidus')}</p>
<p class="bw-start">${start}<a class="ms-btn bw-week" href="${esc(`${ctx.base}/today`)}">${t2('This week’s parsha', 'פרשת השבוע')}</a></p></header>`);

    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    // Stage 1: Tanya, book by book.
    const bookItems = books.map((b) => `<li class="bw-book"><a class="bw-book-t" href="${esc(ctx.base + bookPath(b.slug))}">${ctx.b(workName(ctx, b.work))}</a> <span class="ms-n">${stats(ctx, b.rows)}</span>${progressHtml(ctx, `tanya-${b.slug}`, b.rows)}${nextUpHtml(ctx, `tanya-${b.slug}`, b.rows, bookPath(b.slug))}</li>`).join('');
    const stage = (no: string, title: string, href: string, rows: typeof tanyaAll, sub: string, body = '', small = false) =>
      `<li class="bw-stage${small ? ' bw-stage-s' : ''}"><span class="bw-stage-no" aria-hidden="true">${no}</span><div class="bw-stage-b"><h2><a href="${esc(ctx.base + href)}">${title}</a></h2><p class="bw-stage-n"><a href="${esc(ctx.base + href)}">${stats(ctx, rows)}</a></p><p class="ms-sub">${sub}</p>${body}</div></li>`;

    const syllabus = [
      stage('א', t2('Tanya', 'תניא'), path(ctx, 'site:tanya'), tanyaAll, t2('The five books, chapter by chapter, each class with its source sheet.', 'חמשת החלקים, פרק אחר פרק, כל שיעור עם דף המקורות שלו.'), `<ol class="bw-books">${bookItems}</ol>`),
      stage('ב', t2('Chassidus on the parsha', 'חסידות על הפרשה'), path(ctx, 'site:parsha'), parsha, t2('Maamarim of Torah Or and Likkutei Torah, parsha by parsha.', 'מאמרי תורה אור ולקוטי תורה, פרשה אחר פרשה.'), progressHtml(ctx, 'parsha', parsha)),
      stage('ג', t2('Pirkei Avos', 'פרקי אבות'), path(ctx, 'site:course'), avos, t2('A class on each of the six chapters.', 'שיעורים על ששת הפרקים.'), '', true),
      stage('ד', t2('Talks', 'שיחות'), path(ctx, 'site:talks'), talks, t2('Short talks on emuna, bitachon, simcha and more: a good first listen.', 'שיחות קצרות על אמונה, בטחון, שמחה ועוד: טובות להתחלה.'), '', true),
    ].join('');
    out.push(`<section class="bw-syllabus" aria-labelledby="syl-h"><h2 id="syl-h" class="bw-syl-h">${t2('The course', 'סדר הלימוד')}</h2><ol class="bw-stages-home">${syllabus}</ol></section>`);
    void num;
    return out.join('\n');
  },
};
export default home;
