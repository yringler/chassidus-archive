/**
 * reb-shlomo-kaplan's helpers (not a module: no route names it). The site's unit is the course:
 * one maamar, mitzva, kuntres or sicha he taught, its sessions in order. A course is a row of the
 * data's `courses.json` (unified `courses/`, `unified/scripts/courses.py`): its members (`r`), the rule
 * that keyed it (`method`), its top work, `missing_parts` and its rank (`ord`). Each recording names
 * its course in `RecordingDetail.course`. Nothing here reads a title or a label to find structure
 * (docs/minisites/reb-shlomo-kaplan.md "Courses").
 * Rows in no course (the `genre:ideas` talks) are listed by day on /year/.
 * Inside a course the tracks are its series (`series_id`), else its languages (`l`).
 */
import { DATA_FILES, type Bilingual, type Course as DataCourse, type LangCode, type RecordingDetail, type Sid } from '@tlt/data/types';
import { COMPACT_ROWS, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { hebYear, yearNum } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { existsSync, readFileSync } from 'node:fs';
import { join as pjoin } from 'node:path';

export type Row = RecordingDetail;
export type Params = Record<string, unknown>;

export const SPEAKER = 59;
/** The Rebbe as a speaker (his own recordings of a maamar), as the `maamarim` collection counts him. */
export const REBBE = 87;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

/** Bilingual chrome. */
export const t2 = (en: string, he: string): string => `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
/** Data text in its own isolate. */
export const dt = (s: string | null | undefined): string => (s ? `<span dir="auto">${esc(s)}</span>` : '');

export const LANG_T: Record<string, Bilingual> = {
  yi: { en: 'Yiddish', he: 'אידיש' },
  en: { en: 'English', he: 'אנגלית' },
  he: { en: 'Hebrew', he: 'עברית' },
};
export const LANG_ORDER: Record<string, number> = { yi: 0, en: 1, he: 2 };

// --- configuration (site.json, the home route's params) ----------------------------------

export interface WorkConf {
  work: Sid;
  key: string;
  /** Headings inside the sefer's page: a section of the work (volume), the parsha, or none. */
  group?: 'section' | 'parsha' | 'none';
  intro?: Bilingual;
}

/** The `works` list of the `/sefarim/` route: which sefarim, in which order, grouped how. */
export function works(ctx: SiteCtx): WorkConf[] {
  return ctx.cache('k:works', () => {
    const r = ctx.routes.find((x) => x.module === 'site:sefarim' && Array.isArray(x.params?.['works']));
    if (!r) throw new Error('reb-shlomo-kaplan: no site:sefarim route with params.works');
    return r.params?.['works'] as WorkConf[];
  });
}

// --- courses --------------------------------------------------------------------------

export interface Track {
  /** `s<series id>` or `l<lang>`: the anchor `#t-<key>` on the course page. */
  key: string;
  l: LangCode | null;
  series: string | null;
  label: Bilingual;
  rows: Row[];
}

export interface Course {
  /** `courses.json` `id`. */
  id: number;
  /** URL segment under /courses/: `m-<piece slug>` for a maamar, else `c-<id>`. */
  key: string;
  /** `courses.json` `method`: `piece`, `section`, `work_year`, `unit`, `stem` … */
  rule: string;
  rows: Row[];
  tracks: Track[];
  label: Bilingual;
  /** The sefer the course sits under (`courses.json` `work`), null for farbrengens. */
  work: Sid | null;
  farbrengen: boolean;
  /** Heading inside the sefer page, and its order. */
  group: { key: string; label: Bilingual; ord: number } | null;
  /** `courses.json` `missing_parts`: session numbers no recording of the course carries. */
  missing: number[];
  /** `courses.json` `ord`. */
  ord: number;
  /** Hebrew years he taught it (`class_date.taught_year` of its sessions), ascending; empty when none is dated. */
  taught: number[];
}

/** Session order: `part_no` as the data gives it (holes kept), then the catalog order. */
export function sessionSort(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o);
}

/** The deepest of a row's works (a subject whose parent is one of the others): names a `work_year` course. */
function deepestWork(ctx: SiteCtx, r: Row): Sid | null {
  for (const w of r.work) {
    const hasChild = r.work.some((x) => x !== w && parentSid(ctx, x) === w);
    if (!hasChild) return w;
  }
  return null;
}

