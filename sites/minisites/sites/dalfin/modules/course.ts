/**
 * `/class/:course/`: one course in the order he taught it (lib.inOrder), playable through, with hours progress and "mark heard";
 * the maamar's page in the maamarim collection where the whole course is on one maamar; the courses before and after
 * it on the path. Over 24 classes: closed runs.
 */
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { onMaamarimSite, runSections } from '../../../framework/modules/util';
import { courseHref, courseName, courses, courseText, list, maamarKey, progress, SEP, span, type Course } from './lib';

const mod: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const trail = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: `${ctx.base}/class/`, label: ctx.b({ en: 'The daily class', he: 'השיעור היומי' }) }];
    return courses(ctx).map((c) => ({ path: route.path.replace(':course', c.id), vars: { course: c.id }, title: { he: courseText(c), en: courseText(c) }, data: c.id, trail }));
  },
  render(page, _route, ctx) {
    const all = courses(ctx);
    const at = all.findIndex((c) => c.id === page.data);
    const c = all[at] as Course;
    const tanya = c.rows.every((r) => r.work.includes('work:tanya'));
    const links = [
      c.author ? `<span>${ctx.b({ en: 'Text by', he: 'מאת' })} ${ctx.subjectHtml(c.author)}</span>` : '',
      c.piece && onMaamarimSite(ctx, c.piece) ? `<a href="/maamarim/m/${maamarKey(c.piece)}/">${ctx.b({ en: 'This maamar with every teacher', he: 'המאמר הזה עם כל מגידי השיעור' })} <span aria-hidden="true">→</span></a>` : '',
      tanya ? `<a href="${ctx.base}/tanya/">${ctx.b({ en: 'His Tanya classes by chapter', he: 'שיעורי התניא שלו לפי פרקים' })} <span aria-hidden="true">→</span></a>` : '',
    ].filter((x) => x).join(SEP);
    const link = (x: Course | undefined, ctx2: SiteCtx) => (x ? { href: courseHref(ctx2, x), label: courseName(x) } : null);
    const body = runSections(ctx, c.rows, (rs) => list(ctx, rs), { openFirst: true });
    return `${pageHead(ctx, courseName(c), `${ctx.statsHtml(c.rows)}${SEP}${span(ctx, c.rows)}`)}${links ? `<p class="df-links">${links}</p>` : ''}<div data-ms-queue data-ms-course data-ms-marks>${progress(ctx, `course-${c.id}`, c.rows)}<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>${body}</div>${prevNext(ctx, link(all[at - 1], ctx), link(all[at + 1], ctx))}`;
  },
};
export default mod;
