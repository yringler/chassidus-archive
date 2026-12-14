/**
 * Shared by the mini-sites (not a site: no site.json). Stories about a sefer from Rabbi Seligson's
 * Zichronos of the Rebbe (owner decision 2026-12-14: a story about a sefer appears on his site and
 * on that sefer's pages). The rows are the zichronos rows (`src` `zichronos`, `genre:story`) whose
 * `work` facet holds the sefer or a part of it (pipeline d1-12: his index's topics mapped to
 * archive sids, docs/data-layer.md#zichronos), counted rows only (no piece, no copy). They are read
 * from the whole model, never from the site's selection, so they never enter a site's class lists:
 * they get their own labelled section on the sefer's page, linking each to its page on the
 * `seligson` site.
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import { ROW_LABELS, esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../build/context';
import type { RouteConfig } from '../../build/config';
import { renderRow } from '../../framework/shared/row';
import { toHtml } from '../../framework/shared/vnode';
import { num } from '../../framework/shared/format';

/** The site that holds a page for every story (`/seligson/r/<site id>/`). */
export const STORY_SITE = '/seligson';

/** The teller of zichronos.app, the archive's speaker 98 (docs/data-layer.md#zichronos). */
export const TELLER_ID = 98;

/** His name as the data's speaker record gives it (`speakers.json` `name_en`, `name_he`), so every site names him alike. */
export function tellerName(ctx: SiteCtx): Bilingual {
  const s = ctx.model.speakers.get(TELLER_ID);
  if (!s) throw new Error(`stories: speaker ${TELLER_ID} is not in the data`);
  return { en: s.name_en ?? s.name_he ?? '', he: s.name_he ?? s.name_en ?? '' };
}

export function storiesAbout(ctx: SiteCtx, work: Sid): RecordingDetail[] {
  return ctx.cache(`stories:${work}`, () => ctx.model.rows.filter((r) =>
    r.src === 'zichronos' && r.genre.includes('genre:story') && !!r.zichronos && !r.zichronos.piece_of && !r.zichronos.same_as
    && r.work.some((w) => w === work || w.startsWith(`${work}/`))));
}

/** The section (a closed `<details>`): "Stories about this sefer · Zichronos of the Rebbe", its rows, a line crediting the source. Empty without rows. */
export function storiesSection(ctx: SiteCtx, work: Sid): string {
  const rows = storiesAbout(ctx, work);
  if (!rows.length) return '';
  const items = rows.map((r) => {
    const d = ctx.rowData(r, r.zichronos?.n ? [`No. ${r.zichronos.n}`, `מס׳ ${r.zichronos.n}`] : null);
    d.r = `${STORY_SITE}/r/${r.zichronos?.site_id ?? ''}/`;
    return toHtml(renderRow(d, ROW_LABELS));
  }).join('');
  const h = `<span class="ui-en">Stories about this sefer · Zichronos of the Rebbe</span><span class="ui-he" lang="he" dir="rtl">סיפורים על הספר · זכרונות פון רבי׳ן</span>`;
  const name = tellerName(ctx);
  const credit = `<p class="ms-sub"><span class="ui-en">Told by ${esc(name.en)}, from <a href="https://zichronos.app/" rel="noopener">zichronos.app</a>. More on <a href="${STORY_SITE}/">his site</a>.</span><span class="ui-he" lang="he" dir="rtl">מפי ${esc(name.he)}, מתוך <a href="https://zichronos.app/" rel="noopener">zichronos.app</a>. עוד <a href="${STORY_SITE}/">באתר שלו</a>.</span></p>`;
  // Closed: the stories follow the sefer's own lists and must not lengthen its page; a link to #stories opens it.
  return `<details class="ms-group ms-stories" id="stories" data-ms-queue><summary><h2>${h} <span class="ms-n">${num(rows.length)}</span></h2></summary>${credit}<ul class="ms-list" data-ms-list>${items}</ul></details>`;
}

/**
 * A module with the stories section after its first page's content (`work` names the sefer for a
 * route, or null for none). The module's own lists are untouched.
 */
export function withStories(def: ModuleDef, work: (route: RouteConfig, ctx: SiteCtx) => Sid | null): ModuleDef {
  return {
    ...def,
    render(page: PageSpec, route: RouteConfig, ctx: SiteCtx): string {
      const html = def.render(page, route, ctx);
      const w = work(route, ctx);
      return w && page.path === route.path ? html + storiesSection(ctx, w) : html;
    },
  };
}
