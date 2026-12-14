/**
 * Occasions: the index (`/occasions/`) of the days and seasons his classes are tagged with
 * (`cal` with role "occasion", lib.occasionsOf), in calendar order; and one page per occasion
 * (`/occasions/:cal/`, the subject slug): its courses first, then the single classes tagged to it.
 * params: intro?: {he,en}; moadim?, moadim_month? (as site:course)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { sortInClass } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { afterHead, cardList, courses, moadimHref, occasions, occHref, occKey, params, SEP } from './lib';

const rzOcc: ModuleDef = {
  name: 'site:occasions',
  pages(route, ctx) {
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'זמנים', en: 'Occasions' } }];
    return occasions(ctx).map(([sid]) => {
      const s = ctx.subject(sid);
      const slug = occKey(ctx, sid);
      const t = { he: s?.label_he ?? slug, en: s?.label_en ?? s?.label_he ?? slug };
      return { path: route.path.replace(':cal', slug), vars: { cal: slug }, title: t, data: sid };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    const intro = p['intro'] ? `<p class="rz-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const cs = courses(ctx);
    if (typeof page.data !== 'string') {
      const occ = occasions(ctx);
      const tagged = new Set(occ.flatMap(([, rs]) => rs));
      const items = occ.map(([sid, rows]) => {
        const href = occHref(ctx, sid);
        const nc = cs.filter((c) => c.occ === sid).length;
        const ncs = nc ? `${SEP}<span class="rz-nc">${num(nc)} ${ctx.b({ en: nc === 1 ? 'course' : 'courses', he: nc === 1 ? 'קורס' : 'קורסים' })}</span>` : '';
        return `<li>${href ? `<a href="${esc(href)}"><span class="rz-occ-t">${ctx.subjectHtml(sid)}</span></a>` : `<span class="rz-occ-t">${ctx.subjectHtml(sid)}</span>`} <span class="ms-n">${ctx.statsHtml(rows)}${ncs}</span></li>`;
      }).join('');
      const untagged = ctx.rows.length - tagged.size;
      const note = untagged > 0 ? `<p class="rz-note">${ctx.b({ en: `${num(untagged)} classes carry no occasion in the data; they are under Courses, One-class maamarim and More.`, he: `ל־${num(untagged)} שיעורים אין זמן בנתונים; הם תחת קורסים, מאמרים בשיעור אחד ועוד.` })}</p>` : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml([...tagged]))}${intro}<ol class="rz-occ-l">${items}</ol>${note}`;
    }
    const sid = page.data;
    const rows = occasions(ctx).find(([s]) => s === sid)?.[1] ?? [];
    const mine = cs.filter((c) => c.occ === sid);
    const inCourse = new Set(mine.flatMap((c) => c.rows));
    const singles = sortInClass(rows.filter((r: RecordingDetail) => !inCourse.has(r)));
    const parts: string[] = [];
    if (mine.length) parts.push(`<section class="rz-sec"><h2>${ctx.b({ en: 'Courses', he: 'קורסים' })} <span class="ms-n">${ctx.statsHtml(mine.flatMap((c) => c.rows))}</span></h2>${cardList(ctx, mine)}</section>`);
    if (singles.length) {
      parts.push(`<section class="rz-sec"><h2>${ctx.b({ en: 'Single classes', he: 'שיעורים בודדים' })} <span class="ms-n">${ctx.statsHtml(singles)}</span></h2>${ctx.list(singles)}</section>`);
    }
    const mo = moadimHref(ctx, p, sid);
    const s = ctx.subject(sid);
    const out = mo ? `<p class="rz-chips rz-out"><a class="rz-chip" href="${esc(mo)}">${ctx.b({ en: `${s?.label_en ?? ''}: every teacher, in Moadim`, he: `${s?.label_he ?? ''}: כל מגידי השיעור, באתר המועדים` })}</a></p>` : '';
    return afterHead(pageHead(ctx, ctx.subjectHtml(sid), ctx.statsHtml(rows)), out) + parts.join('');
  },
};
export default rzOcc;
