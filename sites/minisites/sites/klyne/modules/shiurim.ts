/**
 * `/shiurim/`: his shiurim outside the farbrengens, the maamarim and the Derech Mitzvosecha course (the route's
 * `where`), in labelled groups. A row goes to the first group that matches its `where` and can place it:
 * - split "occasion": one heading per occasion (lib.occasionOf), in the order of the year, newest year first;
 *   anchors `#o-<key>` are the ones the home page and the farbrengens page link to;
 * - split "series": one line per course (lib.coursesOf: the maamar, else the playlist) holding `min` (default
 *   lib.COURSE_MIN) of the group's rows, linking to its own page (site:coursepage, which holds exactly those
 *   rows); rows of smaller courses go on to the next group;
 * - split "topic": one heading per first `topics` sid, largest first;
 * - split "none": one list, newest first.
 * The build fails when a row reaches no group.
 * params: where: expr; intro?: {he,en}; door?: {label, sub};
 *   groups: [{ id, title: {he,en}, sub?: {he,en}, where?: expr, split: "occasion"|"series"|"topic"|"none", min? }]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import type { RouteConfig } from '../../../build/config';
import { byOccasion, COURSE_MIN, courseLine, coursesOf, courseSlug, inCourse, intro, monthKey, newest, newestYearFirst, nowStamp, occasionOf, occId, params, partition, partRows, rowX, SEP } from './lib';

interface G { id: string; title: Bilingual; sub?: Bilingual; where?: unknown; split: 'occasion' | 'series' | 'topic' | 'none'; min?: number }

function meta(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const st = ctx.stats(rows);
  return `<span class="ms-n" data-n="${st.n}">${num(st.n)}${SEP}${num(st.h)} ${ctx.t('hours')}</span>`;
}

/** The page's groups and their rows (first match that can place a row wins); site:coursepage reads it too. */
export function shiurimGroups(ctx: SiteCtx, route: RouteConfig): { g: G; rows: RecordingDetail[] }[] {
  return ctx.cache(`kl:shiurim:${route.path}`, () => assign(ctx, partRows(ctx, route), (params(route)['groups'] ?? []) as G[]));
}

function assign(ctx: SiteCtx, rows: RecordingDetail[], groups: G[]): { g: G; rows: RecordingDetail[] }[] {
  let left = rows;
  const out = groups.map((g) => {
    const cand = ctx.filter(left, g.where);
    let take = cand;
    if (g.split === 'occasion') take = cand.filter((r) => occasionOf(ctx, r) !== null);
    else if (g.split === 'series') take = coursesOf(ctx, cand).filter((c) => c.rows.length >= (g.min ?? COURSE_MIN)).flatMap((c) => c.rows);
    else if (g.split === 'topic') take = cand.filter((r) => r.topics.length > 0);
    const ids = new Set(take.map((r) => r.id));
    left = left.filter((r) => !ids.has(r.id));
    return { g, rows: take };
  });
  if (left.length) throw new Error(`klyne /shiurim/: rows in no group: ${left.map((r) => r.id).join(', ')}`);
  return out;
}

function body(ctx: SiteCtx, route: RouteConfig, g: G, rows: RecordingDetail[]): string {
  const sub = g.sub ? `<p class="kl-gsub">${ctx.b(g.sub)}</p>` : '';
  if (g.split === 'occasion') {
    return sub + byOccasion(ctx, rows).map(([sid, rs]) => {
      const mk = monthKey(ctx, sid);
      return `<h3 class="kl-h3" id="${esc(occId(ctx, sid))}">${ctx.subjectHtml(sid)}${mk ? `<span class="kl-mk" data-month="${esc(mk)}">${nowStamp(ctx)}</span>` : ''} ${meta(ctx, rs)}</h3>${ctx.list(newestYearFirst(rs), { x: rowX, toolbar: rs.length > 1 })}`;
    }).join('');
  }
  if (g.split === 'series') {
    return `${sub}<ul class="kl-cl">${coursesOf(ctx, rows).map((c) => courseLine(ctx, c, ctx.href('site:coursepage', (p) => p['of'] === route.path, { course: courseSlug(c) }))).join('')}</ul>`;
  }
  if (g.split === 'topic') {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) by.set(r.topics[0] as string, [...(by.get(r.topics[0] as string) ?? []), r]);
    return sub + [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([t, rs]) => `<h3 class="kl-h3" id="${esc(secId('t-', ctx.sectionKey(t)))}">${ctx.subjectHtml(t)} ${meta(ctx, rs)}</h3>${ctx.list(inCourse(rs), { x: rowX, toolbar: rs.length > 1 })}`).join('');
  }
  return sub + ctx.list(newest(rows), { x: rowX });
}

const shiurim: ModuleDef = {
  name: 'site:shiurim',
  pages(route, ctx) {
    partition(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'שיעורים', en: 'Shiurim' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = partRows(ctx, route);
    const gs = shiurimGroups(ctx, route).filter((x) => x.rows.length);
    const secs: Sec[] = gs.map((x) => ({ id: secId('g-', x.g.id), label: ctx.b(x.g.title), count: x.rows.length, hours: ctx.stats(x.rows).h, body: body(ctx, route, x.g, x.rows) }));
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, p)}${sections(ctx, secs, { index: 'none', open: gs.filter((x) => x.g.split === 'series').map((x) => secId('g-', x.g.id)) })}`;
  },
};
export default shiurim;
