/**
 * sippurim's tellers. Without a path var: the tellers as cards (the Rebbe's own stories, which
 * carry no speaker, link to `rebbe`). With `:speaker`: one teller's stories as a course, one
 * part per HM shelf (a Rebbe, or a numbered series), in series order.
 * params: rebbe_href?: "/rebbe/" (the card for the speaker-less stories); notes?: {"<id>": {he,en}};
 *         min?: 3 (a teller with fewer stories gets a card but no page); page_size?: 75
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { bySpeaker, chunkGroups, langChips, numParam, pagePath, pageSize, str, type Params } from '../../../framework/modules/util';
import { byLeaf, collectionLabel, groupPage, pageGroups, renderGroups, shardName, storyStats, textFilter, type GroupPage } from './lib';

/** The route that builds the teller pages (its `min` decides who has one). */
export function pageRoute(ctx: SiteCtx) {
  return ctx.routes.find((r) => r.module === 'site:tellers' && r.path.includes(':speaker'));
}

const tellers: ModuleDef = {
  name: 'site:tellers',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'המספרים', en: 'Storytellers' } }];
    return bySpeaker(ctx.rows)
      .filter(([id, rs]) => id !== null && rs.length >= numParam(p, 'min', 3))
      .flatMap(([id, rs]) => {
        const sp = ctx.speakerPair(id);
        const title = { he: sp?.[0] ?? String(id), en: sp?.[1] ?? sp?.[0] ?? String(id) };
        return pageGroups(ctx, route.path.replace(':speaker', String(id)), title, { speaker: String(id) }, byLeaf(ctx, rs), pageSize(p));
      });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const notes = (p['notes'] ?? {}) as Record<string, Bilingual>;
    if (!route.path.includes(':speaker')) {
      const cards = bySpeaker(ctx.rows).map(([id, rs]) => {
        const href = id === null ? (str(p, 'rebbe_href') ? ctx.base + (str(p, 'rebbe_href') as string) : null) : rs.length >= numParam(pageRoute(ctx)?.params ?? {}, 'min', 3) ? ctx.href('site:tellers', () => true, { speaker: String(id) }) : null;
        const name = id === null ? ctx.b({ en: 'The Rebbe, in his own voice', he: 'הרבי, בקולו' }) : ctx.speakerHtml(id);
        const sub = id === null ? `<span class="sp-card-sub" dir="auto">${esc(collectionLabel(ctx, rs[0] as never) ?? '')}</span>` : '';
        const note = notes[String(id ?? 'null')] ? `<span class="sp-card-note">${ctx.b(notes[String(id ?? 'null')])}</span>` : '';
        const inner = `<span class="sp-card-t">${name}</span>${sub}${note}<span class="sp-card-n">${storyStats(ctx, rs)}</span>`;
        return `<li class="sp-card">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      });
      return pageHead(ctx, ctx.b(route.title ?? { he: 'המספרים', en: 'Storytellers' }), storyStats(ctx, ctx.rows)) + `<ul class="sp-cards">${cards.join('')}</ul>`;
    }
    const d = page.data as GroupPage;
    const id = page.vars['speaker'] as string;
    const note = notes[id] ? `<p class="sp-intro">${ctx.b(notes[id])}</p>` : '';
    // The teller's shelves as chips that jump to them.
    const pages = chunkGroups(ctx, d.groups.map((g, n) => ({ group: n, rows: g.rows })), pageSize(p));
    const jump = d.groups.length > 1
      ? `<nav class="sp-jump" aria-label="shelves"><ul>${d.groups.map((g, n) => `<li><a class="sp-chip" href="${esc(`${ctx.base}${pagePath(d.paging.base, groupPage(pages, n))}#${g.anchor ?? ''}`)}">${g.title} <span class="ms-n">${g.rows.length}</span></a></li>`).join('')}</ul></nav>`
      : '';
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${d.all.length > 10 ? textFilter(ctx) : ''}</div>`;
    return `${pageHead(ctx, ctx.speakerHtml(Number(id)), storyStats(ctx, d.all))}${note}${jump}${tools}${renderGroups(ctx, d, { shard: shardName(`${route.path}${id}`), headings: true })}`;
  },
};
export default tellers;
