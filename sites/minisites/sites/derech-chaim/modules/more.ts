/** `site:more`: the classes on no chapter that is here, by year, with a line that says why they are apart. */
import { bi, pageHead, type ModuleDef } from '../../../build/context';
import { chapters, yearSections } from './lib';

const more: ModuleDef = {
  name: 'site:more',
  pages: (route) => (route.title ? [{ path: route.path, vars: {}, title: route.title }] : []),
  render(page, _route, ctx) {
    const here = new Set(chapters(ctx).map((s) => s.sid));
    const rows = ctx.rows.filter((r) => !r.section.some((s) => here.has(s)));
    const note = `<p class="dc-note">${bi('Some of these read chapters after 16, whose text the site doesn’t have yet. The place of the others wasn’t found.',
      'חלק מהשיעורים האלה קוראים בפרקים שאחרי פרק טז, שהטקסט שלהם עדיין אינו באתר. מקומם של האחרים לא נמצא.')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${note}${yearSections(ctx, rows)}`;
  },
};
export default more;
