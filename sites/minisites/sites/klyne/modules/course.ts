/**
 * `/derech-mitzvosecha/` (any one-course page): the route's rows (`where`); the course is the rows of its
 * playlist (`series`, a `series_id`) in playlist order (`series_pos`), with hours progress, "mark heard" toggles
 * and a link to the newest class (`ytchassidus.upload_date`); a course longer than 24 classes is shown in even
 * runs (util.runSections). The page's other rows (classes on the same sefer in other playlists) follow,
 * under their playlist's name.
 * params: where: expr; series: id; intro?: {he,en}; door?: {label, sub}
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { runSections } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { inCourse, intro, newest, params, partition, partRows, rowX, seriesLabel } from './lib';

const course: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    partition(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'קורס', en: 'Course' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const sid = String(p['series'] ?? '');
    const rows = partRows(ctx, route);
    const main = inCourse(rows.filter((r) => r.series_id === sid));
    if (!main.length) throw new Error(`klyne ${route.path}: no rows in series ${sid}`);
    const rest = inCourse(rows.filter((r) => r.series_id !== sid));
    const ids = ctx.shard(`course-${sid}`, { ids: main.map((r) => r.id), d: main.map((r) => r.duration_s ?? 0) });
    const st = ctx.stats(main);
    const total = main.reduce((a, r) => a + (r.duration_s ?? 0), 0);
    const progress = `<div class="kl-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.h)} ${ctx.t('hoursHeard')}</span></div></div>`;
    const last = newest(main)[0] as RecordingDetail;
    const pos = main.indexOf(last) + 1;
    const latest = `<p class="kl-links"><a href="#r${esc(last.id)}">${ctx.b({ en: `The newest class: number ${pos}`, he: `השיעור האחרון: מספר ${pos}` })} <span aria-hidden="true">↓</span></a></p>`;
    const list = (rs: RecordingDetail[]) => `<div data-ms-marks>${ctx.list(rs, { x: (r) => { const x = rowX(r); const n = String(main.indexOf(r) + 1); return x ? [`${n} · ${x[0]}`, `${n} · ${x[1]}`] : [n, n]; } })}</div>`;
    const body = runSections(ctx, main, (run) => list(run));
    const more = rest.length
      ? `<section class="kl-also"><h2>${ctx.b({ en: 'Also on the sefer, in other playlists', he: 'עוד על הספר, ברשימות השמעה אחרות' })}</h2>${[...new Set(rest.map((r) => r.series_id))].map((s) => `<h3 class="kl-h3">${s ? seriesLabel(ctx, s) : ctx.b({ en: 'Single classes', he: 'שיעורים בודדים' })}</h3>${ctx.list(rest.filter((r) => r.series_id === s), { x: rowX })}`).join('')}</section>`
      : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro(ctx, p)}${progress}${latest}${body}${more}`;
  },
};
export default course;
