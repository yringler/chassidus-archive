/**
 * Helpers shared by reb-fishel's site modules (not a module itself: no route names it).
 *
 * Every row of the selection falls in exactly one **course** (`courseOf`), decided from fields
 * only, never from a title. Second uploads are not here: the data pairs them (`hm_same_name`
 * clusters, tier A) and the selection holds canonical rows only (AGENTS.md "Data first"). The ids it needs (two HM series, two HM
 * category units) are in site.json, on the home route's `params.courses`, so the whole site
 * reads them from one place:
 *
 * | course        | rule (first match wins)                                                          |
 * |---------------|----------------------------------------------------------------------------------|
 * | `tanya`       | `series_id` = courses.tanya_series (HM series 614, Tanya ch. 1–10)               |
 * | `dm`          | `series_id` = courses.dm_series (HM series 19341, Derech Mitzvosecha)            |
 * | `farbrengens` | `genre` has `genre:farbrengen`                                                   |
 * | `weekly`      | `work` has `work:torah_or` or `work:likkutei_torah`, and the row has a `parsha`  |
 * |               | or a `section` (a place in the sefer)                                            |
 * | `folder`      | `piece_sid` is a piece whose `owner` is one of those works, or the row is in the |
 * |               | HM category unit courses.folder_unit (29149, "שיעורים מיוחדים")                   |
 * | `sichos`      | a volume `section` (`Subject.level` `volume`) of `work:likkutei_sichos`, or the  |
 * |               | row is in unit courses.sichos_unit                                               |
 * |               | (56077, HM's "Trending" folder, where Project Likkutei Sichos sits)              |
 * | `maamarim`    | `l` = en and the row is in an HM class (`units`)                                 |
 * | `more`        | everything else                                                                  |
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type PageSpec, type SiteCtx } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import type { RouteConfig } from '../../../build/config';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/util';

export type Params = Record<string, unknown>;
export type Course = 'weekly' | 'folder' | 'farbrengens' | 'tanya' | 'dm' | 'more' | 'maamarim' | 'sichos';

export const TOLT = new Set(['work:torah_or', 'work:likkutei_torah']);
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

/** Bilingual chrome inline (both spans; CSS shows one). */
export function t2(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

interface Conf { tanya_series: string; dm_series: string; folder_unit: number; sichos_unit: number; start_unit?: number }

/** The course ids, from the home route's `params.courses`. */
export function conf(ctx: SiteCtx): Conf {
  return ctx.cache('rf:conf', () => {
    const home = ctx.routes.find((r) => r.path === '/');
    const c = ((home?.params ?? {}) as Params)['courses'] as Partial<Conf> | undefined;
    if (!c || !c.tanya_series || !c.dm_series || typeof c.folder_unit !== 'number' || typeof c.sichos_unit !== 'number')
      throw new Error('reb-fishel: the "/" route needs params.courses {tanya_series, dm_series, folder_unit, sichos_unit}');
    return c as Conf;
  });
}

export function pieceOwner(ctx: SiteCtx, sid: string | null): string | null {
  return sid ? (ctx.model.pieces.get(sid)?.owner ?? null) : null;
}

/** The row's Likkutei Sichos volume sections (`Subject.level` `volume` under `work:likkutei_sichos`). */
export function sichosVolumes(ctx: SiteCtx, r: RecordingDetail): string[] {
  return r.section.filter((s) => {
    const sub = ctx.subject(s);
    return sub !== undefined && sub.level === 'volume' && sub.parent !== null && ctx.model.subjects[sub.parent]?.sid === 'work:likkutei_sichos';
  });
}

export function courseOf(ctx: SiteCtx, r: RecordingDetail): Course {
  const c = conf(ctx);
  if (r.series_id === c.tanya_series) return 'tanya';
  if (r.series_id === c.dm_series) return 'dm';
  if (r.genre.includes('genre:farbrengen')) return 'farbrengens';
  // A TO/LT row with no place in the sefer (its `work` filled from its piece, `fills`) stays in the folder.
  if (r.work.some((w) => TOLT.has(w)) && (r.parsha.length || r.section.length)) return 'weekly';
  const owner = pieceOwner(ctx, r.piece_sid);
  if ((owner && TOLT.has(owner)) || r.units.some((u) => u.uid === c.folder_unit)) return 'folder';
  if (sichosVolumes(ctx, r).length || r.units.some((u) => u.uid === c.sichos_unit)) return 'sichos';
  if (r.l === 'en' && r.units.length) return 'maamarim';
  return 'more';
}

/** The selection's rows of one course, in ordinal order. */
export function rowsOf(ctx: SiteCtx, course: Course): RecordingDetail[] {
  return ctx.cache(`rf:rows:${course}`, () => ctx.rows.filter((r) => courseOf(ctx, r) === course));
}

/** Position of a row in an HM class (its `units[].ord`), else a large number. */
export function ordIn(r: RecordingDetail, uid: number): number {
  return r.units.find((u) => u.uid === uid)?.ord ?? 1e6;
}

/** "12 · 8.5 h" in the ledger's compact form (units drawn by CSS, see theme.css `.rf-n`, `.rf-h`). */
export function nh(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const st = ctx.stats(rows);
  return `<span class="rf-nh"><span class="rf-n${st.n === 1 ? ' rf-n1' : ''}">${num(st.n)}</span>${st.h > 0 ? ` <span class="rf-h">${num(st.h)}</span>` : ''}</span>`;
}

/** A ledger line: a link (or plain label) with its compact count. */
export function ledgerLine(ctx: SiteCtx, label: string, rows: RecordingDetail[], href: string | null, sub?: string): string {
  const inner = `<span class="rf-l-t">${label}</span>${sub ? `<span class="rf-l-sub">${sub}</span>` : ''}${nh(ctx, rows)}`;
  return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
}

/**
 * "Taught 5783, 5785" as a tag: the Hebrew years the rows were given in, from the date a source states
 * (`class_date.taught_year`; never `ceiling`), with "N of M dated" when not every row has one. Empty
 * when no row is dated.
 */
export function taughtTag(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ys = rows.map((r) => r.class_date?.taught_year ?? null).filter((y): y is number => y !== null);
  if (!ys.length) return '';
  const uniq = [...new Set(ys)].sort((a, b) => a - b);
  const part = ys.length < rows.length;
  const en = `Taught ${uniq.join(', ')}${part ? ` · ${num(ys.length)} of ${num(rows.length)} dated` : ''}`;
  const he = `נלמד ${uniq.map(hebYear).join(', ')}${part ? ` · ${num(ys.length)} מתוך ${num(rows.length)} מתוארכים` : ''}`;
  return `<span class="rf-tag">${t2(en, he)}</span>`;
}

/** A short note under a page head. */
export function note(ctx: SiteCtx, b: Bilingual, cls = 'rf-note'): string {
  return `<p class="${cls}">${ctx.b(b)}</p>`;
}

/** Insert `extra` after the page head's `</header>` (or first). */
export function afterHead(html: string, extra: string): string {
  const at = html.indexOf('</header>');
  return at < 0 ? extra + html : html.slice(0, at + 9) + extra + html.slice(at + 9);
}

/**
 * A course page body from the framework `course` renderer (progress, play all, numbered parts,
 * groups per part), for a course this site assembles itself: `parts` in order, each a heading
 * (HTML, or null for one plain list) and its rows in class order.
 */
export function courseBody(ctx: SiteCtx, page: PageSpec, route: RouteConfig, title: string, parts: { title: string | null; rows: RecordingDetail[] }[]): string {
  const all = parts.flatMap((p) => p.rows);
  const data = {
    course: { title, parts, all },
    chunks: parts.map((p, n) => ({ group: { title: p.title, n }, rows: p.rows, cont: false, start: 0 })),
    paging: { base: page.path, page: 1, pages: 1, labels: [] },
    trail: [],
    unsplit: false,
  };
  return course.render({ ...page, data }, { ...route, params: { marks: true } }, ctx);
}
