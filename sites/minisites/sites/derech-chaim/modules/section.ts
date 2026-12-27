/**
 * `site:section`: one chapter's classes, by the year they were given in, with the chapter's text above them. The framework's
 * `section` groups by teacher first, and here nearly every class is one teacher's.
 * path: /chapters/:n/ (`keyOf`)
 */
import type { Subject } from '@tlt/data/types';
import { pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { withAids } from '../../../framework/modules/aids';
import { rowsUnder } from '../../../framework/modules/util';
import { chapterHref, chapters, keyOf, yearSections } from './lib';

const section: ModuleDef = {
  name: 'site:section',
  pages: (route, ctx) => chapters(ctx).map((s) => ({
    path: route.path.replace(':n', keyOf(s)), vars: { n: keyOf(s) }, crumb: ctx.subjectHtml(s.sid), data: s.sid,
    title: { en: `Derech Chaim · ${s.label_en ?? ''}`, he: `דרך חיים · ${s.label_he ?? ''}` },
  })),
  render(page, _route, ctx) {
    const all = chapters(ctx);
    const i = all.findIndex((s) => s.sid === page.data);
    const s = all[i] as Subject;
    const rows = rowsUnder(ctx, ctx.rows, s.sid);
    const nav = (x: Subject | undefined) => (x ? { href: chapterHref(ctx, x), label: ctx.subjectHtml(x.sid) } : null);
    return withAids(ctx, s.sid, `${pageHead(ctx, ctx.subjectHtml(s.sid), ctx.statsHtml(rows))}${yearSections(ctx, rows)}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`);
  },
};
export default section;
