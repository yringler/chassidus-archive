/**
 * The sefarim he taught. Without `:work`: the sefarim in the order of `params.works`, each with its
 * courses and hours. With `:work`: that sefer's courses in its own order (volume, mitzva, the
 * hemshech's order, parsha …), under headings when the work's `group` asks for them
 * (`section`: a section of the work such as a volume; `parsha`: the row's `parsha`).
 * params (on the route without :work): works: [{work, key, group?, intro?}]
 */
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { courseItem, courses, hours, params, t2, works, type Course, type WorkConf } from './lib';

interface SeferPage { w: WorkConf }

function groups(cs: Course[]): { key: string; label: Course['group']; items: Course[] }[] {
  const out: { key: string; label: Course['group']; items: Course[] }[] = [];
  for (const c of cs) {
    const k = c.group?.key ?? '';
    let g = out.find((x) => x.key === k);
    if (!g) {
      g = { key: k, label: c.group, items: [] };
      out.push(g);
    }
    g.items.push(c);
  }
  return out;
}

const sefarim: ModuleDef = {
  name: 'site:sefarim',
  pages(route, ctx) {
    if (!route.path.includes(':work')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'ספרים', en: 'Sefarim' } }];
    const all = courses(ctx);
    return works(ctx).filter((w) => all.some((c) => c.work === w.work)).map((w): PageSpec => {
      const s = ctx.subject(w.work);
      const he = s?.label_he ?? w.key;
      return { path: route.path.replace(':work', w.key), vars: { work: w.key }, title: { he, en: s?.label_en ?? he }, data: { w } satisfies SeferPage };
    });
  },
  render(page, route, ctx) {
    const all = courses(ctx);
    if (!route.path.includes(':work')) {
      const items = (params(route)['works'] as WorkConf[]).map((w) => {
        const cs = all.filter((c) => c.work === w.work);
        if (!cs.length) return '';
        const rows = cs.flatMap((c) => c.rows);
        const long = cs.filter((c) => c.rows.length >= 3).length;
        return `<li class="kp-sefer"><a href="${esc(`${ctx.base}/sefarim/${w.key}/`)}"><span class="kp-course-t">${ctx.subjectHtml(w.work)}</span><span class="kp-course-m">${ctx.statsHtml(rows)} · ${t2(`${cs.length} ${cs.length === 1 ? 'course' : 'courses'}${long ? `, ${long} of 3 sessions or more` : ''}`, `${cs.length} ${cs.length === 1 ? 'קורס' : 'קורסים'}${long ? `, ${long} מהם בני 3 שיעורים ומעלה` : ''}`)}</span>${w.intro ? `<span class="kp-why">${ctx.b(w.intro)}</span>` : ''}</a></li>`;
      }).join('');
      const rows = all.filter((c) => c.work).flatMap((c) => c.rows);
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}<p class="kp-intro">${t2('Every maamar, mitzva or sicha he taught is a course here: its sessions in order, on one page.', 'כל מאמר, מצוה או שיחה שלימד הם כאן קורס: שיעוריו כסדרם, בעמוד אחד.')}</p><ol class="kp-sefarim">${items}</ol>`;
    }
    const { w } = page.data as SeferPage;
    const cs = all.filter((c) => c.work === w.work);
    const rows = cs.flatMap((c) => c.rows);
    const gs = groups(cs);
    const intro = w.intro ? `<p class="kp-intro">${ctx.b(w.intro)}</p>` : '';
    if (gs.length === 1 && !gs[0]?.label) {
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}<ol class="kp-courses">${cs.map((c) => courseItem(ctx, c)).join('')}</ol>`;
    }
    const secs: Sec[] = gs.map((g) => {
      const rs = g.items.flatMap((c) => c.rows);
      return { id: `g-${g.key}`, label: g.label ? ctx.b(g.label.label) : '', count: rs.length, hours: hours(rs), body: `<ol class="kp-courses">${g.items.map((c) => courseItem(ctx, c)).join('')}</ol>` };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default sefarim;
