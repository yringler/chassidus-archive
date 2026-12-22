/**
 * `/maamarim/rebbe/`: the Rebbe's maamarim he taught that are in no volume of Sefer HaMaamarim or Melukat here, by the year
 * each was said (`year`): a group per year, and in it a heading per maamar. A maamar's classes are a playlist all of whose
 * rows are of one year; in a playlist of many maamarim (the parshiyos and the year) they are a course of the data
 * (`RecordingDetail.course`) with two or more classes here, and what is left are single classes, listed after them.
 * The heading is the maamar's ד"ה (`pieces.json` `label_he`) where its rows share a `piece_sid`, else the playlist's name,
 * else the course's (`courses.json`).
 * params: door, others? (as `site:book`), intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear, secId, sections, yearNum, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { othersLink } from '../../reb-yoel/modules/maamarim';
import { doorRows, resolved } from './doors';
import { courseIdOf, courseKey, courseName, params, placeTag, taughtTag } from './lib';

interface M { label: string | null; piece: string | null; rows: RecordingDetail[] }

const listOrder = (a: RecordingDetail, b: RecordingDetail) => (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o;

/** One year's classes by maamar, longest first; the single classes together at the end. */
function maamarimOf(ctx: SiteCtx, rows: RecordingDetail[], courses: Set<string>): M[] {
  const m = new Map<string, RecordingDetail[]>();
  const own = (r: RecordingDetail) => !!r.series_id && courses.has(r.series_id);
  const inCourse = (r: RecordingDetail) => !!r.course && rows.filter((x) => !own(x) && x.course?.id === r.course?.id).length > 1;
  for (const r of rows) {
    const k = own(r) ? (r.series_id as string) : inCourse(r) ? (courseKey(r) as string) : '';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length).map(([id, rs]) => {
    const cid = courseIdOf(id);
    const first = rs[0]?.piece_sid ?? null;
    const piece = id && first && rs.every((r) => r.piece_sid === first) ? first : null;
    const label = piece ? (ctx.model.pieces.get(piece)?.label_he ?? null) : cid !== null ? courseName(ctx, cid) : id ? (ctx.model.series.get(id)?.name ?? null) : null;
    return { label, piece, rows: [...rs].sort(cid !== null ? (a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || listOrder(a, b) : listOrder) };
  });
}

const rebbe: ModuleDef = {
  name: 'site:rebbe',
  pages: (route, ctx) => [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }],
  render(page, route0, ctx) {
    const route = resolved(ctx, route0);
    const p = params(route);
    const rows = doorRows(ctx, 'rebbe');
    const years = new Map<string, Set<string>>();
    const size = new Map<string, number>();
    for (const r of rows) if (r.series_id) {
      years.set(r.series_id, (years.get(r.series_id) ?? new Set()).add(r.year[0] as string));
      size.set(r.series_id, (size.get(r.series_id) ?? 0) + 1);
    }
    const courses = new Set([...years].filter(([id, ys]) => ys.size === 1 && (size.get(id) ?? 0) > 1).map(([id]) => id));
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) by.set(r.year[0] as string, [...(by.get(r.year[0] as string) ?? []), r]);
    const x = (r: RecordingDetail): [string, string] | null => {
      const parts = [placeTag(ctx, [r]), taughtTag(r)].filter((t): t is [string, string] => t !== null);
      return parts.length ? [parts.map((t) => t[0]).join(' · '), parts.map((t) => t[1]).join(' · ')] : null;
    };
    const secs: Sec[] = [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([y, rs]) => {
      const ms = maamarimOf(ctx, rs, courses);
      const n = yearNum(y);
      const named = ms.filter((m) => m.label);
      const body = ms.map((m) => {
        const oth = m.piece ? othersLink(ctx, p, m.piece) : '';
        const single = ctx.b({ en: 'Single classes', he: 'שיעורים בודדים' });
        const head = m.label ? `<h3 class="fk-sub"><span class="fk-dh" dir="auto">${esc(m.label)}</span> <span class="ms-n">${num(m.rows.length)}</span>${oth ? ` ${oth}` : ''}</h3>` : named.length ? `<h3 class="fk-sub">${single} <span class="ms-n">${num(m.rows.length)}</span></h3>` : '';
        return `${head}${ctx.list(m.rows, { x, toolbar: false })}`;
      }).join('');
      const only = named.length === 1 && ms.length === 1 ? ` <span class="ms-q" dir="auto">${esc(named[0]?.label ?? '')}</span>` : '';
      return { id: secId('y-', y.slice(5)), label: `${n ? ctx.b({ en: String(n), he: hebYear(n) }) : ctx.subjectHtml(y)}${only}`, count: rs.length, hours: ctx.stats(rs).h, body };
    });
    const intro = p['intro'] ? `<p class="fk-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}<div data-ms-queue>${sections(ctx, secs, { closed: true })}</div>`;
  },
};
export default rebbe;
