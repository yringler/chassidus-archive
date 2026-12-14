/**
 * The curriculum board: the teacher's courses (`courses.json`) in learning order (the `curriculum`
 * of this route's params; draft, for owner review), in runs of one work under the work's name.
 * Each course has its place in the order, the hours as the big figure, "N classes · N hours", its
 * language, the complete badge and local progress.
 * params:
 *   curriculum: [{course, l?, src?, series?, key, complete?, coverage?, note?, name?}]   (lib.ts `CourseItem`)
 *   intro?: {he,en}
 *   section_links?: {work sid: "/sefarim/…/"}   a link from a work's heading to its sefer page
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byWork, courseBoard, curriculum, params } from './lib';

const rlCourses: ModuleDef = {
  name: 'site:courses',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'סדר הלימוד', en: 'Courses' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const list = curriculum(ctx);
    const rows = list.flatMap((c) => c.rows);
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const links = (p['section_links'] ?? {}) as Record<string, string>;
    const n = `${num(list.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}`;
    const body = byWork(list).map((g) => {
      const st = ctx.stats(g.courses.flatMap((c) => c.rows));
      const more = links[g.work] ? ` <a class="rl-sefer" href="${esc(ctx.base + links[g.work])}">${ctx.b({ en: 'All his classes on it', he: 'כל שיעוריו בו' })} <span class="ry-arr" aria-hidden="true">→</span></a>` : '';
      return `<section class="rl-work"><h2>${ctx.subjectHtml(g.work)} <span class="ry-h-n">${num(st.h)} ${ctx.t('hours')}</span>${more}</h2>${courseBoard(ctx, g.courses)}</section>`;
    }).join('');
    return `${pageHead(ctx, ctx.b(page.title), `${n} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}`)}${intro}${body}`;
  },
};
export default rlCourses;
