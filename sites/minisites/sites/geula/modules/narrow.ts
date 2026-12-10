/**
 * geula `site:narrow`: a framework list module (`shelf` or `queue`) over rows the select DSL
 * can't give it:
 *   module: "shelf" | "queue"     the framework module; its own params pass through
 *   from?: select expr            rows from the whole archive (canonical) instead of the site's
 *                                 selection: the side shelves (Beis HaMikdash, Galus …) lie
 *                                 outside the 445-recording core (geula.md, "Side shelves")
 *   max_s?: 900                   only rows shorter than this many seconds (the "short" depth)
 *   order?: [speaker id …]        rows grouped by these speakers in this order, then by part
 *                                 number (the English queue: R' Avtzon's numbered digests, then
 *                                 R' Greenberg's course); use with the inner sort "ordinal"
 *   intro?: {he,en}; more?: [{href, label}]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { select, type Expr } from '../../../build/select';
import queue from '../../../framework/modules/queue/index';
import shelf from '../../../framework/modules/shelf/index';

const INNER: Record<string, ModuleDef> = { shelf, queue };
interface Link { href: string; label: Bilingual }

export function narrowCtx(ctx: SiteCtx, key: string, rows: () => RecordingDetail[]): SiteCtx {
  return ctx.cache(`geula:narrow:${key}`, () => Object.create(ctx, { rows: { value: rows(), enumerable: true } }) as SiteCtx);
}

function setup(route: Parameters<ModuleDef['pages']>[0], ctx: SiteCtx) {
  const p = route.params ?? {};
  const name = String(p['module'] ?? '');
  const mod = INNER[name];
  if (!mod) throw new Error(`site:narrow ${route.path}: params.module must be shelf or queue`);
  const max = typeof p['max_s'] === 'number' ? p['max_s'] : null;
  const order = Array.isArray(p['order']) ? (p['order'] as number[]) : null;
  const sub = narrowCtx(ctx, route.path, () => {
    let rows = p['from'] !== undefined ? select(ctx.model.rows, p['from'] as Expr, ctx.env) : ctx.rows;
    if (max !== null) rows = rows.filter((r) => r.duration_s !== null && r.duration_s < max);
    if (order) {
      const rank = (r: RecordingDetail) => { const i = order.indexOf(r.speaker_id ?? -1); return i < 0 ? order.length : i; };
      rows = [...rows].sort((a, b) => rank(a) - rank(b) || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o);
    }
    return rows;
  });
  const { module: _m, max_s: _x, more: _o, intro: _i, from: _f, order: _r, ...inner } = p;
  return { mod, sub, r: { ...route, module: name as 'shelf', params: inner } };
}

export function moreLinks(ctx: SiteCtx, links: Link[] | undefined): string {
  if (!links?.length) return '';
  return `<aside class="more-in"><ul>${links.map((l) => `<li><a href="${esc(l.href)}">${ctx.b(l.label)} <span class="arr" aria-hidden="true">→</span></a></li>`).join('')}</ul></aside>`;
}

const narrow: ModuleDef = {
  name: 'site:narrow',
  pages(route, ctx) {
    const { mod, sub, r } = setup(route, ctx);
    return mod.pages(r, sub);
  },
  render(page, route, ctx) {
    const { mod, sub, r } = setup(route, ctx);
    const html = mod.render(page, r, sub);
    const intro = route.params?.['intro'] as Bilingual | undefined;
    const withIntro = intro ? html.replace('</header>', `</header><p class="page-intro">${ctx.b(intro)}</p>`) : html;
    return `<div class="horizon" aria-hidden="true"></div>${withIntro}${moreLinks(ctx, route.params?.['more'] as Link[] | undefined)}`;
  },
};
export default narrow;
