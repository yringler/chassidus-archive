/**
 * A teacher with a site of his own in this collection whose classes are not listed again here (owner decision 2026-12-22,
 * R' Yossi Paltiel): his page shows his subjects, each opening that page of his site. The counts are his site's own: his
 * doors, counted by his site's functions over his site's selection, so a count is exactly what it opens.
 */
import { join } from 'node:path';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { resolveName } from '../../../build/config';
import { esc, SiteCtx } from '../../../build/context';
import { readSite } from '../../../build/generate';
import { SITES_DIR } from '../../../build/paths';
import { select } from '../../../build/select';
import { pageRows } from '../../paltiel/modules/lib';

interface Door { href: string; label: Bilingual; sub?: Bilingual }

/** His site's doors as cards, and the recordings his site holds. */
export function ownDoors(ctx: SiteCtx, slug: string): { html: string; rows: RecordingDetail[] } {
  return ctx.cache(`english:own:${slug}`, () => {
    if (slug !== 'paltiel') throw new Error(`english: no way to count the doors of /${slug}/ (modules/ownsite.ts knows paltiel)`);
    const site = resolveName(readSite(join(SITES_DIR, slug)), (id) => ctx.model.speakers.get(id));
    const his = new SiteCtx(site, ctx.model, select(ctx.model.rows, site.select, ctx.env), ctx.env, ctx.days, site.routes, { contentDir: '' });
    const doors = (site.routes.find((r) => r.path === '/')?.params?.['doors'] ?? []) as Door[];
    const html = doors.map((d) => {
      const rows = pageRows(his, d.href);
      if (!rows) throw new Error(`english: ${slug} has no rows for its door ${d.href}`);
      return `<li><a class="ms-door is-away" href="${esc(his.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}<span class="ms-door-n">${his.statsHtml(rows)}</span></a></li>`;
    }).join('');
    return { html: `<nav class="ms-doors big-doors"><ul>${html}</ul></nav>`, rows: his.rows };
  });
}
