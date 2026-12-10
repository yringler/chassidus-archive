/**
 * kol-rabbeinu `site:home` (kol-rabbeinu.md): no hero. A one-line title, then "On this day"
 * (filled in the browser from the site's today.json: the day page's list of every year's
 * farbrengen for today's date), "continue listening", the year ribbon, the month strip, the
 * years × months grid, and the shelves.
 * No params.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { heatmap, monthStrip, pair, ribbon } from './_lib';

const SHELVES: [string, string, string, string][] = [
  ['/sichos/', 'Sichos', 'לקט שיחות', 'genre:sicha'],
  ['/maamarim/', 'Maamarim', 'מאמרים', 'genre:maamar'],
  ['/yechidus/', 'Yechidus', 'יחידות', 'genre:yechidus'],
  ['/stories/', 'Stories told by the Rebbe', 'סיפורים מפי הרבי', 'genre:story'],
];

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, _route, ctx) {
    const head = `<header class="kr-top"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${ctx.statsHtml(ctx.rows)}</p></header>`;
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
