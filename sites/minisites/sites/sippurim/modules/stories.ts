/**
 * sippurim's story list: one page (200 rows a page, PAGE_SIZE) of the selection narrowed by `where`
 * and `max_s`, grouped, with language chips and a title filter.
 * params:
 *   where?: expr
 *   max_s?: number           only stories shorter than this (the "short" queue: 600)
 *   memories?: true          false leaves people's memories out (lib.memoryOf)
 *   group?: "person" | "teller" | "topic" | "none"   (default person)
 *   topic_min?: 3            group=topic: topics with fewer stories go under "Other stories"
 *   shuffle?: false          a Shuffle button beside Play all (play-through queues)
 *   intro?: {he, en}         one line under the heading
 * group=topic: every story is filed once, under its most common topic; the topics are chips
 * that jump to their group, and each row is labelled with its topics (sippurim.md).
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { chunkGroups, langChips, numParam, pagePath, PAGE_SIZE, str, type Params } from '../../../framework/modules/util';
import { byPerson, byTeller, groupPage, memoryOf, OTHER, pageGroups, renderGroups, shardName, storyOrder, storyStats, textFilter, topicLabel, type Group, type GroupPage, type Row } from './lib';

function rowsOf(ctx: SiteCtx, p: Params): Row[] {
  const rows = ctx.filter(ctx.rows, p['where']).filter((r) => p['memories'] !== false || !memoryOf(ctx, r));
  const max = numParam(p, 'max_s', 0);
  return max > 0 ? rows.filter((r) => r.duration_s !== null && r.duration_s < max) : rows;
}

function byTopic(ctx: SiteCtx, rows: Row[], min: number): Group[] {
  const n = new Map<string, number>();
  for (const r of rows) for (const t of r.topics) n.set(t, (n.get(t) ?? 0) + 1);
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const best = [...r.topics].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || (a.startsWith('topic:') ? -1 : 1) - (b.startsWith('topic:') ? -1 : 1))[0];
    const k = best && (n.get(best) ?? 0) >= min ? best : '';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  // A topic left with fewer than `min` stories after filing joins "Other stories".
  for (const [k, rs] of [...m.entries()]) {
    if (k && rs.length < min) {
      m.set('', [...(m.get('') ?? []), ...rs]);
      m.delete(k);
    }
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || b[1].length - a[1].length)
    .map(([k, rs]) => ({ key: k || 'other', title: k ? ctx.subjectHtml(k) : ctx.b(OTHER), rows: storyOrder(rs), anchor: `t-${k ? ctx.sectionKey(k) : 'other'}` }));
}

function groupsOf(ctx: SiteCtx, p: Params, rows: Row[]): Group[] {
  const g = str(p, 'group') ?? 'person';
  if (g === 'teller') return byTeller(ctx, rows);
  if (g === 'topic') return byTopic(ctx, rows, numParam(p, 'topic_min', 3));
  if (g === 'none') return [{ key: 'all', title: '', rows: storyOrder(rows) }];
  return byPerson(ctx, rows, true);
}

const stories: ModuleDef = {
  name: 'site:stories',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const groups = groupsOf(ctx, p, rowsOf(ctx, p));
    return pageGroups(ctx, route.path, route.title ?? ctx.site.name, {}, groups, PAGE_SIZE);
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const d = page.data as GroupPage;
    const intro = p['intro'] ? `<p class="sp-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const head = pageHead(ctx, ctx.b(route.title ?? ctx.site.name), storyStats(ctx, d.all)) + intro;
    let jump = '';
    if (str(p, 'group') === 'topic' || (str(p, 'group') ?? 'person') === 'person') {
      // Chips that jump to a group, on whichever page it starts.
      const pages = chunkGroups(ctx, d.groups.map((g, n) => ({ group: n, rows: g.rows })), PAGE_SIZE);
      const links = d.groups.filter((g) => g.anchor && d.groups.length > 1).map((g) => {
        const n = d.groups.indexOf(g);
        const href = `${ctx.base}${pagePath(d.paging.base, groupPage(pages, n))}#${g.anchor}`;
        return `<li><a class="sp-chip" href="${esc(href)}">${g.title} <span class="ms-n">${g.rows.length}</span></a></li>`;
      });
      if (links.length) jump = `<nav class="sp-jump" aria-label="${str(p, 'group') === 'topic' ? 'Topics' : 'People'}"><ul>${links.join('')}</ul></nav>`;
    }
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${d.all.length > 10 ? textFilter(ctx) : ''}</div>`;
    const x = str(p, 'group') === 'topic' ? (r: Row) => topicLabel(ctx, r) : undefined;
    return head + jump + tools + renderGroups(ctx, d, { shard: shardName(route.path), shuffle: p['shuffle'] === true, ...(x ? { x } : {}) });
  },
};
export default stories;
