/**
 * `site:day` for yomi and rambam: the framework `today` module (by day, `:cal`), with two things
 * from the luach that the framework module does not show yet (REQUESTS.md):
 * - the day's named days under the date (LuachDay.events, named as in ./events);
 * - a Rambam card's portion by its Hebrew halachos names (`halachos[].label_he`,
 *   `הלכות נחלות פרק ו–ח`) in both interface languages, in place of hebcal's English.
 * The page a date stands for is the first luach day with that Hebrew date, as in `today`.
 * Params: those of `today`.
 */
import type { Bilingual, LuachDay } from '@tlt/data/types';
import type { ModuleDef, SiteCtx } from '../../build/context';
import today from '../../framework/modules/today/index';
import { dayEvents } from './events';

interface Prepared { c: { match?: string }; label: Bilingual | null }
interface TodayData { sid: string; prepared: Prepared[] }

function luachOf(ctx: SiteCtx, cal: string): LuachDay | undefined {
  const occ = ctx.days.find((d) => d.cal === cal);
  if (!occ) return undefined;
  const idx = ctx.cache('day:luachIdx', () => new Map(ctx.model.luach.days.map((d) => [d.d, d])));
  return idx.get(occ.d);
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    const pages = today.pages(route, ctx);
    for (const p of pages) {
      const data = p.data as TodayData | null | undefined;
      if (!data) continue;
      const ld = luachOf(ctx, data.sid);
      for (const pc of data.prepared) {
        const m = /^learning:(rambam[13])$/.exec(pc.c.match ?? '');
        const hal = m ? ld?.learning[m[1] as 'rambam1' | 'rambam3']?.halachos : undefined;
        if (!hal?.length) continue;
        const he = hal.map((h) => h.label_he).join(' · ');
        pc.label = { he, en: he };
      }
    }
    return pages;
  },
  render(page, route, ctx) {
    const html = today.render(page, route, ctx);
    const data = page.data as TodayData | null | undefined;
    if (!data) return html;
    const ev = dayEvents(luachOf(ctx, data.sid));
    if (!ev.length) return html;
    const list = `<ul class="ms-day-events" role="list">${ev.map((e) => `<li>${ctx.b(e)}</li>`).join('')}</ul>`;
    const at = html.indexOf('</header>');
    return at < 0 ? html : html.slice(0, at) + list + html.slice(at);
  },
};
export default day;
