/**
 * farbrengen `site:sit` (farbrengen.md, "Replan 2026-12" §3 and owner decision 4):
 *  - `/sit/` (no var): the "Sit down" button, which picks only evenings that play on the site, the whole
 *    list by speaker in a closed "Or choose one", and one door per length band with its count.
 *  - `/sit/<band>/` (`1h`, `1h30`, `2h`, `2h30`, `2h45`, `3h`, `3h30`, `4h`, `5h`): every complete farbrengen of the band with a
 *    speaker named, newest first, by decade and year (a year grid and closed decade groups). A farbrengen of
 *    one recording is a row that plays in place (`#r<id>`, where "Sit down" lands); an evening that does not
 *    play here is marked "at the source".
 * params: none.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byYearDesc, decades, eventHref, eventList, longEvents, pair, playsHere, rowsOf, sitBox, yearHtml, type Ev } from './_lib';

/** Length bands, longest first. A playing row is about 1.4 KB, so a band is kept well under 400 evenings (450 KB a page). */
const BANDS: { key: string; lo: number; hi: number; en: string; he: string }[] = [
  { key: '5h', lo: 5 * 3600, hi: Infinity, en: 'Five hours and more', he: 'חמש שעות ויותר' },
  { key: '4h', lo: 4 * 3600, hi: 5 * 3600, en: 'Four to five hours', he: 'ארבע עד חמש שעות' },
  { key: '3h30', lo: 3.5 * 3600, hi: 4 * 3600, en: 'Three and a half to four hours', he: 'שלוש וחצי עד ארבע שעות' },
  { key: '3h', lo: 3 * 3600, hi: 3.5 * 3600, en: 'Three to three and a half hours', he: 'שלוש עד שלוש וחצי שעות' },
  // split at 2:45 on 2026-12-26: the channels' farbrengens took the half hour past 450 KB
  { key: '2h45', lo: 2.75 * 3600, hi: 3 * 3600, en: 'Two and three quarter hours to three', he: 'שעתיים ושלושה רבעים עד שלוש' },
  { key: '2h30', lo: 2.5 * 3600, hi: 2.75 * 3600, en: 'Two and a half to two and three quarter hours', he: 'שעתיים וחצי עד שעתיים ושלושה רבעים' },
  { key: '2h', lo: 2 * 3600, hi: 2.5 * 3600, en: 'Two to two and a half hours', he: 'שעתיים עד שעתיים וחצי' },
  { key: '1h30', lo: 1.5 * 3600, hi: 2 * 3600, en: 'An hour and a half to two hours', he: 'שעה וחצי עד שעתיים' },
  { key: '1h', lo: 3600, hi: 1.5 * 3600, en: 'One hour to an hour and a half', he: 'שעה עד שעה וחצי' },
];

function bandEvents(ctx: SiteCtx, key: string): Ev[] {
  const b = BANDS.find((x) => x.key === key);
  if (!b) return [];
  return longEvents(ctx).filter((e) => e.secs >= b.lo && e.secs < b.hi).sort((a, c) => (c.year ?? 0) - (a.year ?? 0) || c.secs - a.secs);
}

function bandHref(ctx: SiteCtx, key: string): string | null {
  return ctx.href('site:sit', () => true, { band: key });
}

/** A long farbrengen's link: its own page, or its recording's row on its length page. */
export function sitLink(ctx: SiteCtx, e: Ev): string | null {
  const own = eventHref(ctx, e);
  if (own) return own;
  const b = BANDS.find((x) => e.secs >= x.lo && e.secs < x.hi);
  const h = b ? bandHref(ctx, b.key) : null;
  return h ? `${h}#r${e.rows[0]?.id ?? ''}` : null;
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
      return `${pageHead(ctx, ctx.b(route.title ?? page.title), sub)}${sitBox(ctx, (e) => sitLink(ctx, e), self, { choose: true })}<section class="fb-bands"><h2>${pair('By length', 'לפי אורך')}</h2><ul class="fb-days fb-band-doors">${doors}</ul></section>`;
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
    return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="fb-note">${pair('A farbrengen of one recording plays from its row. One of several parts opens on its own page: press “Play the whole evening” there.', 'התוועדות של הקלטה אחת מתנגנת מן השורה שלה. התוועדות של כמה חלקים נפתחת בדף משלה: לחצו שם „נגן את כל ההתוועדות”.')}</p>${body}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
  },
};
export default sit;
