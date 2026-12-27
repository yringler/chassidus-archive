/**
 * `site:year`: one year's classes as a course (the framework's: progress, play all): the chapters in the order that year
 * reached them, and each chapter's classes in the order they were given.
 * path: /years/:year/ (`Course.key`)
 */
import type { RecordingDetail, Subject } from '@tlt/data/types';
import { bi, prevNext, type ModuleDef } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { chunkGroups, LIST_MAX } from '../../../framework/modules/util';
import { courseHref, courses, chapters, type Course } from './lib';

interface Part { title: string; rows: RecordingDetail[] }

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    return courses(ctx).map((c) => {
      if (c.rows.length > LIST_MAX / 2) throw new Error(`derech-chaim: ${c.key} has ${c.rows.length} classes, more than a page`);
      // A class or two goes back to the chapter before; each chapter stands once, where the year first reached it.
      const by = new Map<Subject | null, RecordingDetail[]>();
      for (const r of c.rows) {
        const s = chapters(ctx).find((x) => r.section.includes(x.sid)) ?? null;
        by.set(s, [...(by.get(s) ?? []), r]);
      }
      const parts: Part[] = [...by].sort((a, b) => Number(a[0] === null) - Number(b[0] === null))
        .map(([s, rows]) => ({ title: s ? ctx.subjectHtml(s.sid) : bi('On no chapter here', 'בלי פרק'), rows }));
      const path = route.path.replace(':year', c.key);
      const [chunks] = chunkGroups(ctx, parts.map((p, n) => ({ group: { title: p.title, n }, rows: p.rows })), LIST_MAX);
      return {
        path, vars: { year: c.key }, crumb: c.html, title: { en: `Derech Chaim · ${c.name.en}`, he: `דרך חיים · ${c.name.he}` },
        data: { key: c.key, course: { title: c.html, parts, all: parts.flatMap((p) => p.rows) }, chunks: chunks ?? [], paging: { base: path, page: 1, pages: 1, labels: [''] }, trail: [], unsplit: false },
      };
    });
  },
  render(page, route, ctx) {
    const all = courses(ctx);
    const i = all.findIndex((c) => c.key === (page.data as { key: string }).key);
    const nav = (c: Course | undefined) => (c ? { href: courseHref(ctx, c), label: c.html } : null);
    return `${course.render(page, { ...route, module: 'course', params: {} }, ctx)}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default year;
