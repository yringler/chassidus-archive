/**
 * Helpers shared by reb-zushe's site modules (not a module: no route names it).
 *
 * Fields read, never a title or a label's text (AGENTS.md "Data first"):
 * - a course is a `units.json` unit with `min` or more of the selection's rows, in `units[].ord` order, or (2026-12-25) a series of
 *   his own Drive (`src` alperowitz: one folder, one maamar or sefer) with `series_min` or more, in the series' order;
 * - its maamar is the rows' `piece_sid` (`pieces.json`: `label_he`, `owner`, `year`, `ext_url`);
 * - its occasion is the rows' `cal` sids with `cal_role` "occasion", a month dropped when a day of
 *   that month is also there (Subject.parent);
 * - its sefer group is the rows' `rebbe` and the piece's `owner`;
 * - a Samach-Vav row's place in the hemshech is `RecordingDetail.hemshech.maamar`, looked up in
 *   `hemshechim.json`;
 * - a summary (a whole maamar in one class) is `class_kind.kind` `summary` (unified
 *   `recording_facts.class_kind`, method `title` or `hm_event_label`).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Bilingual, type Hemshech, type Piece, type RecordingDetail, type Series, type Subject, type Unit } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { select, type TopSelect } from '../../../build/select';
import type { RouteConfig } from '../../../build/config';
import { hebYear, seriesTitle } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** Classes a unit needs to count as a course (site.json `/courses/:unit/` `min`). */
export function courseMin(ctx: SiteCtx): number {
  const r = ctx.routes.find((x) => x.module === 'site:course');
  const m = r?.params?.['min'];
  return typeof m === 'number' ? m : 8;
}

/** Classes a series of his Drive needs to count as a course (`series_min`). */
export function seriesMin(ctx: SiteCtx): number {
  const m = ctx.routes.find((x) => x.module === 'site:course')?.params?.['series_min'];
  return typeof m === 'number' ? m : 4;
}

/** The rows of a course of his Drive: one folder on one maamar or sefer (a farbrengen in parts is not a course). */
export function driveSeriesRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.rows.filter((r) => r.src === 'alperowitz' && r.series_id !== null && ctx.model.series.get(r.series_id)?.shape !== 'occasion');
}

export interface Course {
  /** A unit's id, or a Drive series' (`d-…`). */
  uid: string;
  unit: Unit | undefined;
  series: Series | undefined;
  /** In the unit's class order (`units[].ord`), or the series'. */
  rows: RecordingDetail[];
  piece: Piece | undefined;
  pieceSid: string | null;
  /** The occasion sid, or null. */
  occ: string | null;
  /** `rebbe` sid of the rows. */
  rebbe: string | null;
  seconds: number;
}

function ordIn(r: RecordingDetail, uid: number): number {
  return r.units.find((u) => u.uid === uid)?.ord ?? 0;
}

/** The occasion sids of a row: `cal` with role "occasion", a month dropped when one of its days is there. */
export function occasionsOf(ctx: SiteCtx, r: RecordingDetail): string[] {
  const cal = r.cal.filter((c) => (r.cal_role[c] ?? 'occasion') === 'occasion');
  const parents = new Set(cal.map((c) => ctx.subject(c)?.parent).filter((p): p is number => p !== null && p !== undefined));
  return cal.filter((c) => {
    const s = ctx.subject(c);
    return !(s && parents.has(s.i));
  });
}

/** Calendar order of an occasion sid: month (Subject.ord of the month), then day; month-less ones last. */
export function calRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  if (!s) return 1e9;
  const parent = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  if (parent) return parent.ord * 100 + s.ord;
  if (s.cal_kind === 'month') return s.ord * 100;
  return 1e6 + s.ord;
}

