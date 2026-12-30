/** `site:more`: Rabbi Walters's "Original Series" (the owner's name for it), and the classes on no one chapter, by teacher. */
import { bi, pageHead, type ModuleDef } from '../../../build/context';
import { sections, sortInClass } from '../../../framework/modules/util';
import { chapters, current, isOriginal, ORIGINAL_ID, teacherSecs } from './lib';

const more: ModuleDef = {
  name: 'site:more',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const here = new Set(chapters(ctx).map((s) => s.sid));
    const rest = current(ctx).filter((r) => !r.section.some((s) => here.has(s)));
    const old = sortInClass(ctx.rows.filter(isOriginal)).sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0));
    const note = `<p class="sh-note">${bi('Classes on the introduction, on other topics, or on a chapter that wasn’t named; then the Original Series, Rabbi Walters’s first recording of chapters 1, 2 and 10.',
      'שיעורים על ההקדמה, על נושאים אחרים או על פרק שלא צוין; ואחריהם הסדרה המקורית, ההקלטה הראשונה של הרב וואלטערס על פרקים א, ב, י.')}</p>`;
    const original = { id: ORIGINAL_ID, label: bi('Original Series', 'הסדרה המקורית'), count: old.length, hours: ctx.stats(old).hours, body: ctx.list(old, { toolbar: false }) };
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml([...rest, ...old]))}${note}${sections(ctx, [...teacherSecs(ctx, rest), ...(old.length ? [original] : [])])}`;
  },
};
export default more;
