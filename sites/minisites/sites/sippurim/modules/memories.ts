/**
 * sippurim's `/memories/`: people telling what they saw and remember, apart from the stories (owner decision
 * 2026-12-22): off "Tell me a story", `/short/` and `/about/more/`. The groups are playlists of the @chassidus channel,
 * by number (`ytchassidus.playlist`), named in site.json; each has a page, by teller, in the playlist's order.
 * path: /memories/ (params intro, groups: lib.MemGroup[]) and /memories/:key/
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { langChips, PAGE_SIZE } from '../../../framework/modules/util';
import { byTeller, memGroups, memoryOf, memStats, pageGroups, renderGroups, seriesOrder, shardName, textFilter, type GroupPage, type Row } from './lib';

const rowsOf = (ctx: SiteCtx, key: string | null): Row[] => ctx.rows.filter((r) => { const g = memoryOf(ctx, r); return g !== null && (key === null || g.key === key); });

const memories: ModuleDef = {
  name: 'site:memories',
  pages(route, ctx) {
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    return memGroups(ctx).flatMap((g) => {
      const groups = byTeller(ctx, rowsOf(ctx, g.key)).map((x) => ({ ...x, rows: seriesOrder(x.rows) }));
      return groups.length ? pageGroups(ctx, route.path.replace(':key', g.key), g.title, { key: g.key }, groups, PAGE_SIZE) : [];
    });
  },
  render(page, route, ctx) {
    const gs = memGroups(ctx).filter((g) => rowsOf(ctx, g.key).length);
    const href = (key: string) => ctx.href('site:memories', () => true, { key }) as string;
    const key = page.vars['key'];
    if (key === undefined) {
      const intro = (route.params ?? {})['intro'] as Bilingual | undefined;
      const cards = gs.map((g) => `<li class="sp-card"><a href="${esc(href(g.key))}"><span class="sp-card-t">${ctx.b(g.title)}</span>${g.sub ? `<span class="sp-card-note">${ctx.b(g.sub)}</span>` : ''}<span class="sp-card-n">${memStats(ctx, rowsOf(ctx, g.key))}</span></a></li>`).join('');
      const z = ctx.href('site:zichronos');
      const more = z ? `<p class="sp-intro"><a href="${esc(z)}">${ctx.b({ en: 'Reb Michoel Seligson tells his own memories of the Rebbe through the year', he: 'ר\' מיכאל זעליגסאן מספר את זיכרונותיו מהרבי לאורך השנה' })} <span class="ms-arr" aria-hidden="true">→</span></a></p>` : '';
      return `${pageHead(ctx, ctx.b(page.title), memStats(ctx, rowsOf(ctx, null)))}${intro ? `<p class="sp-intro">${ctx.b(intro)}</p>` : ''}<ul class="sp-cards">${cards}</ul>${more}`;
    }
    const d = page.data as GroupPage;
    const i = gs.findIndex((g) => g.key === key);
    const link = (j: number) => { const g = gs[j]; return g ? { href: href(g.key), label: ctx.b(g.title) } : null; };
    const sub = gs[i]?.sub;
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${d.all.length > 10 ? textFilter(ctx) : ''}</div>`;
    return `${pageHead(ctx, `<span class="sp-about-k">${ctx.b({ en: 'Memories', he: 'זיכרונות' })}</span> ${ctx.b(gs[i]?.title)}`, memStats(ctx, d.all))}${sub ? `<p class="sp-intro">${ctx.b(sub)}</p>` : ''}${tools}${renderGroups(ctx, d, { shard: shardName(d.paging.base) })}${prevNext(ctx, link(i - 1), link(i + 1))}`;
  },
};
export default memories;
