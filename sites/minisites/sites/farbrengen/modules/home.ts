/**
 * farbrengen `site:home` (farbrengen.md, "the home page is three things and no more"):
 *  1. the coming date: the day page of the nearest date with farbrengens, pulled in through the
 *     site's today.json (the same table the Worker's /farbrengen/today uses);
 *  2. "Sit down": one tap opens a complete farbrengen of an hour or more, picked at random in the
 *     browser (`data-ms-random`), with a link to every farbrengen of an hour or more;
 *  3. the mashpi'im, as places at the table.
 * params:
 *   people?: 12   mashpi'im shown
 */
import { esc, type ModuleDef } from '../../../build/context';
import { numParam, type Params } from '../../../framework/modules/util';
import { eventHref, longEvents, pair, whoHtml } from './_lib';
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

    // "Sit down": one tap picks a random complete farbrengen of an hour or more (client hook
    // data-ms-random) and opens it; without script the link goes to the list at /sit/.
    const pool = longEvents(ctx);
    const sitHref = ctx.href('site:sit');
    // The pool by speaker: each event a small link (Hebrew date and year), the random items.
    const bySp = new Map<number | null, typeof pool>();
    for (const e of pool) bySp.set(e.speaker, [...(bySp.get(e.speaker) ?? []), e]);
    const items = [...bySp.entries()].sort((a, b) => b[1].length - a[1].length).map(([sp, evs]) => {
      const links = evs.map((e) => {
        const h = eventHref(ctx, e.key);
        const d = e.cal[0] ? (ctx.subject(e.cal[0])?.label_he ?? '') : '';
        return h ? `<span data-ms-random-item><a href="${esc(h)}" dir="auto">${esc(`${d} ${e.year ?? ''}`.trim())}</a></span>` : '';
      }).join(' · ');
      return `<li><span class="fb-sit-who">${whoHtml(ctx, sp)}</span> ${links}</li>`;
    }).join('');
    const sit = pool.length && sitHref
      ? `<section class="fb-sit" data-ms-random><h2 class="fb-kicker">${pair('Sit down', 'שבו')}</h2><p class="fb-sit-what">${pair(`One of ${pool.length} complete farbrengens of an hour or more, picked at random. Open it and press “Play the whole evening”.`, `אחת מ-${pool.length} התוועדויות שלמות של שעה ויותר, באקראי. פתחו אותה ולחצו „נגן את כל ההתוועדות”.`)}</p>
<p><a class="ms-btn ms-btn-big fb-sit-go" href="${esc(sitHref)}" data-ms-random-go>${pair('Sit down at a farbrengen', 'שבו להתוועדות')}</a></p>
<details class="fb-sit-pool"><summary>${pair('Or choose one', 'או בחרו אחת')} <span class="ms-n">${pool.length}</span></summary><ul>${items}</ul></details>
<p class="fb-more"><a href="${esc(sitHref)}">${pair('All long farbrengens, by length', 'כל ההתוועדויות הארוכות, לפי אורך')} →</a></p></section>`
      : '';

    const n = numParam(p, 'people', 12);
    const all = mashpiim(ctx).filter(([s]) => s !== null);
    const who = ctx.href('site:who');
    const people = `<section class="fb-mashpiim"><h2 class="fb-kicker">${pair("The mashpi'im", 'המשפיעים')}</h2><ul class="fb-people">${all.slice(0, n).map(([s, e]) => personItem(ctx, s, e)).join('')}</ul>${who ? `<p class="fb-more"><a href="${esc(who)}">${pair(`All ${all.length} speakers`, `כל ${all.length} המתוועדים`)} →</a></p>` : ''}</section>`;

    // The coming date beside "Sit down" on a wide screen, so the home fits two screens.
    return `${head}<div class="fb-home-top">${coming}${sit}</div>${people}`;
  },
};
export default home;
