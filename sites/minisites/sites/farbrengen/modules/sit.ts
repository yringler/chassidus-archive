/**
 * farbrengen `site:sit`: `/sit/`, every complete farbrengen of an hour or more (with a speaker
 * named), grouped by length and newest first in each group: the list behind the home page's
 * "Sit down". About 390 evenings: up to 200 a page (pageSize), so at most two pages
 * (`/sit/page/2/`), split evenly. Past 400 evenings the owner's rule (AGENTS.md "Pagination and
 * counts") wants the length bands as pages of their own; the build warns when that happens.
 * params: none.
 */
import { pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { unsplitLists } from '../../../framework/modules/outline';
import { chunkList, LIST_MAX, pagePath, pagerHtml, pageSize, pageTitle, type Params } from '../../../framework/modules/util';
import { eventList, longEvents, pair, type Ev } from './_lib';

const BANDS: [number, number, string, string][] = [
  [3 * 3600, Infinity, 'Three hours and more', 'שלוש שעות ויותר'],
  [2 * 3600, 3 * 3600, 'Two to three hours', 'שעתיים עד שלוש'],
  [3600, 2 * 3600, 'One to two hours', 'שעה עד שעתיים'],
];

interface Item { band: number; e: Ev }
interface SitPage { items: Item[]; page: number; pages: number; labels: string[] }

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
    const size = pageSize((route.params ?? {}) as Params);
    const chunks = chunkList(all, Math.ceil(all.length / Math.max(1, Math.ceil(all.length / size))));
    const labels = chunks.map((c) => (c[0] ? bandHtml(c[0].band) : ''));
    const title = route.title ?? { en: 'Sit down', he: 'שבו' };
    return chunks.map((c, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { items: c, page: i + 1, pages: chunks.length, labels } satisfies SitPage }));
  },
  render(page, route, ctx) {
    const d = page.data as SitPage;
    const all = longEvents(ctx);
    const body = BANDS.map((_, b) => {
      const evs = d.items.filter((x) => x.band === b).map((x) => x.e);
      const n = all.filter((e) => e.secs >= BANDS[b]![0] && e.secs < BANDS[b]![1]).length;
      return evs.length ? `<section class="fb-yr-block"><h2 class="fb-yr-h">${bandHtml(b)} <span class="ms-n">${num(n)}</span></h2>${eventList(ctx, evs, { who: true, when: true, year: true })}</section>` : '';
    }).join('');
    const sub = pair(`${num(all.length)} complete farbrengens of an hour or more. Open one and press “Play the whole evening”.`, `${num(all.length)} התוועדויות שלמות של שעה ויותר. פתחו אחת ולחצו „נגן את כל ההתוועדות”.`);
    const pager = pagerHtml(ctx, { base: route.path, page: d.page, pages: d.pages, labels: d.labels });
    return `${pageHead(ctx, ctx.b(route.title ?? page.title), sub)}${pager}${body}${pager}`;
  },
};
export default sit;
