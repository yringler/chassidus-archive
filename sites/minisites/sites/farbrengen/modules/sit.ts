/**
 * farbrengen `site:sit` (farbrengen.md, "Replan 2026-12" §3 and owner decision 4):
 *  - `/sit/` (no var): the "Sit down" button, which picks only evenings that play on the site,
 *    and one door per length band with its count.
 *  - `/sit/<band>/` (`3h`, `2h`, `1h`): every complete farbrengen of the band with a speaker named,
 *    newest first, by decade and year (a year grid and closed decade groups); an evening that does
 *    not play here is marked "on video.chasidut.net".
 * params: none.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byYearDesc, decades, eventList, longEvents, pair, playsHere, rowsOf, sitBox, yearHtml, type Ev } from './_lib';

const BANDS: { key: string; lo: number; hi: number; en: string; he: string }[] = [
  { key: '3h', lo: 3 * 3600, hi: Infinity, en: 'Three hours and more', he: 'שלוש שעות ויותר' },
  { key: '2h', lo: 2 * 3600, hi: 3 * 3600, en: 'Two to three hours', he: 'שעתיים עד שלוש' },
  { key: '1h', lo: 3600, hi: 2 * 3600, en: 'One to two hours', he: 'שעה עד שעתיים' },
];

function bandEvents(ctx: SiteCtx, key: string): Ev[] {
  const b = BANDS.find((x) => x.key === key);
  if (!b) return [];
  return longEvents(ctx).filter((e) => e.secs >= b.lo && e.secs < b.hi).sort((a, c) => (c.year ?? 0) - (a.year ?? 0) || c.secs - a.secs);
}

function bandHref(ctx: SiteCtx, key: string): string | null {
  return ctx.href('site:sit', () => true, { band: key });
}

const sit: ModuleDef = {
  name: 'site:sit',
  pages(route, ctx) {
    if (!route.path.includes(':band')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Sit down', he: 'שבו' } }];
    return BANDS.filter((b) => bandEvents(ctx, b.key).length).map((b) => ({ path: route.path.replace(':band', b.key), vars: { band: b.key }, title: { en: b.en, he: b.he } satisfies Bilingual, data: b.key }));
  },
  render(page, route, ctx) {
    if (page.data === undefined) {
      const all = longEvents(ctx);
      const doors = BANDS.map((b) => {
        const evs = bandEvents(ctx, b.key);
        const h = bandHref(ctx, b.key);
        if (!evs.length || !h) return '';
        const here = evs.filter(playsHere).length;
        return `<li><a href="${esc(h)}"><span class="fb-d-t">${pair(b.en, b.he)}</span><span class="fb-d-n">${num(evs.length)} ${pair('farbr.', 'התווע׳')} <span class="fb-d-r">· ${num(here)} ${pair('play here', 'מתנגנות כאן')}</span></span></a></li>`;
      }).join('');
      const sub = pair(`${num(all.length)} complete farbrengens of an hour or more, by length.`, `${num(all.length)} התוועדויות שלמות של שעה ויותר, לפי אורך.`);
      const self = ctx.href('site:sit') ?? `${ctx.base}/sit/`;
      return `${pageHead(ctx, ctx.b(route.title ?? page.title), sub)}${sitBox(ctx, self, '')}<section class="fb-bands"><h2>${pair('By length', 'לפי אורך')}</h2><ul class="fb-days fb-band-doors">${doors}</ul></section>`;
    }
    const key = page.data as string;
    const evs = bandEvents(ctx, key);
    const here = evs.filter(playsHere).length;
    const sub = `${num(evs.length)} ${pair('farbrengens', 'התוועדויות')} · ${num(rowsOf(evs).length)} ${pair('recordings', 'הקלטות')} · ${num(here)} ${pair('play here', 'מתנגנות כאן')}`;
    const ys = byYearDesc(evs);
    const body = evs.length > 12
      ? decades(ctx, ys, (yrs, lv) => yrs.map(([y, l]) => `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)}</h${lv}>${eventList(ctx, l, { who: true, when: true })}</section>`).join(''))
      : eventList(ctx, evs, { who: true, when: true, year: true });
    const i = BANDS.findIndex((b) => b.key === key);
    const nb = (j: number) => {
      const b = BANDS[j];
      const h = b ? bandHref(ctx, b.key) : null;
      return b && h ? { href: h, label: pair(b.en, b.he) } : null;
    };
    return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="fb-note">${pair('Open one and press “Play the whole evening”. Evenings marked “on video.chasidut.net” do not play here yet.', 'פתחו אחת ולחצו „נגן את כל ההתוועדות”. התוועדויות המסומנות „ב-video.chasidut.net” עדיין אינן מתנגנות כאן.')}</p>${body}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
  },
};
export default sit;
