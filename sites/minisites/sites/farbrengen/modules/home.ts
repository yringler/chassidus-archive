/**
 * farbrengen `site:home` (farbrengen.md, "the home page is three things and no more"):
 *  1. the coming date: the day page of the nearest date with farbrengens, pulled in through the
 *     site's today.json (the same table the Worker's /farbrengen/today uses);
 *  2. "Sit down": one complete farbrengen of an hour or more, ready to play through. Picked at
 *     build time (the framework has no client-side random pick; see the README), with a link to
 *     every farbrengen of an hour or more;
 *  3. the mashpi'im, as places at the table.
 * params:
 *   people?: 12   mashpi'im shown
 */
import { esc, type ModuleDef } from '../../../build/context';
import { numParam, type Params } from '../../../framework/modules/util';
import { durHtml, eventHref, evening, longEvents, pair, partsHtml, rand, whenHtml, whoHtml, yearHtml } from './_lib';
import { mashpiim, personItem } from './who';

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const head = `<header class="fb-top"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p></header>`;

    const days = ctx.href('site:day');
    const coming = `<section class="fb-coming"><h2 class="fb-kicker">${pair('The coming date', 'היום הקרוב')}</h2><div class="ms-today fb-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.t('loadingToday')}</p><p><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${pair('The nearest date with farbrengens', 'התאריך הקרוב שיש בו התוועדויות')}</a>${days ? ` <a href="${esc(days)}">${pair('All dates', 'כל התאריכים')}</a>` : ''}</p></div></section>`;

    const pool = longEvents(ctx);
    const seed = ctx.model.manifest.build;
    const pick = [...pool].sort((a, b) => rand(`${seed}|${a.key}`) - rand(`${seed}|${b.key}`))[0];
    const sitHref = ctx.href('site:sit');
    const sit = pick
      ? `<section class="fb-sit"><h2 class="fb-kicker">${pair('Sit down', 'שבו')}</h2><p class="fb-sit-what"><span class="fb-sit-who">${whoHtml(ctx, pick.speaker)}</span> <span class="fb-sit-when">${pair('for', 'לכבוד')} ${whenHtml(ctx, pick)}</span> ${yearHtml(pick.year)}</p><p class="fb-meta">${partsHtml(pick.rows.length)} · ${durHtml(pick.secs)}${pick.label ? ` · <span dir="auto">${esc(pick.label)}</span>` : ''}</p>
${evening(ctx, pick, true, true)}
<p class="fb-more">${(() => { const h = eventHref(ctx, pick.key); return h ? `<a href="${esc(h)}">${pair('Open this farbrengen', 'לדף ההתוועדות')}</a>` : ''; })()}${sitHref ? ` · <a href="${esc(sitHref)}">${pair('Choose another long farbrengen', 'בחרו התוועדות ארוכה אחרת')} →</a>` : ''}</p></section>`
      : '';

    const n = numParam(p, 'people', 12);
    const all = mashpiim(ctx).filter(([s]) => s !== null);
    const who = ctx.href('site:who');
    const people = `<section class="fb-mashpiim"><h2 class="fb-kicker">${pair("The mashpi'im", 'המשפיעים')}</h2><ul class="fb-people">${all.slice(0, n).map(([s, e]) => personItem(ctx, s, e)).join('')}</ul>${who ? `<p class="fb-more"><a href="${esc(who)}">${pair(`All ${all.length} speakers`, `כל ${all.length} המתוועדים`)} →</a></p>` : ''}</section>`;

    return `${head}${coming}${sit}${people}`;
  },
};
export default home;
