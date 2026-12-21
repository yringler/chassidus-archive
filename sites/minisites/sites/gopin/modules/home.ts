/**
 * gopin's home: the hero and "continue listening" (framework `home`), then
 *   - two doors, one per track (Yiddish, Hebrew), with recordings, hours and courses;
 *   - "start here": a short hand-made list (params `start`, draft for owner review);
 *   - "this season": the days of the visitor's month that he has classes for (from `days()`; the
 *     framework's `local_date` sets `html[data-month]` before first paint, theme.css shows that
 *     month's card); a month with none shows the next month that has some;
 *   - the doors into the sefarim and the year (framework door markup, counts from `where`).
 * params: doors (as `home`), start: [{label, sub?, href, l?}]
 */
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { MONTH_ORDER, monthHtml } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courses, hoursOf, isFarbrengen, LANGS, langChip, langOf, noLangChip, params, SEP, type Lang } from './lib';
import { dayHref, dayLabel, days } from './moadim';

interface Start { label: Bilingual; sub?: Bilingual; href: string; l?: Lang }

const TRACK: Record<Lang, { t: Bilingual; sub: Bilingual }> = {
  yi: { t: { en: 'Yiddish', he: 'אידיש' }, sub: { en: 'Tanya from chapter 18, Hemshech Samach-Vav, Torah Or', he: 'תניא מפרק י"ח, המשך תרס"ו, תורה אור' } },
  he: { t: { en: 'Hebrew', he: 'לשון הקודש' }, sub: { en: 'Tanya from chapter 1, Shaar HaYichud, Sefer HaMaamarim, Kuntres HaAvoda', he: 'תניא מפרק א, שער היחוד, ספר המאמרים, קונטרס העבודה' } },
};

const mod: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const p = params(route);
    // Framework hero + continue + sefarim doors; the stats line without "· 1 teachers".
    const base = home.render(page, { ...route, params: { doors: p['doors'] ?? [] } }, ctx).replace(`<p>${ctx.statsHtml(ctx.rows, true)}</p>`, `<p>${ctx.statsHtml(ctx.rows)}</p>`);
    const all = courses(ctx);
    const tracks = LANGS.map((l) => {
      const rows = ctx.rows.filter((r) => r.l === l);
      const n = all.filter((c) => c.lang === l).length;
      return `<li><a class="gp-track-door" data-l="${l}" href="${esc(`${ctx.base}/${l}/`)}"><span class="gp-td-t">${ctx.b(TRACK[l].t)}</span><span class="gp-td-n"><span class="gp-td-big">${num(Math.round(hoursOf(rows)))}</span> ${ctx.t('hours')}</span><span class="gp-td-m">${num(rows.length)} ${ctx.t('recordings')}${SEP}${num(n)} ${bi('courses', 'קורסים')}</span><span class="gp-td-sub">${ctx.b(TRACK[l].sub)}</span></a></li>`;
    }).join('');
    // Rows whose language the data does not give yet (chasidut.net, left for review by the audio check):
    // on neither track; said here, so the doors and the total visibly add up.
    const none = ctx.rows.filter((r) => langOf(r) === null);
    const farb = none.filter(isFarbrengen).length;
    const noneLine = none.length
      ? `<p class="gp-note gp-nolang">${noLangChip()} ${bi(
        `${num(none.length)} more recordings (${num(hoursOf(none))} h) are on neither track: chasidut.net does not state their language, and the audio check left them for review.${farb === none.length ? ' All are farbrengens, on the ' : ' They are on the pages of their sefer or day; the farbrengens on the '}`,
        `עוד ${num(none.length)} הקלטות (${num(hoursOf(none))} ש׳) אינן באף מסלול: chasidut.net לא ציין את שפתן, ובדיקת השמע השאירה אותן לבדיקה.${farb === none.length ? ' כולן התוועדויות, ב' : ' הן בעמודי הספר או היום שלהן; ההתוועדויות ב'}`,
      )}<a href="${esc(`${ctx.base}/farbrengens/`)}">${bi('Farbrengens page', 'עמוד ההתוועדויות')}</a>.</p>`
      : '';
    const trackBlock = `<nav class="gp-tracks-doors" aria-label="${esc('Tracks')}"><ul>${tracks}</ul></nav>${noneLine}`;
    const start = (Array.isArray(p['start']) ? p['start'] : []) as Start[];
    const startBlock = start.length
      ? `<section class="gp-start"><h2>${bi('Start here', 'להתחיל כאן')}</h2><ol>${start.map((s) => `<li><a href="${esc(ctx.base + s.href)}"><span class="gp-start-t">${ctx.b(s.label)}</span>${s.l ? ` ${langChip(ctx, s.l)}` : ''}${s.sub ? `<span class="gp-start-s">${ctx.b(s.sub)}</span>` : ''}</a></li>`).join('')}</ol></section>`
      : '';
    // This season: one card per month, the visitor's shown by theme.css.
    const ds = days(ctx).filter((d) => d.month !== null);
    const cards = MONTH_ORDER.map((mm, i) => {
      // This month (if he has classes for it) and the next month that has some.
      const shown: string[] = [];
      for (let k = 0; k < MONTH_ORDER.length && shown.length < 2; k++) {
        const m2 = MONTH_ORDER[(i + k) % MONTH_ORDER.length] as string;
        if (ds.some((d) => d.month === m2)) shown.push(m2);
      }
      const parts = shown.map((m2) => {
        const items = ds.filter((d) => d.month === m2).map((d) => `<li><a href="${esc(dayHref(ctx, d))}">${dayLabel(ctx, d)}</a> <span class="ms-n">${num(d.rows.length)}</span></li>`).join('');
        const head = m2 === mm ? bi('This month', 'החודש') : bi('Coming up', 'בקרוב');
        return `<p class="gp-season-h">${head}: ${monthHtml(ctx, m2)}</p><ul>${items}</ul>`;
      }).join('');
      return parts ? `<div class="gp-season" data-m="${mm}" hidden>${parts}</div>` : '';
    }).join('');
    const season = ds.length ? `<section class="gp-seasons"><h2>${bi('This season', 'לפי הזמן')} <a class="ms-more" href="${esc(`${ctx.base}/moadim/`)}">${bi('The whole year', 'כל השנה')} →</a></h2>${cards}<p class="gp-season-none">${bi('Classes for the holidays and special days, month by month.', 'שיעורים למועדים ולימים מיוחדים, חודש אחר חודש.')}</p></section>` : '';
    // Order: hero, continue, tracks, start, season, sefarim doors.
    const doorsAt = base.indexOf('<nav class="ms-doors">');
    const head = doorsAt >= 0 ? base.slice(0, doorsAt) : base;
    const doors = doorsAt >= 0 ? `<h2 class="gp-doors-h">${bi('By sefer and by subject', 'לפי ספר ולפי עניין')}</h2>${base.slice(doorsAt)}` : '';
    return `${head}${trackBlock}<div class="gp-home-pair">${startBlock}${season}</div>${doors}`;
  },
};
export default mod;
