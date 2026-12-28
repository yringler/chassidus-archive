/**
 * seligson's home (docs/minisites/seligson.md "Pages"): who tells the stories and where they come
 * from; today's stories (the today box, filled from the day page `/today` leads to); the year as
 * thirteen month tiles with their counts; Rabbi Seligson's index by kind; the three shelves (full,
 * short, Hebrew). Every count is what the page it links to lists.
 */
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { speakerSitesHtml } from '../../../build/layout';
import { monthName, todayBoxHtml } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classGroups, pool, PART_T, IKINDS, IKIND_SLUG, IKIND_SUB, IKIND_T, KINDS, KIND_SUB, KIND_T, SEP, counted, kindOf, kindSubjects, monthPath, monthRows, monthsWithRows, stats, t2 } from './lib';

/** An open book with a ribbon: the hero's mark (strokes and fills from the theme's tokens). */
const MARK = `<svg class="zk-mark" viewBox="0 0 120 90" aria-hidden="true" focusable="false">
<path class="zk-page" d="M60 18C46 8 26 6 8 10v66c18-4 38-2 52 8z"/><path class="zk-page" d="M60 18c14-10 34-12 52-8v66c-18-4-38-2-52 8z"/>
<path class="zk-lines" d="M18 26c12-2 24-1 34 4M18 36c12-2 24-1 34 4M18 46c12-2 24-1 34 4M18 56c12-2 24-1 34 4M68 30c10-5 22-6 34-4M68 40c10-5 22-6 34-4M68 50c10-5 22-6 34-4"/>
<path class="zk-ribbon" d="M88 6v34l-6-6-6 6V8z"/></svg>`;

function monthTiles(ctx: SiteCtx): string {
  const tiles = monthsWithRows(ctx).map((mm) => {
    const n = monthRows(ctx, mm).length;
    return `<li><a class="zk-month" href="${esc(`${monthPath(ctx, mm)}#stories`)}" data-mm="${mm}"><span class="zk-month-t">${ctx.b(monthName(ctx, mm))}</span><span class="zk-month-n">${num(n)} ${n === 1 ? ctx.t('recording') : ctx.t('recordings')}</span></a></li>`;
  });
  return `<ol class="zk-months">${tiles.join('')}</ol>`;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, _route, ctx) {
    const rows = counted(ctx);
    const out: string[] = [];
    out.push(`<header class="ms-hero zk-hero">${MARK}<div class="zk-hero-t"><h1>${ctx.b(ctx.site.name)}</h1>
<p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>
<p class="zk-credit">${t2('The stories are from', 'הסיפורים מתוך')} <cite>Zichronos of the Rebbe</cite>, ${t2('where he posts them', 'שם הוא מפרסם אותם')}</p>
${speakerSitesHtml(ctx.site)}
<p class="zk-total"><a href="#stories">${t2('Stories', 'סיפורים')}</a>: ${stats(ctx, rows)}${SEP}<a href="#classes">${t2('Classes', 'שיעורים')}</a>: ${stats(ctx, pool(ctx, 'c'))}</p></div></header>`);

    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    // Today beside the year's month tiles (two columns on desktop), so the home fits two screens.
    const yearHref = `${ctx.base}/year/`;
    out.push(`<div class="zk-top">${todayBoxHtml(ctx, { title: t2('Today', 'היום'), fallback: t2('Open today’s stories', 'לסיפורי היום') })}<div><h2 class="zk-part zk-part-z" id="stories">${ctx.b(PART_T.z)}</h2>`);
    out.push(`<section class="zk-year"><h2><a href="${esc(yearHref)}">${t2('Through the year', 'במשך השנה')}</a></h2><p class="ms-sub">${t2('Stories filed under a day or a month of the Hebrew year, Tishrei to Elul.', 'סיפורים לפי יום או חודש בשנה העברית, מתשרי עד אלול.')}</p>${monthTiles(ctx)}</section></div></div>`);

    const kinds = IKINDS.map((k) => {
      const n = kindSubjects(ctx, k).length;
      if (!n) return '';
      return `<li><a class="ms-door" href="${esc(`${ctx.base}/index/${IKIND_SLUG[k]}/`)}"><span class="ms-door-t">${ctx.b(IKIND_T[k])}</span><span class="ms-door-sub">${ctx.b(IKIND_SUB[k])}</span><span class="ms-door-n">${num(n)} ${t2(n === 1 ? 'subject' : 'subjects', n === 1 ? 'נושא' : 'נושאים')}</span></a></li>`;
    }).join('');
    if (kinds) out.push(`<section class="zk-index"><h2><a href="${esc(`${ctx.base}/index/`)}">${t2('Rabbi Seligson’s index', 'המפתח של הרב זליגסון')}</a></h2><p class="ms-sub">${t2('His own index of the recordings, by subject.', 'המפתח שלו להקלטות, לפי נושא.')}</p><nav class="ms-doors"><ul>${kinds}</ul></nav></section>`);

    const shelves = KINDS.map((k) => {
      const rs = rows.filter((r) => kindOf(r) === k);
      if (!rs.length) return '';
      return `<li><a class="ms-door" href="${esc(`${ctx.base}/${k}/`)}"><span class="ms-door-t">${ctx.b(KIND_T[k])}</span><span class="ms-door-sub">${ctx.b(KIND_SUB[k])}</span><span class="ms-door-n">${stats(ctx, rs)}</span></a></li>`;
    }).join('');
    out.push(`<div class="zk-pair"><section class="zk-shelves"><h2>${t2('By length and language', 'לפי אורך ושפה')}</h2><nav class="ms-doors"><ul>${shelves}</ul></nav></section>`);

    // His classes in the archive, by their work or genre (each a door to its page under /classes/).
    const cls = pool(ctx, 'c');
    if (cls.length) {
      const doors = classGroups(ctx, cls).map((g) => `<li><a class="ms-door" href="${esc(`${ctx.base}/classes/#c-${g.key}`)}"><span class="ms-door-t">${g.label}</span><span class="ms-door-n">${stats(ctx, g.rows)}</span></a></li>`).join('');
      out.push(`<section class="zk-classes"><h2 class="zk-part zk-part-c" id="classes"><a href="${esc(`${ctx.base}/classes/`)}">${ctx.b(PART_T.c)}</a></h2><p class="ms-sub">${t2('His recorded classes in the archive, by the sefer or kind of class.', 'שיעוריו המוקלטים בארכיון, לפי ספר או סוג שיעור.')}</p><nav class="ms-doors"><ul>${doors}</ul></nav></section>`);
    }
    out.push('</div>');
    return out.join('\n');
  },
};
export default home;
