/**
 * Helpers shared by reb-meilich's site modules (not a module itself: no route names it).
 * Everything here reads fields: `piece_sid`, `units[]` (uid, ord), `series_id` (+ `Series.series_no`),
 * `section`, `hemshech`, `hm_event`, `src`, `duration_s`. No title or label is split or parsed.
 */
import type { Bilingual, RecordingDetail, Src } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { orderIn } from '../../../build/derive';
import { hebYear } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function t2(en: string, he: string): string {
  return bi(en, he);
}

/** "12 shiurim · 8.5 hours" (the collection's own words for a class). */
export function shiurim(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const st = ctx.stats(rows);
  const n = st.n === 1 ? t2('shiur', 'שיעור') : t2('shiurim', 'שיעורים');
  return `<span class="ms-stats">${num(st.n)} ${n}${st.h > 0 ? `${SEP}${num(st.h)} ${ctx.t('hours')}` : ''}</span>`;
}

export function seconds(rows: RecordingDetail[]): number {
  return rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
}

export function srcName(ctx: SiteCtx, src: Src): string {
  return src === 'hm' ? ctx.t('srcHm') : src === 'otzer' ? ctx.t('srcOtzer') : esc(src);
}

/** The subject's parent sid (`Subject.parent`), or null. */
export function parentSid(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  return s && s.parent !== null ? ctx.model.subjects[s.parent]?.sid ?? null : null;
}

// --- pieces -------------------------------------------------------------------------------------

/** The selection's rows per piece (`piece_sid`), in ordinal order. */
export function pieceRows(ctx: SiteCtx): Map<string, RecordingDetail[]> {
  return ctx.cache('rm:pieceRows', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.piece_sid) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    return m;
  });
}

