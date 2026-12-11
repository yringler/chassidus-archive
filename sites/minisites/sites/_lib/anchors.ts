/**
 * Anchors of list pages, shared between a list module that writes them and a day page that links
 * to them (yomi: `site:daily` registers, `_lib/day.ts` links a card to where its portion sits).
 * A list module registers each anchor id with the site path of the page that holds it, in its
 * pages(); a linking module reads them in render() (every route's pages() has run by then).
 */
import type { SiteCtx } from '../../build/context';

/** Anchor id → site path of the page that holds it, for the list route at site path `list`. */
export function listAnchors(ctx: SiteCtx, list: string): Map<string, string> {
  return ctx.cache(`list-anchors:${list}`, () => new Map<string, string>());
}

/** `<base><page path>#<id>` of an anchor in the list at `list`, or null when no page holds it. */
export function anchorHref(ctx: SiteCtx, list: string, id: string): string | null {
  const path = listAnchors(ctx, list).get(id);
  return path ? `${ctx.base}${path}#${id}` : null;
}