export function parentSid(ctx: SiteCtx, sid: Sid): Sid | null {
  const s = ctx.subject(sid);
  if (!s || s.parent === null) return null;
  return ctx.model.subjects[s.parent]?.sid ?? null;
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function subjBi(ctx: SiteCtx, sid: Sid): Bilingual {
  const s = ctx.subject(sid);
  const he = s?.label_he ?? s?.label_en ?? sid;
  return { he, en: s?.label_en ?? he };
}

/** The volume of Likkutei Sichos a row is in: its `section` whose parent is the work. */
function sectionUnder(ctx: SiteCtx, r: Row, work: Sid): Sid | null {
  return r.section.find((s) => parentSid(ctx, s) === work) ?? null;
}

/**
 * A course's label: `courses.json` `name`, in English too where the data has an English label for
 * what the course is keyed on (the piece's subject; for `work_year`, the work and the year).
 */
function courseLabel(ctx: SiteCtx, d: DataCourse, first: Row): Bilingual {
  const name = d.name ?? first.id;
  if (d.method === 'piece' && first.piece_sid) {
    const pc = ctx.model.pieces.get(first.piece_sid);
    const s = ctx.subject(first.piece_sid);
    const he = pc?.label_he ?? s?.label_he ?? name;
    return { he, en: s?.label_en ?? he };
  }
  if (d.method === 'work_year') {
    const w = deepestWork(ctx, first);
    if (w) {
      const y = first.year[0] ? yearNum(first.year[0]) : null;
      const base = subjBi(ctx, w);
      return y ? { he: `${base.he} ${hebYear(y)}`, en: `${base.en} ${y}` } : base;
    }
  }
  return { he: name, en: name };
}

function trackOf(r: Row): string {
  return r.series_id ? `s${r.series_id}` : `l${r.l ?? 'x'}`;
}

function trackLabel(ctx: SiteCtx, key: string, rows: Row[], all: Map<string, Row[]>): Bilingual {
  const l = rows[0]?.l ?? null;
  const lang = l ? LANG_T[l] ?? { en: l, he: l } : { en: 'Other', he: 'אחר' };
  const sameLang = [...all.values()].filter((rs) => rs[0]?.l === l).length;
  if (sameLang < 2) return lang;
  const s = key.startsWith('s') ? ctx.model.series.get(key.slice(1)) : undefined;
  if (s?.series_no) return { en: `${lang.en}, series ${s.series_no}`, he: `${lang.he}, סדרה ${s.series_no}` };
  return { en: `${lang.en}, another run`, he: `${lang.he}, סבב נוסף` };
}

/** Parsha sort key: the book's order, then the parsha's (as the `today` module orders them). */
export function parshaOrd(ctx: SiteCtx, sid: Sid): number {
  const s = ctx.subject(sid);
  if (!s) return 1e6;
  const book = s.parent !== null ? ctx.model.subjects[s.parent]?.ord ?? 0 : 0;
  return book * 1000 + s.ord;
}

function groupOf(ctx: SiteCtx, conf: WorkConf | undefined, work: Sid, r: Row): Course['group'] {
  const g = conf?.group ?? 'none';
  if (g === 'parsha') {
    const p = r.parsha[0];
    if (p) return { key: ctx.sectionKey(p), label: subjBi(ctx, p), ord: parshaOrd(ctx, p) };
    return { key: 'other', label: { en: 'Festivals and other days', he: 'מועדים ושאר ימים' }, ord: 1e7 };
  }
  if (g === 'section') {
    const s = sectionUnder(ctx, r, work);
    if (s) return { key: ctx.sectionKey(s), label: subjBi(ctx, s), ord: ctx.subject(s)?.ord ?? 0 };
    return { key: 'other', label: { en: 'Other', he: 'שונות' }, ord: 1e7 };
  }
  return null;
}

/** His rows of `courses.json`. */
function dataCourses(ctx: SiteCtx): DataCourse[] {
  return ctx.cache('k:data-courses', () => {
    const f = pjoin(ctx.model.dir, DATA_FILES.courses);
    if (!existsSync(f)) throw new Error(`reb-shlomo-kaplan: ${DATA_FILES.courses} is missing from the data build`);
    return (JSON.parse(readFileSync(f, 'utf8')) as DataCourse[]).filter((c) => c.speaker_id === SPEAKER);
  });
}

/** Every course, in a fixed order: the sefarim in `params.works` order, then the heading, then the data's `ord`. */
export function courses(ctx: SiteCtx): Course[] {
  return ctx.cache('k:courses', () => {
    const inSel = new Map(ctx.rows.map((r) => [r.o, r]));
    const conf = new Map(works(ctx).map((w) => [w.work, w]));
    const wOrd = new Map(works(ctx).map((w, i) => [w.work, i]));
    const out: Course[] = [];
    const keys = new Set<string>();
    for (const d of dataCourses(ctx)) {
      // `r` holds the non-canonical copies too; the selection is canonical rows.
      const rows = sessionSort(d.r.map((o) => inSel.get(o)).filter((r): r is Row => !!r));
      const first = rows[0];
      if (!first) continue;
      const farbrengen = rows.every((r) => r.genre.includes('genre:farbrengen'));
      const tm = new Map<string, Row[]>();
      for (const r of rows) tm.set(trackOf(r), [...(tm.get(trackOf(r)) ?? []), r]);
      const tracks: Track[] = [...tm.entries()]
        .map(([key, rs]) => ({ key, l: rs[0]?.l ?? null, series: rs[0]?.series_id ?? null, label: trackLabel(ctx, key, rs, tm), rows: rs }))
        .sort((a, b) => (LANG_ORDER[a.l ?? ''] ?? 9) - (LANG_ORDER[b.l ?? ''] ?? 9) || (ctx.model.series.get(a.series ?? '')?.series_no ?? 0) - (ctx.model.series.get(b.series ?? '')?.series_no ?? 0) || a.key.localeCompare(b.key));
      const pieceSlug = d.method === 'piece' && first.piece_sid ? ctx.subject(first.piece_sid)?.slug : undefined;
      const key = pieceSlug ? `m-${slug(pieceSlug)}` : `c-${d.id}`;
      if (keys.has(key)) throw new Error(`reb-shlomo-kaplan: course key ${key} is shared by two courses`);
      keys.add(key);
      const work = d.work;
      out.push({
        id: d.id, key, rule: d.method, rows, tracks, farbrengen, work,
        group: work ? groupOf(ctx, conf.get(work), work, first) : null,
        label: courseLabel(ctx, d, first),
        missing: d.missing_parts ?? [],
        ord: d.ord,
        taught: taughtYears(rows),
      });
    }
    const rank = (c: Course) => [c.work ? wOrd.get(c.work) ?? 99 : 100, c.group?.ord ?? 0, c.ord];
    out.sort((a, b) => {
      const x = rank(a);
      const y = rank(b);
      for (let i = 0; i < x.length; i++) {
        const d = (x[i] ?? 0) - (y[i] ?? 0);
        if (d) return d;
      }
      return 0;
    });
    // Every row but the festival talks is in exactly one course (`RecordingDetail.course`).
    const n = out.reduce((a, c) => a + c.rows.length, 0);
    const want = ctx.rows.filter((r) => r.course).length;
    if (n !== want) throw new Error(`reb-shlomo-kaplan: ${n} rows in courses, ${want} rows name a course`);
    return out;
  });
}

export function courseOf(ctx: SiteCtx): Map<string, Course> {
  return ctx.cache('k:courseOf', () => {
    const m = new Map<string, Course>();
    for (const c of courses(ctx)) for (const r of c.rows) m.set(r.id, c);
    return m;
  });
}

export function courseHref(ctx: SiteCtx, c: Course, track?: Track | null): string {
  return `${ctx.base}/courses/${c.key}/${track && c.tracks.length > 1 ? `#t-${track.key}` : ''}`;
}

export function workConf(ctx: SiteCtx, work: Sid): WorkConf | undefined {
  return works(ctx).find((w) => w.work === work);
}

export function workHref(ctx: SiteCtx, work: Sid): string | null {
  const w = workConf(ctx, work);
  return w ? `${ctx.base}/sefarim/${w.key}/` : null;
}

// --- display --------------------------------------------------------------------------

export function hours(rows: Row[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10;
}

/** "12 sessions · 11.3 hours" */
export function sessions(ctx: SiteCtx, rows: Row[]): string {
  const n = rows.length;
  const h = hours(rows);
  const s = n === 1 ? t2('1 session', 'שיעור 1') : t2(`${num(n)} sessions`, `${num(n)} שיעורים`);
  const hs = h === 1 ? t2('1 hour', 'שעה אחת') : `${num(h)} ${ctx.t('hours')}`;
  return `<span class="ms-stats">${s}${h > 0 ? `${SEP}${hs}` : ''}</span>`;
}

export function langTags(ctx: SiteCtx, rows: Row[]): string {
  const ls = [...new Set(rows.map((r) => r.l).filter((l): l is LangCode => !!l))].sort((a, b) => (LANG_ORDER[a] ?? 9) - (LANG_ORDER[b] ?? 9));
  return ls.map((l) => `<span class="kp-lang kp-lang-${l}">${ctx.b(LANG_T[l])}</span>`).join(' ');
}

/** The Hebrew years some sessions were given (`class_date.taught_year`, a year a source states), ascending. */
export function taughtYears(rows: Row[]): number[] {
  return [...new Set(rows.map((r) => r.class_date?.taught_year).filter((y): y is number => typeof y === 'number'))].sort((a, b) => a - b);
}

/** "Taught 5776" / "Taught 5775–5779" from the sessions' `class_date`; '' when none is dated. */
export function taughtHtml(rows: Row[]): string {
  const ys = taughtYears(rows);
  const a = ys[0];
  const b = ys[ys.length - 1];
  if (a === undefined || b === undefined) return '';
  return `<span class="kp-taught">${a === b ? t2(`Taught ${a}`, `נלמד ${hebYear(a)}`) : t2(`Taught ${a}–${b}`, `נלמד ${hebYear(a)}–${hebYear(b)}`)}</span>`;
}

/** One course as a ruled line in a list: title, sessions and hours, languages. */
export function courseItem(ctx: SiteCtx, c: Course, opts: { rows?: Row[]; track?: Track | null; lang?: boolean; note?: string } = {}): string {
  const rows = opts.rows ?? c.rows;
  const lang = opts.lang !== false ? ` ${langTags(ctx, rows)}` : '';
  const taught = taughtHtml(rows);
  return `<li class="kp-course"><a href="${esc(courseHref(ctx, c, opts.track ?? null))}"><span class="kp-course-t">${ctx.b(c.label)}</span><span class="kp-course-m">${sessions(ctx, rows)}${taught ? `${SEP}${taught}` : ''}${lang}${opts.note ?? ''}</span></a></li>`;
}

/** A row with the session number (`part_no`, as given) in the margin. */
export function sessionRow(ctx: SiteCtx, r: Row): string {
  const html = ctx.row(r);
  const no = r.part_no !== null ? String(r.part_no) : '·';
  return html.replace('<div class="ms-row-main">', `<span class="kp-no" aria-hidden="true">${esc(no)}</span><div class="ms-row-main">`);
}

export function sessionList(ctx: SiteCtx, rows: Row[], opts: { toolbar?: boolean; compact?: boolean } = {}): string {
  if (!rows.length) return '';
  const bar = opts.toolbar !== false && rows.length > 1 && rows.some((r) => r.play)
    ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`
    : '';
  const compact = rows.length > COMPACT_ROWS || opts.compact ? ' ms-list-c' : '';
  return `<div class="ms-listwrap">${bar}<ul class="ms-list kp-sessions${compact}" data-ms-list>${rows.map((r) => sessionRow(ctx, r)).join('')}</ul></div>`;
}

/** The festival talks (`genre:ideas`): in no course, listed by day. */
export function ideas(ctx: SiteCtx): Row[] {
  return ctx.cache('k:ideas', () => ctx.rows.filter((r) => r.genre.includes('genre:ideas')));
}

/** The first `cal:MM-DD` sid of a row. */
export function dayOf(r: Row): Sid | null {
  return r.cal.find((c) => /^cal:\d\d-\d\d$/.test(c)) ?? null;
}

/** The months a row is in (`cal:MM`, or the month of a day sid). */
export function monthsOf(r: Row): string[] {
  const s = new Set<string>();
  for (const c of r.cal) {
    const m = /^cal:(\d\d)(?:-\d\d)?$/.exec(c);
    if (m) s.add(m[1] as string);
  }
  return [...s];
}
