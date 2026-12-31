/**
 * `site:section`: one chapter's classes by teacher, with its text and study guides above them. A recording that a later one
 * replaced is not here; a line leads to it.
 * path: /chapters/:n/
 */
import type { Subject } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { withAids } from '../../../framework/modules/aids';
import { rowsUnder } from '../../../framework/modules/util';
import { chapterHref, chapters, current, isOriginal, ORIGINAL_ID, teacherSections } from './lib';

const section: ModuleDef = {
  name: 'site:section',
  pages: (route, ctx) => chapters(ctx).map((s) => ({
    path: route.path.replace(':n', String(s.n)), vars: { n: String(s.n) }, crumb: ctx.subjectHtml(s.sid), data: s.sid,
    title: { en: `Shaar HaYichud · ${s.label_en ?? ''}`, he: `שער היחוד · ${s.label_he ?? ''}` },
  })),
  render(page, _route, ctx) {
    const all = chapters(ctx);
    const i = all.findIndex((s) => s.sid === page.data);
    const s = all[i] as Subject;
    const rows = rowsUnder(ctx, current(ctx), s.sid);
    const older = rowsUnder(ctx, ctx.rows, s.sid).some(isOriginal);
    const more = older ? `<p class="sh-note"><a href="${esc(ctx.href('site:more') as string)}#${ORIGINAL_ID}">${bi('Rabbi Walters’s original recording of this chapter', 'ההקלטה המקורית של הרב וואלטערס על הפרק')}</a></p>` : '';
    const nav = (x: Subject | undefined) => (x ? { href: chapterHref(ctx, x), label: ctx.subjectHtml(x.sid) } : null);
    return withAids(ctx, s.sid, `${pageHead(ctx, ctx.subjectHtml(s.sid), ctx.statsHtml(rows))}${teacherSections(ctx, rows)}${more}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`);
  },
};
export default section;