/** URL key of a maamar page: the piece subject's slug (`Subject.slug`). */
export function pieceKey(ctx: SiteCtx, sid: string): string {
  return (ctx.subject(sid)?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

export function pieceHref(ctx: SiteCtx, sid: string): string | null {
  return ctx.href('site:piece', () => true, { piece: pieceKey(ctx, sid) });
}

export function pieceLabel(ctx: SiteCtx, sid: string): string {
  const pc = ctx.model.pieces.get(sid);
  const s = ctx.subject(sid);
  return pc?.label_he ?? s?.label_he ?? s?.label_en ?? sid;
}

/** The maamar's name and year (`Piece.label_he`, `Piece.year`) as HTML. */
/** The piece's year, unless its label already carries it (`Piece.label_year`). */
function shownYear(ctx: SiteCtx, sid: string): number | null {
  const pc = ctx.model.pieces.get(sid);
  return pc?.label_year === true ? null : pc?.year ?? null;
}

export function pieceTitleHtml(ctx: SiteCtx, sid: string): string {
  const y = shownYear(ctx, sid);
  return `<span class="rm-m-t" dir="auto">${esc(pieceLabel(ctx, sid))}</span>${y ? ` <span class="rm-year" lang="he" dir="rtl">${hebYear(y)}</span>` : ''}`;
}

export function pieceTitle(ctx: SiteCtx, sid: string): Bilingual {
  const y = shownYear(ctx, sid);
  const t = pieceLabel(ctx, sid);
  return { he: y ? `${t} ${hebYear(y)}` : t, en: y ? `${t} (${y})` : t };
}

// --- runs: one maamar as he gave it, class by class --------------------------------------------

export interface Run {
  /** `u<uid>`, or `loose-<src>` for the rows in no class of two or more. */
  key: string;
  src: Src;
  uid: number | null;
  rows: RecordingDetail[];
  seconds: number;
}

/**
 * A maamar's rows as runs: each class (`units[]`, a row of units.json) is a run in its own order
 * (`UnitRef.ord`). A row filed in two classes (HM files many items under two categories) goes to
 * the larger class, ties to the lower uid, so it is listed once. Rows in no class of two or more
 * form one loose run per source, in `part_no` order. HM runs come first, then otzer; within a
 * source, by first ordinal.
 *
 * The data does not say which HM run and which otzer run hold the same shiurim (their tier B/C
 * matches are not accepted, docs/minisites/reb-meilich.md "Data gaps" 1), so both are listed,
 * each under its source.
 */
export function runs(rows: RecordingDetail[]): Run[] {
  const mem = new Map<number, RecordingDetail[]>();
  for (const r of rows) for (const u of r.units) mem.set(u.uid, [...(mem.get(u.uid) ?? []), r]);
  const order = [...mem.keys()].sort((a, b) => (mem.get(b)?.length ?? 0) - (mem.get(a)?.length ?? 0) || a - b);
  const taken = new Set<string>();
  const out: Run[] = [];
  for (const uid of order) {
    const rs = (mem.get(uid) ?? []).filter((r) => !taken.has(r.id));
    if (!rs.length) continue;
    for (const r of rs) taken.add(r.id);
    rs.sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || a.o - b.o);
    out.push({ key: `u${uid}`, src: rs[0]?.src ?? 'hm', uid, rows: rs, seconds: seconds(rs) });
  }
  const loose = new Map<Src, RecordingDetail[]>();
  for (const r of rows) if (!taken.has(r.id)) loose.set(r.src, [...(loose.get(r.src) ?? []), r]);
  for (const [src, rs] of loose) {
    rs.sort((a, b) => (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || a.o - b.o);
    out.push({ key: `loose-${src}`, src, uid: null, rows: rs, seconds: seconds(rs) });
  }
  const srcRank = (s: Src) => (s === 'hm' ? 0 : s === 'otzer' ? 1 : 2);
  const first = (x: Run) => Math.min(...x.rows.map((r) => r.o));
  return out.sort((a, b) => srcRank(a.src) - srcRank(b.src) || (a.uid === null ? 1 : 0) - (b.uid === null ? 1 : 0) || first(a) - first(b));
}

/**
 * A run's own name, from fields only: an HM series with a number (`Series.series_no`) is
 * "Series N"; an otzer class shows its class title (`Unit.title`, which carries "מסלול אחרת" on a
 * second run); loose rows are "single shiurim". Null when the source title would only repeat the
 * maamar's name (HM classes are named after the maamar).
 */
export function runName(ctx: SiteCtx, run: Run, all: Run[] = [run]): string | null {
  if (run.uid === null) return run.rows.length === 1 ? t2('A single shiur', 'שיעור בודד') : t2('Single shiurim', 'שיעורים בודדים');
  if (run.src === 'hm') {
    // A class every row of the run is in that is an HM series with a number (`Series.series_no`).
    const first = run.rows[0] as RecordingDetail;
    for (const u of first.units) {
      if (!run.rows.every((r) => r.units.some((x) => x.uid === u.uid))) continue;
      const s = ctx.model.series.get(String(u.uid));
      if (s?.series_no != null) return t2(`Series ${s.series_no}`, `סדרה ${s.series_no}`);
    }
  }
  if (run.src === 'otzer') {
    const u = ctx.model.units.get(run.uid);
    if (u) return `<span dir="auto">${esc(u.title)}</span>`;
  }
  // Two classes of one source that the data names alike: numbered in the order shown.
  const same = all.filter((x) => x.src === run.src && x.uid !== null);
  if (same.length > 1) {
    const i = same.indexOf(run) + 1;
    return t2(`Run ${i}`, `מהלך ${i}`);
  }
  return null;
}

/** "Heichal Menachem · Series 2" */
export function runLabel(ctx: SiteCtx, run: Run, all: Run[] = [run]): string {
  const name = runName(ctx, run, all);
  return `<span class="rm-src rm-src-${esc(run.src)}">${srcName(ctx, run.src)}</span>${name ? `${SEP}<span class="rm-run-n">${name}</span>` : ''}`;
}

/**
 * One run as a block: heading, an hours-heard bar over its rows (the framework's
 * `[data-ms-course]` counter, `data-ms-hours`), "play all", and the rows in order; the queue
 * spans the run (`data-ms-queue`), so a row plays on into the next shiur.
 */
export function runBlock(ctx: SiteCtx, run: Run, opts: { id?: string; heading?: string; level?: 2 | 3; bare?: boolean } = {}): string {
  const lv = opts.level ?? 2;
  const head = opts.heading ?? runLabel(ctx, run);
  const total = run.seconds;
  const progress = `<div class="ms-progress rm-bar" data-ms-progress data-ms-hours><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(total))} ${ctx.t('hoursHeard')}</span></div>`;
  const list = ctx.list(run.rows, { cls: 'rm-gloss' });
  const h = opts.bare ? '' : `<h${lv} class="rm-run-h">${head} <span class="rm-run-st">${shiurim(ctx, run.rows)}</span></h${lv}>`;
  return `<section class="rm-run" data-ms-course data-ms-queue${opts.id ? ` id="${esc(opts.id)}"` : ''}>${h}${progress}${list}</section>`;
}

/** The note every page with two sources' copies carries (data gap 1). */
export function twoCopiesNote(ctx: SiteCtx): string {
  return `<p class="rm-note">${t2(
    'Many of his courses are held twice, once in Heichal Menachem and once in Otzer HaChassidus. The data does not yet pair the two copies, so both are listed, each under its archive; they are probably the same shiurim.',
    'רבים מהקורסים שלו שמורים פעמיים, בהיכל מנחם ובאוצר החסידות. הנתונים עוד אינם מצמידים את שני העותקים, ולכן שניהם מופיעים, כל אחד תחת הארכיון שלו; כנראה אלה אותם שיעורים.',
  )}</p>`;
}

/** The route whose `where` covers the row first (the door it belongs to), for breadcrumbs. */
export function doorOf(ctx: SiteCtx, r: RecordingDetail): RouteConfig | undefined {
  return ctx.routes.find((x) => !x.path.includes(':') && x.path !== '/' && x.params?.['door'] === true && ctx.filter([r], x.params?.['where']).length === 1);
}
