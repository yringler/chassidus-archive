/**
 * reb-yoel's home: the framework `home` (hero, continue listening, doors, shelves) with the
 * long courses after the doors (reb-yoel.md: "five doors; continue; the long courses").
 * params: those of `home`, and
 *   courses?: { title: {he,en}, min_hours?: 10, complete?: [id…], limit?: 8, href?: "/courses/" }
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { courseBoard, longCourses, oneTeacher, params } from './lib';

interface CoursesP { title?: Bilingual; min_hours?: number; complete?: string[]; limit?: number; href?: string; where?: unknown }

const ryHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    // Hero: Reb Yoel's archive-wide total (Speaker.total); this collection is all of it.
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const c = params(route)['courses'] as CoursesP | undefined;
    if (!c) return html;
    const all = longCourses(ctx, c.min_hours ?? 10, (c.complete ?? []).map(String), c.where);
    const shown = all.slice(0, c.limit ?? 8);
    if (!shown.length) return html;
    const more = c.href && all.length > shown.length ? ` <a class="ms-more" href="${esc(ctx.base + c.href)}">${ctx.t('all')} (${all.length}) <span class="ry-arr" aria-hidden="true">→</span></a>` : '';
    const block = `<section class="ry-home-courses"><h2>${ctx.b(c.title ?? { he: 'הקורסים הארוכים', en: 'The long courses' })}${more}</h2>${courseBoard(ctx, shown)}</section>`;
    // After the doors (or at the end when there are none).
    const at = html.indexOf('</nav>', html.indexOf('class="ms-doors"'));
    return html.includes('class="ms-doors"') && at >= 0 ? html.slice(0, at + 6) + block + html.slice(at + 6) : html + block;
  },
};
export default ryHome;
