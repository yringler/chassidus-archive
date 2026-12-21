/**
 * One course, `/courses/:series/`: its classes in course order (`Series.r`), each a closed group of
 * its parts, headed by the chapter or maamar it is on (the class's section under the course's
 * work, `Subject.n` or short label) and the class title (`Unit.title`). The course's own row order
 * is the data's (`Series.order`: by section in book order, or by part).
 * Progress over the whole course, prev / next course in the same track.
 */
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { progressHtml } from './courses';
import { byClass, chapterHtml, classTitle, courseHref, courseName, courseNamePlain, courses, hoursOf, langChip, partX, SEP, spanHtml, type Course } from './lib';
import type { RecordingDetail } from '@tlt/data/types';

/** The section of the class under the course's work (a child of the work, or of one of its parts). */
export function classSection(ctx: SiteCtx, work: string | null, rows: RecordingDetail[]): string | null {
  if (!work) return null;
  const w = ctx.subject(work);
  if (!w) return null;
  for (const r of rows) {
    for (const sid of r.section) {
      const s = ctx.subject(sid);
      if (!s || s.parent === null) continue;
      if (s.parent === w.i) {
        // A grouping section (a sefer of the Chumash) is not the place: prefer a child of it.
        const deeper = r.section.find((x) => ctx.subject(x)?.parent === s.i);
        return deeper ?? sid;
      }
    }
  }
  return null;
}

const mod: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    return courses(ctx).map((c) => ({ path: route.path.replace(':series', c.id), vars: { series: c.id }, title: courseNamePlain(ctx, c), data: c.id }));
  },
  render(page, _route, ctx) {
    const all = courses(ctx);
    const c = all.find((x) => x.id === page.data) as Course;
    const cls = byClass(ctx, c.rows);
    // A pass (chasidut.net rows have no classes): its rows by the section each is on, in pass order, parts by `part_no`.
    const passSecs = (): Sec[] => {
      const by = new Map<string, RecordingDetail[]>();
      for (const r of c.rows) {
        const k = r.hemshech?.maamar ? `sec:${r.hemshech.hemshech}:${r.hemshech.maamar}` : (classSection(ctx, c.work, [r]) ?? '');
        by.set(k, [...(by.get(k) ?? []), r]);
      }
      return [...by.entries()].map(([k, rs], i) => {
        const sid = classSection(ctx, c.work, rs);
        const label = sid ? chapterHtml(ctx, sid) : bi('Not tied to one section', 'לא למקום מסוים');
        const sorted = [...rs].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.pass?.pos ?? 0) - (b.pass?.pos ?? 0));
        return { id: `p-${i}-${k ? (ctx.subject(sid ?? '')?.i ?? i) : 'x'}`, label, count: rs.length, hours: hoursOf(rs), body: ctx.list(sorted, { cls: 'ms-list-c' }) };
      });
    };
    const secs: Sec[] = c.pass ? passSecs() : cls.map(({ k, rows }) => {
      const sec = classSection(ctx, c.work, rows);
      const lead = sec ? `<span class="gp-lead">${chapterHtml(ctx, sec)}</span> ` : '';
      return { id: `c-${k.key}`, label: `${lead}${classTitle(ctx, k)}`, count: rows.length, hours: hoursOf(rows), body: ctx.list(rows, { x: (r) => partX(k, r), cls: 'ms-list-c' }) };
    });
    const span = spanHtml(ctx, c.series);
    const sub = `${langChip(ctx, c.lang)} ${span ? `${span}${SEP}` : ''}${c.pass ? '' : `${num(cls.length)} ${ctx.b({ en: 'classes', he: 'שיעורים' })}${SEP}`}${ctx.statsHtml(c.rows)}`;
    const track = all.filter((x) => x.lang === c.lang);
    const i = track.indexOf(c);
    const nav = (x: Course | undefined) => (x ? { href: courseHref(ctx, x), label: courseName(ctx, x) } : null);
    const back = c.lang ? `<p class="gp-links"><a href="${esc(`${ctx.base}/${c.lang}/`)}">${ctx.b(c.lang === 'yi' ? { en: 'All Yiddish courses', he: 'כל הקורסים באידיש' } : { en: 'All Hebrew courses', he: 'כל הקורסים בלשון הקודש' })}</a></p>` : '';
    return `<div class="gp-track" data-l="${c.lang ?? ''}">${pageHead(ctx, courseName(ctx, c), sub)}${back}${progressHtml(ctx, c.id, c.rows.map((r) => r.id))}${sections(ctx, secs, { index: 'auto' })}${prevNext(ctx, nav(track[i - 1]), nav(track[i + 1]))}</div>`;
  },
};
export default mod;
