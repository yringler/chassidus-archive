/**
 * moadim's home (`/`, moadim.md: `today` + `calendar`): the year wheel at the centre, and beside
 * it "Coming next": the next occasion with its date, named days, "Start with one" and the two
 * after it. That box is built for the build's date and, in the browser, replaced through the
 * framework's today shell (`data-ms-today`, today.json from site.json `today`) with the block of
 * the occasion page that is next for the visitor's own date. Then the months, Pirkei Avos and
 * every occasion page by month. The page takes the colour of the visitor's month (site.json
 * `local_date`: `<html data-month>`, read by theme.css), and the month list marks it.
 *
 * params: { avos?: "/pirkei-avos/" }
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { MONTH_ORDER, str, type Params } from '../../../framework/modules/util';
import { hdOf, monthLabel, monthStyle, nextFor, nextMap, occasions, t2, todayIso } from './lib';
import { heroHtml } from './occasion';
import { monthCount, smallCount } from './month';
import { wheelSvg } from './wheel';
import { scopeHtml } from '../../_lib/headline';

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const iso = todayIso(ctx);
    const hd = hdOf(iso);
    const next = nextFor(ctx, iso);
    const hero = `<header class="mo-home-hero ms-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${scopeHtml(ctx, ctx.rows)}</p></header>`;
    const box = next
      ? `<section class="mo-next" aria-labelledby="mo-next-h"><h2 id="mo-next-h">${t2('Coming next', 'המועד הבא')}</h2><div class="ms-today" data-ms-today="${esc(ctx.shard('next', nextMap(ctx)))}">${heroHtml(ctx, next, iso)}</div></section>`
      : '';
    const wheel = `<figure class="mo-wheel">${wheelSvg(ctx)}<figcaption>${t2('Each dot is an occasion with its own page, sized by its hours; arcs are seasons; the hand is today. Tap a month to open it.', 'כל נקודה היא מועד עם עמוד משלו, לפי שעות ההקלטה; הקשתות הן תקופות; המחוג הוא היום. הקישו על חודש כדי לפתוח אותו.')}</figcaption></figure>`;
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;

    const occ = occasions(ctx);
    const months = `<ul class="mo-months">${MONTH_ORDER.map((m) => {
      const n = monthCount(ctx, m);
      return `<li><a href="${esc(`${ctx.base}/month/${m}/`)}"${monthStyle(m)} data-m="${m}">${ctx.b(monthLabel(ctx, m))}<span class="ms-n">${num(n)}</span></a></li>`;
    }).join('')}</ul>`;

    const avosHref = str(p, 'avos');
    const avosRows = ctx.filter(ctx.rows, { has: ['work', 'work:pirkei_avos'] });
    const avos = avosHref && avosRows.length
      ? `<nav class="ms-doors mo-avos-door"><ul><li><a class="ms-door" href="${esc(ctx.base + avosHref)}"><span class="ms-door-t">${ctx.subjectHtml('work:pirkei_avos')}</span><span class="ms-door-sub">${t2('For the summer Shabbos afternoons, from Pesach to Rosh Hashana', 'לשבתות הקיץ, מפסח עד ראש השנה')}</span><span class="ms-door-n">${ctx.statsHtml(avosRows)}</span></a></li></ul></nav>`
      : '';
    // Summer (Nisan to Elul, hebcal months 1–6): Pirkei Avos comes before the index.
    const summer = hd.getMonth() >= 1 && hd.getMonth() <= 6;

    const index = `<section><h2>${t2('Every occasion, by month', 'כל המועדים, לפי חודש')}</h2><div class="mo-index">${MONTH_ORDER.map((m) => {
      const ps = occ.filter((o) => o.page && o.month === m);
      const rest = smallCount(ctx, m);
      if (!ps.length && !rest) return '';
      const more = rest ? `<li><a href="${esc(`${ctx.base}/month/${m}/`)}">${t2(`${rest} more dates`, `עוד ${rest} ימים`)} →</a></li>` : '';
      return `<section${monthStyle(m)}><h3><a href="${esc(`${ctx.base}/month/${m}/`)}">${ctx.b(monthLabel(ctx, m))}</a></h3><ul>${ps.map((o) => `<li><a href="${esc(`${ctx.base}/${o.key}/`)}">${ctx.b(o.label)}</a><span class="ms-n">${num(o.rows.length)}</span></li>`).join('')}${more}</ul></section>`;
    }).join('')}</div></section>`;

    return `<div class="mo-home" data-ms-local>${hero}<div class="mo-home-grid">${wheel}${box}</div>${cont}${months}${summer ? avos : ''}${index}${summer ? '' : avos}</div>`;
  },
};
export default home;
