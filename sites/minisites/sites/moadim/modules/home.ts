/**
 * moadim's home (`/`, moadim.md: `today` + `calendar`): the year wheel at the centre, and beside
 * it "Coming next": the next occasion with its date, named days, "Start with one" and the two
 * after it. That box is built for the build's date and, in the browser, replaced through the
 * framework's today shell (`data-ms-today`, today.json from site.json `today`) with the block of
 * the occasion page that is next for the visitor's own date. Then the thirteen months as tiles,
 * and the doors: All occasions (`/months/`), Halachos of the festivals (`/halacha/`) and Pirkei
 * Avos (the first door in summer), beside the months. No occasion index here: the wheel, the month tiles and
 * `/months/` carry the occasions (moadim.md "Replan 2026-12", owner decision 5). The page takes
 * the colour of the visitor's month (site.json `local_date`: `<html data-month>`, read by
 * theme.css), and the month list marks it.
 *
 * params: { avos?: "/pirkei-avos/", months?: "/months/", halacha?: "/halacha/" }
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { MONTH_ORDER, str, type Params } from '../../../framework/modules/util';
import { hdOf, itselfPages, monthLabel, monthStyle, nextFor, nextMap, occasions, t2, todayIso } from './lib';
import { bandOf, heroHtml } from './occasion';
import { monthCount } from './month';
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

    const door = (href: string, title: string, sub: string, n: string) => `<li><a class="ms-door" href="${esc(ctx.base + href)}"><span class="ms-door-t">${title}</span><span class="ms-door-sub">${sub}</span><span class="ms-door-n">${n}</span></a></li>`;
    const occPages = occ.filter((o) => o.page).length + itselfPages(ctx).length;
    const monthsHref = str(p, 'months');
    const allDoor = monthsHref ? door(monthsHref, t2('All occasions', 'כל המועדים'), t2('The year month by month, with every occasion page', 'השנה חודש אחר חודש, עם כל עמודי המועדים'), t2(`${occPages} pages`, `${occPages} עמודים`)) : '';
    const halachaHref = str(p, 'halacha');
    const halachaRows = [...new Map(occ.flatMap((o) => o.rows).filter((r) => bandOf(r) === 'halacha').map((r) => [r.id, r])).values()];
    const halachaDoor = halachaHref && halachaRows.length ? door(halachaHref, t2('Halachos of the festivals', 'הלכות המועדים'), t2('The laws of each yom tov, in the order of the year', 'הלכות כל יום טוב, לפי סדר השנה'), ctx.statsHtml(halachaRows)) : '';
    const avosHref = str(p, 'avos');
    const avosRows = ctx.filter(ctx.rows, { has: ['work', 'work:pirkei_avos'] });
    const avosDoor = avosHref && avosRows.length ? door(avosHref, ctx.subjectHtml('work:pirkei_avos'), t2('For the summer Shabbos afternoons, from Pesach to Rosh Hashana', 'לשבתות הקיץ, מפסח עד ראש השנה'), ctx.statsHtml(avosRows)) : '';
    // Summer (Nisan to Elul, hebcal months 1–6): Pirkei Avos is the first door.
    const summer = hd.getMonth() >= 1 && hd.getMonth() <= 6;
    const doors = `<nav class="ms-doors mo-doors" aria-label="More ways in"><ul>${summer ? avosDoor : ''}${allDoor}${halachaDoor}${summer ? '' : avosDoor}</ul></nav>`;

    return `<div class="mo-home" data-ms-local>${hero}<div class="mo-home-grid">${wheel}${box}</div>${cont}${months}${doors}</div>`;
  },
};
export default home;