/** The selection's courses: units with `min` rows or more. */
export function courses(ctx: SiteCtx): Course[] {
  return ctx.cache('rz:courses', () => {
    const min = courseMin(ctx);
    const by = new Map<number, RecordingDetail[]>();
    for (const r of ctx.rows) for (const u of r.units) by.set(u.uid, [...(by.get(u.uid) ?? []), r]);
    const out: Course[] = [];
    for (const [uid, rs] of by) {
      if (rs.length < min) continue;
      const rows = [...rs].sort((a, b) => ordIn(a, uid) - ordIn(b, uid));
      const pieceSid = rows[0]?.piece_sid ?? null;
      const occ = rows[0] ? (occasionsOf(ctx, rows[0])[0] ?? null) : null;
      out.push({
        uid: String(uid),
        unit: ctx.model.units.get(uid),
        series: undefined,
        rows,
        piece: pieceSid ? ctx.model.pieces.get(pieceSid) : undefined,
        pieceSid,
        occ,
        rebbe: rows[0]?.rebbe[0] ?? null,
        seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0),
      });
    }
    const min2 = seriesMin(ctx);
    const bySer = new Map<string, RecordingDetail[]>();
    for (const r of driveSeriesRows(ctx)) bySer.set(r.series_id as string, [...(bySer.get(r.series_id as string) ?? []), r]);
    for (const [id, rs] of bySer) {
      if (rs.length < min2) continue;
      const rows = [...rs].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o);
      const pieces = new Set(rows.map((r) => r.piece_sid));
      const pieceSid = pieces.size === 1 ? (rows[0]?.piece_sid ?? null) : null;
      out.push({
        uid: id, unit: undefined, series: ctx.model.series.get(id), rows,
        piece: pieceSid ? ctx.model.pieces.get(pieceSid) : undefined, pieceSid,
        occ: pieceSid && rows[0] ? (occasionsOf(ctx, rows[0])[0] ?? null) : null,
        rebbe: rows[0]?.rebbe[0] ?? null,
        seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0),
      });
    }
    return out.sort((a, b) => sefRank(ctx, a) - sefRank(ctx, b) || (a.piece?.year ?? 0) - (b.piece?.year ?? 0) || Number(b.unit !== undefined) - Number(a.unit !== undefined) || (a.rows[0]?.o ?? 0) - (b.rows[0]?.o ?? 0));
  });
}

function sefRank(ctx: SiteCtx, c: Course): number {
  return c.rebbe ? (ctx.subject(c.rebbe)?.ord ?? 999) : 999;
}


/** Row ids in a course. */
export function courseIds(ctx: SiteCtx): Set<string> {
  return ctx.cache('rz:courseids', () => new Set(courses(ctx).flatMap((c) => c.rows.map((r) => r.id))));
}

/** The course's page. */
export function courseHref(ctx: SiteCtx, uid: string): string | null {
  return ctx.href('site:course', () => true, { unit: uid });
}

/** An occasion's URL key: `ctx.sectionKey`, the key moadim uses for the same sid (`01-01`, `sefiras-haomer`, `12`). */
export function occKey(ctx: SiteCtx, sid: string): string {
  return ctx.sectionKey(sid);
}

/** The occasion page. */
export function occHref(ctx: SiteCtx, sid: string): string | null {
  return ctx.subject(sid) ? ctx.href('site:occasions', () => true, { cal: occKey(ctx, sid) }) : null;
}

/** A course's name: its maamar's, or of a Drive series the series' own (it has the class year that tells two courses on one maamar apart). */
export function courseName(ctx: SiteCtx, c: Course): string {
  return c.series ? seriesTitle(ctx, c.series) : pieceName(ctx, c.piece, c.unit?.title ?? c.uid);
}

/** The sefer of a course: the piece's owner, else the first sefer of its rows. */
export function courseWork(c: Course): string | null {
  return c.piece?.owner?.startsWith('work:') ? c.piece.owner : (c.rows[0]?.work[0] ?? null);
}

/** Maamar name: `pieces.json` `label_he`, with its year when the label does not already spell it. */
export function pieceName(ctx: SiteCtx, p: Piece | undefined, fallback: string): string {
  if (!p) return `<span dir="auto">${esc(fallback)}</span>`;
  const year = p.year && p.label_year === false ? ` <span class="rz-year" lang="he" dir="rtl">${hebYear(p.year)}</span>` : '';
  return `<span lang="he" dir="rtl">${esc(p.label_he ?? fallback)}</span>${year}`;
}

/** "Rebbe Rashab · Sefer HaMaamarim": the rows' rebbe and the piece's owner (sefer). */
export function seferHtml(ctx: SiteCtx, c: Course): string {
  const parts: string[] = [];
  if (c.rebbe) parts.push(ctx.subjectHtml(c.rebbe));
  const w = courseWork(c);
  if (w) parts.push(ctx.subjectHtml(w));
  return parts.join(SEP);
}

/** Group key of a course on /courses/: rebbe + owner. */
export function seferKey(c: Course): string {
  return `${c.rebbe ?? 'x'}|${courseWork(c) ?? 'x'}`;
}

/** Absolute href of a sister site's page from a pattern (`/maamarim/m/:piece/`). */
export function fill(pattern: unknown, key: string): string | null {
  return typeof pattern === 'string' ? pattern.replace(/:[a-z]+/, encodeURIComponent(key)) : null;
}

