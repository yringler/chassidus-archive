/**
 * baruch-wilhelm: what the site's modules share. Not a route module.
 *
 * Everything here reads fields; nothing splits a title or a label (AGENTS.md "Sites never parse text"):
 *   - the four stages come from `Series` (his otzer series: `work`, `series_ord`) and from `series_id`
 *     being null (the talks);
 *   - a class is `units[0].uid` (`units.json`), or the row alone when it is in no unit; its parts are
 *     ordered by `units[].ord`, then `part_no`; its title is `Unit.title`, else the row's title, shown as is;
 *     its source sheet is `Unit.pdf`;
 *   - the source order is the position in `Series.r` (otzer's own order). In the Tanya and Pirkei Avos
 *     series it is chapter and part order; in the two parsha series it is alphabetical by title, so the
 *     parsha pages order parshiyos by the `parsha` facet (`Subject.ord`) and say that the maamarim inside a
 *     parsha are alphabetical;
 *   - chapters are the row's `section` sid under the book's work (`Subject.parent`), parshiyos its `parsha`
 *     sid, the extra cells (Megillas Esther) a configured `section` sid.
 */
import type { Bilingual, RecordingDetail, Series, Unit } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { INDEX_MIN, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

/** Plain bilingual chrome (both spans; CSS shows one). */
export function t2(en: string, he: string): string {
  return bi(en, he);
}

/** Data text in its own isolate. */
export function dt(s: string | null | undefined): string {
  return s ? `<span dir="auto">${esc(s)}</span>` : '';
}

/** The speaker: every row of the selection is his (`select: {"speaker": 1587}`). */
export function speakerId(ctx: SiteCtx): number {
  const sp = (ctx.site.select as Record<string, unknown>)['speaker'];
  if (typeof sp !== 'number') throw new Error('baruch-wilhelm: select.speaker must be a speaker id');
  return sp;
}

/** "715 recordings · 344.1 hours": hours to one decimal (the framework rounds 10 h and more to whole hours). */
export function stats(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const s = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  const h = Math.round(s / 360) / 10;
  const n = rows.length;
  return `<span class="ms-stats">${num(n)} ${n === 1 ? ctx.t('recording') : ctx.t('recordings')}${h > 0 ? `${SEP}${num(h)} ${ctx.t('hours')}` : ''}</span>`;
}

export function hoursOf(rows: RecordingDetail[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10;
}

// --- series and source order ------------------------------------------------------------

/** His otzer series, in `series_ord` order. */
export function mySeries(ctx: SiteCtx): Series[] {
  return ctx.cache('bw:series', () => {
    const sp = speakerId(ctx);
    return [...ctx.model.series.values()].filter((s) => s.speaker_id === sp).sort((a, b) => (a.series_ord ?? 1e9) - (b.series_ord ?? 1e9) || a.id.localeCompare(b.id));
  });
}

/** Position of each ordinal in its series' `r` (otzer's order); rows in no series keep their ordinal. */
export function srcPos(ctx: SiteCtx): Map<number, number> {
  return ctx.cache('bw:pos', () => {
    const m = new Map<number, number>();
    for (const s of mySeries(ctx)) s.r.forEach((o, i) => m.set(o, i));
    return m;
  });
}

export function pos(ctx: SiteCtx, r: RecordingDetail): number {
  return srcPos(ctx).get(r.o) ?? 1e6 + r.o;
}

// --- classes ------------------------------------------------------------------------------

export interface Cls {
  /** `u<uid>` or `r<row id>` (a one-recording class). */
  key: string;
  unit: Unit | null;
  /** `Unit.title`, else the row's own title, as the source gives it. */
  title: string;
  /** Parts in class order. */
  rows: RecordingDetail[];
  pdf: string | null;
  /** Source order of the class: its earliest member in `Series.r`. */
  pos: number;
  /** Rows in no unit that share a maamar, gathered here (`mergeUnjoined`): their order is not known. */
  unjoined?: boolean;
}

function partKey(r: RecordingDetail): number {
  return r.units[0]?.ord ?? r.part_no ?? 0;
}

/** The rows as classes (by `units[0].uid`), each in part order; classes in source order. */
export function classesOf(ctx: SiteCtx, rows: RecordingDetail[]): Cls[] {
  const by = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const u = r.units[0]?.uid;
    const k = u !== undefined ? `u${u}` : `r${r.id}`;
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  const out: Cls[] = [];
  for (const [key, rs] of by) {
    rs.sort((a, b) => partKey(a) - partKey(b) || pos(ctx, a) - pos(ctx, b));
    const uid = rs[0]?.units[0]?.uid;
    const unit = uid !== undefined ? ctx.model.units.get(uid as unknown as number) ?? null : null;
    const first = rs[0] as RecordingDetail;
    out.push({ key, unit, title: unit?.title ?? first.title, rows: rs, pdf: unit?.pdf ?? null, pos: Math.min(...rs.map((r) => pos(ctx, r))) });
  }
  return out.sort((a, b) => a.pos - b.pos);
}

/** Rows that are in no unit but share a maamar (`piece_sid`) with another such row in `cls`: parts the data did not join. */
export function unjoined(cls: Cls[]): Set<string> {
  const by = new Map<string, number>();
  for (const c of cls) if (!c.unit && c.rows[0]?.piece_sid) by.set(c.rows[0].piece_sid, (by.get(c.rows[0].piece_sid) ?? 0) + 1);
  return new Set(cls.filter((c) => !c.unit && c.rows[0]?.piece_sid && (by.get(c.rows[0].piece_sid) ?? 0) > 1).map((c) => c.key));
}

/**
 * The unjoined rows of one maamar (`unjoined`) as one entry, in source order, marked `unjoined`: the
 * data has them as separate one-recording classes with no part number (spec, data gap 4).
 */
export function mergeUnjoined(cls: Cls[]): Cls[] {
  const loose = unjoined(cls);
  const out: Cls[] = [];
  const at = new Map<string, Cls>();
  for (const c of cls) {
    const ps = c.rows[0]?.piece_sid;
    if (!loose.has(c.key) || !ps) {
      out.push(c);
      continue;
    }
    const m = at.get(ps);
    if (m) m.rows.push(...c.rows);
    else {
      const n: Cls = { ...c, key: `j${c.key}`, rows: [...c.rows], pdf: null, unjoined: true };
      at.set(ps, n);
      out.push(n);
    }
  }
  return out;
}

/** "Part 2" / "חלק 2" beside a row of a class of two or more parts. */
export function partX(c: Cls, i: number): [string, string] | null {
  if (c.unjoined) return null;
  // The part's place in its unit (`units[].ord` of `Unit.r.length`), so a class with a part left out (a copy,
  // spec data gap 6) still says "Part 3 of 3"; else its place among the parts shown.
  const total = c.unit?.r.length ?? c.rows.length;
  if (total < 2) return null;
  const no = c.unit ? c.rows[i]?.units[0]?.ord ?? i + 1 : i + 1;
  return [`Part ${no} of ${total}`, `חלק ${no} מתוך ${total}`];
}

/** The class's source sheet, when otzer has one (`Unit.pdf`). */
export function pdfLink(c: Cls): string {
  return c.pdf ? `<a class="bw-pdf" href="${esc(c.pdf)}" rel="noopener" target="_blank"><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6zM14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg> ${t2('Source sheet (PDF)', 'דף מקורות (PDF)')}</a>` : '';
}

/** A class's parts as one playable list (no toolbar: the page's queue plays them in order). */
export function classList(ctx: SiteCtx, c: Cls): string {
  return ctx.list(c.rows, { x: (_r, i) => partX(c, i), toolbar: false, cls: 'bw-parts ms-list-c' });
}

// --- stages ---------------------------------------------------------------------------------

export interface Book { slug: string; work: string; series: Series; rows: RecordingDetail[] }

/** The Tanya books he taught: his series whose `work` is a book of Tanya, in `series_ord` order. */
export function tanyaBooks(ctx: SiteCtx): Book[] {
  return ctx.cache('bw:tanya', () => mySeries(ctx)
    .filter((s) => typeof s.work === 'string' && s.work.startsWith('work:tanya/'))
    .map((s) => ({ slug: (s.work as string).slice('work:tanya/'.length).replace(/_/g, '-'), work: s.work as string, series: s, rows: ctx.rows.filter((r) => r.series_id === s.id) })));
}

/** Rows of series on the given works. */
export function seriesRows(ctx: SiteCtx, works: string[]): RecordingDetail[] {
  const ids = new Set(mySeries(ctx).filter((s) => s.work && works.includes(s.work)).map((s) => s.id));
  return ctx.rows.filter((r) => r.series_id !== null && ids.has(r.series_id));
}

export const PARSHA_WORKS = ['work:torah_or', 'work:likkutei_torah'];
export const AVOS_WORKS = ['work:pirkei_avos'];

/** The talks: his rows in no series. */
export function talkRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('bw:talks', () => ctx.rows.filter((r) => r.series_id === null));
}

/** Work label (Subject). */
export function workName(ctx: SiteCtx, sid: string): Bilingual {
  const s = ctx.subject(sid);
  return { he: s?.label_he ?? sid, en: s?.label_en ?? s?.label_he ?? sid };
}

// --- chapters -----------------------------------------------------------------------------

export interface Chapter { sid: string | null; classes: Cls[]; rows: RecordingDetail[]; pos: number }

/**
 * The rows by chapter: the first `section` sid whose subject's parent is `work`. Chapters in source
 * order (their earliest class); rows with no such section form one group (`sid` null) at the head, since
 * the two of them are introductions with no section in the data (spec, data gap 5).
 */
export function chapters(ctx: SiteCtx, rows: RecordingDetail[], work: string): Chapter[] {
  const w = ctx.subject(work);
  const by = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) {
    const sid = r.section.find((s) => w && ctx.subject(s)?.parent === w.i) ?? null;
    by.set(sid, [...(by.get(sid) ?? []), r]);
  }
  return [...by].map(([sid, rs]) => {
    const classes = classesOf(ctx, rs);
    return { sid, classes, rows: classes.flatMap((c) => c.rows), pos: sid === null ? -1 : Math.min(...classes.map((c) => c.pos)) };
  }).sort((a, b) => a.pos - b.pos);
}

