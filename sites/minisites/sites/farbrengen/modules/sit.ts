/**
 * farbrengen `site:sit`: `/sit/`, every complete farbrengen of an hour or more (with a speaker
 * named), grouped by length and newest first in each group: the list behind the home page's
 * "Sit down". About 390 evenings on one page: each length band a closed group (`g-band<n>`, C2).
 * Past 400 evenings the owner's rule (AGENTS.md "Pagination and counts") wants the length bands as
 * pages of their own; the build warns when that happens.
 * params: none.
 */
import { pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { unsplitLists } from '../../../framework/modules/outline';
import { group, LIST_MAX, secAllButton } from '../../../framework/modules/util';
import { eventList, longEvents, pair, type Ev } from './_lib';

const BANDS: [number, number, string, string][] = [
  [3 * 3600, Infinity, 'Three hours and more', 'שלוש שעות ויותר'],
  [2 * 3600, 3 * 3600, 'Two to three hours', 'שעתיים עד שלוש'],
  [3600, 2 * 3600, 'One to two hours', 'שעה עד שעתיים'],
];

interface Item { band: number; e: Ev }
interface SitPage { items: Item[] }

function items(ctx: SiteCtx): Item[] {
  const all = longEvents(ctx);
  return BANDS.flatMap(([lo, hi], band) => all.filter((e) => e.secs >= lo && e.secs < hi).sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.secs - a.secs).map((e) => ({ band, e })));
}

const bandHtml = (b: number) => { const x = BANDS[b] as [number, number, string, string]; return pair(x[2], x[3]); };

const sit: ModuleDef = {
  name: 'site:sit',
  pages(route, ctx) {
    const all = items(ctx);
    if (all.length > LIST_MAX) unsplitLists(ctx).push({ path: route.path, rows: all.length });
    const title = route.title ?? { en: 'Sit down', he: 'שבו' };
    return [{ path: route.path, vars: {}, title, data: { items: all } satisfies SitPage }];
  },
  render(page, route, ctx) {
    const d = page.data as SitPage;
    const all = longEvents(ctx);
    const body = BANDS.map((_, b) => {
      const evs = d.items.filter((x) => x.band === b).map((x) => x.e);
      const n = all.filter((e) => e.secs >= BANDS[b]![0] && e.secs < BANDS[b]![1]).length;
      return evs.length && n ? group(bandHtml(b), eventList(ctx, evs, { who: true, when: true, year: true }), { id: `g-band${b}`, count: evs.length, level: 2, open: false }) : '';
    }).join('');
    const sub = pair(`${num(all.length)} complete farbrengens of an hour or more. Open one and press “Play the whole evening”.`, `${num(all.length)} התוועדויות שלמות של שעה ויותר. פתחו אחת ולחצו „נגן את כל ההתוועדות”.`);
    return `${pageHead(ctx, ctx.b(route.title ?? page.title), sub)}<p class="ms-secs-bar">${secAllButton(ctx)}</p>${body}`;
  },
};
export default sit;
