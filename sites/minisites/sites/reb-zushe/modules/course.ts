/**
 * One course: the framework `course` with `by: "unit"` (classes in `units[].ord` order, progress,
 * next-up, marks), titled with the maamar (`pieces.json`), and a line of links under the title:
 * the maamar's text PDF (`Unit.pdf`), the text online (`Piece.ext_url`), its occasion and sefer
 * here, and the same maamar on the maamarim site and the occasion on moadim.
 * A series of his Drive is a course too (lib.ts), at the same address with its series id. It has no PDF.
 * params: those of `course` (`by` must be "unit"), and
 *   maamarim?: "/maamarim/m/:piece/"   the maamarim site's maamar page (key: sha10 of the piece sid)
 *   moadim?: "/moadim/:occ/", moadim_month?: "/moadim/month/:month/"
 */
import type { PageSpec } from '../../../build/context';
import { esc, type ModuleDef } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { others, pageTitle } from '../../../framework/modules/util';
import { seferId } from './courses';
import { afterHead, courseName, courses, fill, moadimHref, occHref, params, seferHtml, seriesMin, sha10 } from './lib';

interface CourseData { title: string }

const rzCourse: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = params(route);
    if (p['by'] !== 'unit') throw new Error('site:course: params.by must be "unit"');
    const keep = new Map(courses(ctx).map((c) => [c.uid, c]));
    // his Drive's series, by the same framework module, at the same address
    const drive = course.pages({ ...route, path: route.path.replace(':unit', ':series'), params: { ...p, by: 'series', min: seriesMin(ctx), where: { src: 'alperowitz' } } }, ctx)
      .map((pg) => ({ ...pg, vars: { unit: pg.vars['series'] ?? '' } }));
    const out: PageSpec[] = [];
    for (const pg of [...course.pages(route, ctx), ...drive]) {
      const c = keep.get(pg.vars['unit'] ?? '');
      if (!c) continue;
      const d = pg.data as { course: CourseData; paging: { page: number } };
      d.course.title = courseName(ctx, c);
      const plain = c.series?.name ?? c.piece?.label_he ?? c.unit?.title ?? c.uid;
      out.push({ ...pg, title: pageTitle({ he: plain, en: plain }, d.paging.page), crumb: d.course.title });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const html = course.render(page, route, ctx);
    const c = courses(ctx).find((x) => x.uid === page.vars['unit']);
    if (!c) return html;
    const links: string[] = [];
    const a = (href: string, label: string, cls = '') => `<a class="rz-chip${cls}" href="${esc(href)}">${label}</a>`;
    if (c.unit?.pdf) links.push(a(c.unit.pdf, ctx.b({ en: 'The maamar’s text (PDF)', he: 'המאמר (PDF)' }), ' rz-chip-pdf'));
    if (c.piece?.ext_url) links.push(a(c.piece.ext_url, ctx.b({ en: 'Read it online', he: 'המאמר ברשת' })));
    if (c.occ) {
      const h = occHref(ctx, c.occ);
      if (h) links.push(a(h, ctx.subjectHtml(c.occ)));
    }
    const all = ctx.href('site:courses');
    if (all) links.push(a(`${all}#${seferId(c)}`, seferHtml(ctx, c)));
    const out: string[] = [];
    if (c.pieceSid) {
      const o = others(ctx, c.piece?.speakers ?? []);
      const h = fill(p['maamarim'], sha10(c.pieceSid));
      if (h) out.push(a(h, o.rebbe || o.n > 0 ? ctx.b({ en: `This maamar from ${o.text.en}`, he: `המאמר אצל ${o.text.he}` }) : ctx.b({ en: 'This maamar in Maamarim', he: 'המאמר באתר המאמרים' })));
    }
    if (c.occ) {
      const h = moadimHref(ctx, p, c.occ);
      if (h) out.push(a(h, ctx.b({ en: `${ctx.subject(c.occ)?.label_en ?? ''} in Moadim`, he: `${ctx.subject(c.occ)?.label_he ?? ''} באתר המועדים` })));
    }
    const line = `<p class="rz-chips">${links.join(' ')}</p>${out.length ? `<p class="rz-chips rz-out">${out.join(' ')}</p>` : ''}`;
    return afterHead(html, line);
  },
};
export default rzCourse;
