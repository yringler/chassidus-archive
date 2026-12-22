/**
 * farbrengen `site:home` (farbrengen.md, "the home page is three things and no more"):
 *  1. the coming date: the day page of the nearest date with farbrengens, pulled in through the
 *     site's today.json (the same table the Worker's /farbrengen/today uses);
 *  2. "Sit down": one tap opens and starts a complete farbrengen of an hour or more that plays on the
 *     site, picked at random in the browser (`data-ms-random`), with links to `/sit/` (every one, by length);
 *  3. the mashpi'im, as places at the table.
 * Under the tagline, one line of the large dates (the 8 with the most recordings), in month order.
 * params:
 *   people?: 12   mashpi'im shown
 *   dates?: 8     large dates in the strip
 */
import { esc, type ModuleDef } from '../../../build/context';
import { numParam, type Params } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { calHtml, calOrder, dayHref, eventsByDay, pair, rowsOf, sitBox } from './_lib';
import { sitLink } from './sit';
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

    // "Sit down": one tap picks a random complete farbrengen of an hour or more that plays on the
    // site (owner decision 4); without script the button goes to /sit/.
    const sitHref = ctx.href('site:sit');
    const sit = sitHref ? sitBox(ctx, (e) => sitLink(ctx, e), sitHref, { more: `<p class="fb-more"><a href="${esc(sitHref)}">${pair('Or choose one, by length or speaker', 'או בחרו אחת, לפי אורך או מתוועד')} →</a></p>` }) : '';

    // The large dates as one line of chips (farbrengen.md "Replan 2026-12", home doors).
    const big = [...eventsByDay(ctx).entries()].map(([sid, evs]) => [sid, rowsOf(evs).length] as const).sort((a, b) => b[1] - a[1]).slice(0, numParam(p, 'dates', 8)).sort((a, b) => calOrder(a[0]) - calOrder(b[0]));
    const strip = big.length ? `<nav class="fb-bigdates" aria-label="Large dates" data-he-label="תאריכים גדולים"><ul class="fb-chips">${big.map(([sid, n]) => { const h = dayHref(ctx, sid); return h ? `<li><a href="${esc(h)}">${calHtml(ctx, sid)} <span class="ms-n">${num(n)}</span></a></li>` : ''; }).join('')}</ul></nav>` : '';

    const n = numParam(p, 'people', 12);
    const all = mashpiim(ctx).filter(([s]) => s !== null);
    const who = ctx.href('site:who');
    const people = `<section class="fb-mashpiim"><h2 class="fb-kicker">${pair("The mashpi'im", 'המשפיעים')}</h2><ul class="fb-people">${all.slice(0, n).map(([s, e]) => personItem(ctx, s, e)).join('')}</ul>${who ? `<p class="fb-more"><a href="${esc(who)}">${pair(`All ${all.length} speakers`, `כל ${all.length} המתוועדים`)} →</a></p>` : ''}</section>`;

    // The coming date beside "Sit down" on a wide screen, so the home fits two screens.
    return `${head}${strip}<div class="fb-home-top">${coming}${sit}</div>${people}`;
  },
};
export default home;