/** The maamarim site's key for a piece: the first 10 hex digits of sha256(piece_sid) (maamarim.md). */
export function sha10(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

/**
 * moadim's page of an occasion: a month at `/moadim/month/<key>/`, any other at `/moadim/<key>/` (key: occKey, as moadim builds it).
 * Null when moadim has no page for it: moadim pages an occasion only when its own selection (its site.json `select`,
 * which leaves out chasidut.net for now) holds `occasion_min` recordings of it; read from that file, as reb-sholom-ber does.
 */
export function moadimHref(ctx: SiteCtx, p: Params, sid: string): string | null {
  const s: Subject | undefined = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind !== 'month') {
    const mo = ctx.cache('rz:moadim', () => {
      const f = join(ctx.contentDir, '..', '..', 'moadim', 'site.json');
      if (!existsSync(f)) return null;
      const j = JSON.parse(readFileSync(f, 'utf8')) as { select: TopSelect; occasion_min?: number };
      return { rows: select(ctx.model.rows, j.select, ctx.env), min: j.occasion_min ?? 20 };
    });
    if (mo !== null && ctx.filter(mo.rows, { occasion: sid }).length < mo.min) return null;
  }
  const pat = s.cal_kind === 'month' ? p['moadim_month'] : p['moadim'];
  return fill(pat, occKey(ctx, sid));
}

/** hemshechim.json (empty in a build without it). */
export function hemshechim(ctx: SiteCtx): Hemshech[] {
  return ctx.cache('rz:hemshechim', () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
  });
}

/** A row's place in its hemshech: index (from 0) and the maamar, or null. */
export function hemshechPlace(ctx: SiteCtx, r: RecordingDetail): { h: Hemshech; i: number } | null {
  const hp = r.hemshech;
  if (!hp?.maamar) return null;
  const h = hemshechim(ctx).find((x) => x.key === hp.hemshech);
  const i = h ? h.maamarim.findIndex((m) => m.key === hp.maamar) : -1;
  return h && i >= 0 ? { h, i } : null;
}

/**
 * A course's contents line: maamar name and year, sefer, "N classes · N hours", PDF mark,
 * and progress by hours (the framework's `[data-ms-course]` counter over an id shard), its
 * bar drawn as one tick per class (CSS `--n`).
 */
export function courseCard(ctx: SiteCtx, c: Course, o: { note?: Bilingual; sefer?: boolean } = {}): string {
  const href = courseHref(ctx, c.uid);
  const st = ctx.stats(c.rows);
  const d = c.rows.map((r) => r.duration_s ?? 0);
  const ids = ctx.shard(`course-${c.uid}`, { ids: c.rows.map((r) => r.id), d });
  const name = courseName(ctx, c);
  const pdf = c.unit?.pdf ? ` <span class="rz-pdf" title="PDF">${ctx.b({ en: 'text PDF', he: 'PDF של המאמר' })}</span>` : '';
  const sefer = o.sefer === false ? '' : `<span class="rz-card-sefer">${seferHtml(ctx, c)}</span>`;
  const meta = `<span class="rz-card-meta"><span class="rz-classes">${num(st.n)} ${ctx.b({ en: st.n === 1 ? 'class' : 'classes', he: 'שיעורים' })}</span>${SEP}${num(st.h)} ${ctx.t('hours')}${pdf}</span>`;
  const note = o.note ? `<span class="rz-card-note">${ctx.b(o.note)}</span>` : '';
  const head = `<span class="rz-card-t">${name}</span>${sefer}${meta}${note}`;
  const progress = `<div class="rz-card-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}" style="--n:${st.n}"><progress max="${d.reduce((a, b) => a + b, 0)}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.h)} ${ctx.t('hoursHeard')}</span></div></div>`;
  return `<li class="rz-card">${href ? `<a class="rz-card-a" href="${esc(href)}">${head}</a>` : `<span class="rz-card-a">${head}</span>`}${progress}</li>`;
}

export function cardList(ctx: SiteCtx, cs: Course[], o: { sefer?: boolean } = {}): string {
  return cs.length ? `<ol class="rz-cards">${cs.map((c) => courseCard(ctx, c, o)).join('')}</ol>` : '';
}

/** Occasions of the selection, calendar order: sid → rows. */
export function occasions(ctx: SiteCtx): [string, RecordingDetail[]][] {
  return ctx.cache('rz:occ', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) for (const c of occasionsOf(ctx, r)) m.set(c, [...(m.get(c) ?? []), r]);
    return [...m].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]));
  });
}

/** A site with one teacher: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html
    .split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('')
    .split(` <span class="ms-cell-sp">· ${num(1)} ${ctx.t('speakers')}</span>`).join('');
}

/** Insert `extra` after the page head. */
export function afterHead(html: string, extra: string): string {
  const at = html.indexOf('</header>');
  return at < 0 ? extra + html : html.slice(0, at + 9) + extra + html.slice(at + 9);
}
