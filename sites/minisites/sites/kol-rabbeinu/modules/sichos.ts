/**
 * kol-rabbeinu `site:sichos`: HM's לקט שיחות as the framework `shelf`, with topic chips.
 * Without `:topic`: the shelf over `where`, with a row of topic links (topics with at least
 * `topic_min` sichos, most first). With `:topic`: one shelf per such topic, the same shelf params
 * narrowed to the topic. Rendering is the framework shelf's; this module only adds the chips and
 * keeps the topic pages to the topics worth a page (there are 478 topics, most with one sicha).
 * params: those of `shelf` (without `by`; `outline: ["decade", "year"]` splits a list over 400 sichos
 * by decade, then year), and `topic_min?: 5`.
 */
import type { RouteConfig } from '../../../build/config';
import { esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import shelf from '../../../framework/modules/shelf/index';
import { numParam } from '../../../framework/modules/util';
import { pair } from './_lib';

interface Wrapped { route: RouteConfig; data: unknown }

function topics(ctx: SiteCtx, route: RouteConfig): [string, number][] {
  return ctx.cache(`kr:topics:${route.path}`, () => {
    const p = route.params ?? {};
    const min = numParam(p, 'topic_min', 5);
    const c = new Map<string, number>();
    for (const r of ctx.filter(ctx.rows, p['where'])) for (const t of r.topics) c.set(t, (c.get(t) ?? 0) + 1);
    return [...c.entries()].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  });
}

function chips(ctx: SiteCtx, route: RouteConfig, current: string | null): string {
  const idx = ctx.routes.find((r) => r.module === 'site:sichos' && !r.path.includes(':topic'));
  const topicRoute = ctx.routes.find((r) => r.module === 'site:sichos' && r.path.includes(':topic'));
  if (!idx || !topicRoute) return '';
  const all = `<li><a class="ms-chip" href="${esc(ctx.base + idx.path)}"${current === null ? ' aria-current="page"' : ''}>${ctx.t('all')}</a></li>`;
  const items = topics(ctx, idx).map(([sid, n]) => {
    const h = ctx.base + topicRoute.path.replace(':topic', ctx.sectionKey(sid));
    return `<li><a class="ms-chip" href="${esc(h)}"${sid === current ? ' aria-current="page"' : ''}>${ctx.subjectHtml(sid)} <span class="ms-n">${num(n)}</span></a></li>`;
  }).join('');
  void route;
  return `<nav class="kr-topics" aria-label="Topics" data-he-label="נושאים"><span class="ms-chips-k">${pair('Topics', 'נושאים')}</span><ul>${all}${items}</ul></nav>`;
}

const sichos: ModuleDef = {
  name: 'site:sichos',
  pages(route, ctx) {
    const p = { ...(route.params ?? {}) };
    delete p['topic_min'];
    if (!route.path.includes(':topic')) {
      const r: RouteConfig = { ...route, module: 'shelf', params: p };
      return shelf.pages(r, ctx).map((pg) => ({ ...pg, data: { route: r, data: pg.data } satisfies Wrapped }));
    }
    const out: PageSpec[] = [];
    for (const [sid] of topics(ctx, route)) {
      const s = ctx.subject(sid);
      const r: RouteConfig = {
        ...route,
        module: 'shelf',
        path: route.path.replace(':topic', ctx.sectionKey(sid)),
        title: { he: s?.label_he ?? sid, en: s?.label_en ?? s?.label_he ?? sid },
        params: { ...p, where: { all: [p['where'] ?? { all: [] }, { has: ['topics', sid] }] } },
      };
      for (const pg of shelf.pages(r, ctx)) out.push({ ...pg, vars: { topic: ctx.sectionKey(sid) }, data: { route: r, data: { ...(pg.data as object), topic: sid } } satisfies Wrapped });
    }
    return out;
  },
  render(page, route, ctx) {
    const w = page.data as Wrapped;
    const html = shelf.render({ ...page, data: w.data }, w.route, ctx);
    const cur = (w.data as { topic?: string }).topic ?? null;
    const c = chips(ctx, route, cur);
    const at = html.indexOf('</header>');
    return at < 0 ? c + html : html.slice(0, at + 9) + c + html.slice(at + 9);
  },
};
export default sichos;
