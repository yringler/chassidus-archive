/**
 * `site:teacher`: one teacher's classes as a course (the framework's: progress, play all), chapter by chapter in the order of the
 * sefer, 200 a page. The recordings that later ones replaced are left out, as everywhere but under More.
 * path: /teachers/:speaker/
 */
import type { RecordingDetail } from '@tlt/data/types';
import { afterPageHead, bi, type ModuleDef } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { bySpeaker, chunkGroups, pagePath, PAGE_SIZE, pageTitle, sortInClass, type Paging } from '../../../framework/modules/util';
import { chapters, current } from './lib';

interface Part { title: string; rows: RecordingDetail[] }

const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    return bySpeaker(current(ctx)).flatMap(([sp, rows]) => {
      const who = sp === null ? undefined : ctx.model.speakers.get(sp);
      if (!who) return [];
      const on = chapters(ctx).map((s): Part => ({ title: ctx.subjectHtml(s.sid), rows: sortInClass(rows.filter((r) => r.section.includes(s.sid))) }));
      const none = sortInClass(rows.filter((r) => !r.section.length));
      const parts = [...on, { title: bi('On no one chapter', 'לא על פרק מסוים'), rows: none }].filter((p) => p.rows.length);
      const all = parts.flatMap((p) => p.rows);
      const path = route.path.replace(':speaker', String(sp));
      const pages = chunkGroups(ctx, parts.map((p, n) => ({ group: { title: p.title, n }, rows: p.rows })), PAGE_SIZE);
      const labels = pages.map((c) => c[0]?.group.title ?? '');
      const title = { en: who.name_en ?? who.name_he, he: who.name_he };
      return pages.map((chunks, i) => ({
        path: pagePath(path, i + 1), vars: { speaker: String(sp) }, title: pageTitle(title, i + 1), crumb: ctx.speakerHtml(sp),
        data: { course: { title: ctx.speakerHtml(sp), parts, all }, chunks, paging: { base: path, page: i + 1, pages: pages.length, labels }, trail: [], unsplit: false },
      }));
    });
  },
  render(page, route, ctx) {
    const { paging, course: c } = page.data as { paging: Paging; course: { all: RecordingDetail[] } };
    const why = paging.pages > 1 && paging.page === 1
      ? `<p class="sh-note" data-paged-why>${bi(`${c.all.length} classes, chapter by chapter, on ${paging.pages} pages.`, `${c.all.length} שיעורים, פרק אחר פרק, ב־${paging.pages} עמודים.`)}</p>` : '';
    return afterPageHead(course.render(page, { ...route, module: 'course', params: {} }, ctx), why);
  },
};
export default teacher;
