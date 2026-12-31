/**
 * english `site:narrow`: a framework list module (`shelf` or `queue`) over a subset of the
 * site's rows that the select DSL can't express, with "More in English on …" links under it
 * (english.md, "A map of the other sites": each shelf ends with links to the sibling sites).
 * params:
 *   module: "shelf" | "queue"          the framework module to run; its own params pass through
 *   max_s?: 600                         only rows shorter than this many seconds
 *   intro?: {he,en}                     one plain sentence under the heading
 *   more?: [{href, label:{he,en}}]      links under the list (absolute paths)
 */
import type { Bilingual } from '@tlt/data/types';
import type { ModuleDef } from '../../../build/context';
import queue from '../../../framework/modules/queue/index';
import shelf from '../../../framework/modules/shelf/index';
import { moreLinks, narrowCtx, withPagedWhy, type Link } from './lib';

/**
 * The Rebbe's shelf is split by whatever divides its rows best, so new classes can change it from volumes to teachers and
 * back (2026-12-31: `/v1/`, `/5712/`, `/other/t59/` → `/t59/`). An address of the other split leads to the teacher's page, or up.
 */
const MOVED = { exact: {}, patterns: [['^/sefarim/rebbe/(?:other/)?(t\\d+)/', '/sefarim/rebbe/$1/'], ['^/sefarim/rebbe/(?:other/)?(t\\d+)/', '/sefarim/rebbe/other/$1/'], ['^/sefarim/rebbe/', '/sefarim/rebbe/']] };

const INNER: Record<string, ModuleDef> = { shelf, queue };

function setup(route: Parameters<ModuleDef['pages']>[0], ctx: Parameters<ModuleDef['pages']>[1]) {
  const p = route.params ?? {};
  const name = String(p['module'] ?? '');
  const mod = INNER[name];
  if (!mod) throw new Error(`site:narrow ${route.path}: params.module must be shelf or queue`);
  const max = typeof p['max_s'] === 'number' ? p['max_s'] : null;
  const sub = max === null ? ctx : narrowCtx(ctx, `${route.path}:${max}`, () => ctx.rows.filter((r) => r.duration_s !== null && r.duration_s < max));
  const { module: _m, max_s: _x, more: _o, intro: _i, ...inner } = p;
  return { mod, sub, r: { ...route, module: name as 'shelf', params: inner } };
}

const narrow: ModuleDef = {
  name: 'site:narrow',
  pages(route, ctx) {
    const { mod, sub, r } = setup(route, ctx);
    if (route.path === '/sefarim/rebbe/') ctx.shard('moved', MOVED);
    return mod.pages(r, sub);
  },
  render(page, route, ctx) {
    const { mod, sub, r } = setup(route, ctx);
    const html = mod.render(page, r, sub);
    const intro = route.params?.['intro'] as Bilingual | undefined;
    const withIntro = intro ? html.replace('</header>', `</header><p class="page-intro">${ctx.b(intro)}</p>`) : html;
    return withIntro + moreLinks(ctx, route.params?.['more'] as Link[] | undefined);
  },
};
const inner = narrow.render.bind(narrow);
narrow.render = (page, route, ctx) => withPagedWhy(inner(page, route, ctx), page.path);
export default narrow;