export function chapterLabel(ctx: SiteCtx, sid: string | null): string {
  return sid === null ? t2('Not filed under a chapter', 'לא משויך לפרק') : ctx.subjectHtml(sid);
}

// --- shards and progress ------------------------------------------------------------------

/** A progress bar over `rows` (heard / all), counted by the framework's store. */
export function progressHtml(ctx: SiteCtx, name: string, rows: RecordingDetail[]): string {
  const url = ctx.shard(`bw-${name}`, rows.map((r) => r.id));
  return `<div class="ms-progress bw-progress" data-ms-progress data-ms-ids="${esc(url)}"><progress max="${rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(rows.length)} ${ctx.t('heard')}</span></div>`;
}

/** The next unheard part of a course on one page (`page`: site-relative path). */
export function nextUpHtml(ctx: SiteCtx, name: string, rows: RecordingDetail[], page: string): string {
  const url = ctx.shard(`bw-next-${name}`, { p: [rows.map((r) => r.id)], d: rows.map((r) => r.duration_s ?? 0) });
  return `<p class="ms-nextup" data-ms-next="${esc(url)}" data-ms-base="${esc(ctx.base + page)}" hidden></p>`;
}

/** A course block: progress, next up and Play all over the rows of the page, which it wraps. */
export function courseWrap(ctx: SiteCtx, name: string, rows: RecordingDetail[], page: string, body: string): string {
  const play = rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  return `<div data-ms-queue data-ms-course data-ms-marks>${progressHtml(ctx, name, rows)}${nextUpHtml(ctx, name, rows, page)}${play}${body}</div>`;
}

export function archiveSubjectUrl(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  return s && s.path && (s.total?.recordings ?? s.recordings) > 0 ? `https://${ctx.model.site.sites.archive.host}${s.path}` : null;
}

/**
 * The groups' index as a grid of cells (chapters, maamarim), laid many to a line; only when there are
 * more than INDEX_MIN groups (fewer closed summaries are their own index). Use with
 * `sections(…, { index: 'none' })`.
 */
export function gridIndex(ctx: SiteCtx, secs: (Sec & { short?: string })[], kind: string): string {
  if (secs.length <= INDEX_MIN) return '';
  const items = secs.map((s) => `<li><a href="#${esc(s.id)}">${s.short ?? s.label}</a> <span class="ms-n" data-n="${s.count}">${num(s.count)}</span></li>`).join('');
  return `<nav class="ms-secs bw-secgrid" data-sec-index data-grid="${esc(kind)}" aria-labelledby="secs-h"><h2 id="secs-h" class="ms-secs-h">${ctx.t('onThisPage')}</h2><ol>${items}</ol></nav>`;
}
