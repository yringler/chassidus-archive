/**
 * kol-rabbeinu `site:home` (kol-rabbeinu.md): no hero. A one-line title, then "On this day"
 * (filled in the browser from the site's today.json: the day page's list of every year's
 * farbrengen for today's date), "continue listening", the year ribbon, the month strip, the
 * years × months grid, and the shelves.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { heatmap, monthStrip, pair, ribbon } from './_lib';
import { archiveHtml, heroLines, speakerTotal } from '../../_lib/headline';

const SHELVES: [string, string, string, string][] = [
  ['/sichos/', 'Sichos', 'לקט שיחות', 'genre:sicha'],
  ['/maamarim/', 'Maamarim', 'מאמרים', 'genre:maamar'],
  ['/yechidus/', 'Yechidus', 'יחידות', 'genre:yechidus'],
  ['/stories/', 'Stories told by the Rebbe', 'סיפורים מפי הרבי', 'genre:story'],
];

/** Why this collection is larger than the Rebbe's total: stories in his voice that the data gives no speaker. */
function voiceOnly(ctx: SiteCtx): Bilingual | undefined {
  const n = ctx.rows.filter((r) => r.speaker_id === null).length;
  return n ? { en: `(with ${num(n)} stories in his voice that the data lists without a speaker)`, he: `(כולל ${num(n)} סיפורים בקולו שבנתונים אין להם דובר)` } : undefined;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, _route, ctx) {
    const head = `<header class="kr-top"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${heroLines(ctx, archiveHtml(ctx, ctx.speakerHtml(87), speakerTotal(ctx, 87), false), ctx.rows, false, voiceOnly(ctx))}</header>`;
    const today = `<section class="kr-today"><h2>${pair('On this day', 'ביום הזה')}</h2><div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.t('loadingToday')}</p><p><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${ctx.t('openToday')}</a></p></div></section>`;
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    const shelves = SHELVES.map(([href, en, he, g]) => {
      const rows = ctx.rows.filter((r) => r.genre.includes(g));
      return rows.length ? `<li><a class="ms-door" href="${esc(ctx.base + href)}"><span class="ms-door-t">${pair(en, he)}</span><span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>` : '';
    }).join('');
    const years = ctx.href('site:year');
    return `${head}${today}${cont}<section class="kr-axes"><h2>${pair('Years', 'שנים')}${years ? ` <a class="ms-more" href="${esc(years)}">${pair('All', 'הכל')} →</a>` : ''}</h2>${ribbon(ctx)}<h2>${pair('Months', 'חודשים')}</h2>${monthStrip(ctx)}</section><section class="kr-grid"><h2>${pair('The archive at a glance', 'הארכיון במבט אחד')}</h2>${heatmap(ctx)}</section><nav class="ms-doors kr-doors"><ul>${shelves}</ul></nav>`;
  },
};
export default home;
