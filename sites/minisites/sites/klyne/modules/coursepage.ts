/**
 * `/maamarim/:course/`, `/shiurim/:course/`: one course of a list page (lib.coursesOf: a maamar, `piece_sid`, else
 * a playlist, `series_id`) of lib.COURSE_MIN classes or more, in course order (`series_pos`, else `part_no`), with
 * hours progress and "mark heard" toggles, a link to every class on the maamar in the maamarim collection where it
 * has a page, and prev / next among the page's courses (in the list page's order: Rebbe, then the maamar's year).
 * A maamar has its study guide and teachers side by side under the title (framework/modules/aids.ts).
 * The rows are exactly the ones the list page links here for: all its rows (`/maamarim/`), or one group's
 * (`/shiurim/`, `group`).
 * params: of: the list route's path; group?: the shiurim group id
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { subjectAids } from '../../../framework/modules/aids';
import { onMaamarimSite } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { COURSE_MIN, courseName, coursesOf, courseSlug, maamarKey, params, partRows, rowX, SEP, t2, yearSpan, type Course } from './lib';
import { shiurimGroups } from './shiurim';

function pageCourses(ctx: SiteCtx, route: RouteConfig): Course[] {
  return ctx.cache(`kl:courses:${route.path}`, () => {
    const p = params(route);
    const parent = ctx.routes.find((r) => r.path === p['of']);
    if (!parent) throw new Error(`klyne ${route.path}: no route ${String(p['of'])}`);
    let rows: RecordingDetail[];
    if (parent.module === 'site:shiurim') {
      const g = shiurimGroups(ctx, parent).find((x) => x.g.id === p['group']);
      if (!g) throw new Error(`klyne ${route.path}: no group ${String(p['group'])} on ${parent.path}`);
      rows = g.rows;
    } else rows = partRows(ctx, parent);
    const rank = (c: Course) => {
      const rb = c.rows[0]?.rebbe[0];
      return rb ? ctx.subject(rb)?.ord ?? 1e8 : 1e9;
    };
    const cs = coursesOf(ctx, rows).filter((c) => c.rows.length >= COURSE_MIN);
    return cs.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
  });
}

const coursepage: ModuleDef = {
  name: 'site:coursepage',
  pages(route, ctx) {
    return pageCourses(ctx, route).map((c) => {
      const pc = c.piece ? ctx.model.pieces.get(c.piece) : undefined;
      const s = c.series ? ctx.model.series.get(c.series) : undefined;
      const t = pc?.label_he ?? s?.name ?? s?.label ?? c.key;
      const slug = courseSlug(c);
      return { path: route.path.replace(':course', slug), vars: { course: slug }, title: { he: t, en: t }, data: c.key };
    });
  },
  render(page, route, ctx) {
    const all = pageCourses(ctx, route);
    const at = all.findIndex((c) => c.key === page.data);
    const c = all[at] as Course;
    const rows = c.rows;
    const st = ctx.stats(rows);
    const ys = yearSpan(rows);
    const sub = `${ctx.statsHtml(rows)}${ys ? `${SEP}${t2(`given ${ys[0]}`, `נמסר ${ys[1]}`)}` : ''}`;
    const rb = rows[0]?.rebbe[0];
    const who = rb ? `<p class="kl-gsub">${ctx.b({ en: 'A maamar of', he: 'מאמר של' })} ${ctx.subjectHtml(rb)}</p>` : '';
    const out = c.piece && onMaamarimSite(ctx, c.piece)
      ? `<p class="kl-links"><a href="/maamarim/m/${maamarKey(c.piece)}/">${ctx.b({ en: 'Every class on this maamar, in the Maamarim collection', he: 'כל השיעורים על המאמר, באוסף המאמרים' })} <span aria-hidden="true">→</span></a></p>`
      : '';
    const ids = ctx.shard(`course-${courseSlug(c)}`, { ids: rows.map((r) => r.id), d: rows.map((r) => r.duration_s ?? 0) });
    const total = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
    const progress = `<div class="kl-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.h)} ${ctx.t('hoursHeard')}</span></div></div>`;
    const order = c.series || c.piece ? `<p class="kl-gsub">${ctx.b({ en: 'In the order of the playlist and its parts.', he: 'לפי סדר רשימת ההשמעה והחלקים.' })}</p>` : '';
    const link = (x: Course | undefined) => (x ? { href: ctx.base + route.path.replace(':course', courseSlug(x)), label: courseName(ctx, x) } : null);
    return `${pageHead(ctx, courseName(ctx, c), sub)}${c.piece ? subjectAids(ctx, c.piece) : ''}${who}${out}${progress}${order}<div data-ms-marks>${ctx.list(rows, { x: rowX })}</div>${prevNext(ctx, link(all[at - 1]), link(all[at + 1]))}`;
  },
};
export default coursepage;
