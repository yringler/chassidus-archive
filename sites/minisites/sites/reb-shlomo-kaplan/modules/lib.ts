/**
 * reb-shlomo-kaplan's helpers (not a module: no route names it). The site's unit is the course:
 * one maamar, mitzva, kuntres or sicha he taught, its sessions in order. A course is a row of the
 * data's `courses.json` (unified `courses/`, `unified/scripts/courses.py`): its members (`r`), the rule
 * that keyed it (`method`), its top work, `missing_parts` and its rank (`ord`). Each recording names
 * its course in `RecordingDetail.course`. Nothing here reads a title or a label to find structure
 * (docs/minisites/reb-shlomo-kaplan.md "Courses").
 * A course sits on the sefer of its `work`; where `courses.json` names none, on the listed sefer all its
 * rows name (`RecordingDetail.work`), else, when its rows are maamarim (`genre`) of no sefer, on the
 * `/sefarim/` entry that takes that genre ("More maamarim").
 * Rows in no course: with no `work` and not such a maamar, they are his talks, listed by day on /year/;
 * with a work, they sit on that sefer's page under "not in a course" (the data has not joined them to
 * one yet). A course of talks (no sefer, not a farbrengen) is listed with the talks.
 * Inside a course the tracks are its series (`series_id`), else its languages (`l`); two tracks of one
 * language are told apart by the years taught (`class_date.taught_year`), else by the source, where
 * those differ. A language with a handful of recordings in a course is one track, whatever its series.
 * A `pass` course (one year's run through a sefer, `courses.json` `method` `pass`) keeps the data's
 * order of its members (`r`, by `pass.pos`).
 */
import { DATA_FILES, type Bilingual, type Course as DataCourse, type LangCode, type RecordingDetail, type Sid } from '@tlt/data/types';
import { COMPACT_ROWS, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { calOrder, hebYear, yearNum } from '../../../framework/modules/util';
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
/** A source's short name, for telling two tracks apart. */
const SRC_T: Record<string, Bilingual> = {
  hm: { en: 'Heichal Menachem', he: 'היכל מנחם' },
  otzer: { en: 'Otzer HaChassidus', he: 'אוצר החסידות' },
  chasidut: { en: 'chasidut.net', he: 'חסידות.נט' },
  ytchassidus: { en: 'YouTube', he: 'יוטיוב' },
};
export const LANG_ORDER: Record<string, number> = { yi: 0, en: 1, he: 2 };

// --- configuration (site.json, the home route's params) ----------------------------------

export interface WorkConf {
  /** The work's sid; for an entry with `genre`, a key of its own that no row carries. */
  work: Sid;
  key: string;
  /** An entry for the rows and courses of this genre that name no work at all. */
  genre?: Sid;
  /** Its name, when it is no work of the data (an entry with `genre`). */
  title?: Bilingual;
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

/** The name of a `/sefarim/` entry: the work's label, or the entry's own `title`. */
export function workLabel(ctx: SiteCtx, work: Sid): Bilingual {
  return workConf(ctx, work)?.title ?? subjBi(ctx, work);
}

/** The same as HTML. */
export function workHtml(ctx: SiteCtx, work: Sid): string {
  const t = workConf(ctx, work)?.title;
  return t ? ctx.b(t) : ctx.subjectHtml(work);
}

/** The `/sefarim/` entry some rows sit on: the first whose work every row names, else the one for their genre when none names a work. */
export function workOfRows(ws: WorkConf[], rows: Row[]): Sid | null {
  const w = ws.find((x) => !x.genre && rows.every((r) => r.work.includes(x.work)));
  if (w) return w.work;
  if (rows.some((r) => r.work.length)) return null;
  return ws.find((x) => x.genre && rows.every((r) => r.genre.includes(x.genre as Sid)))?.work ?? null;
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
  /** `courses.json` `subject`: the piece, section or work the course is keyed on; null for the other rules. */
  subject: Sid | null;
  rows: Row[];
  tracks: Track[];
  label: Bilingual;
  /** The sefer the course sits under (`courses.json` `work`, else `workOfRows`), null for farbrengens and courses of talks. */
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

/**
 * A track's session order. When two of its sessions carry one number, the track holds more than one
 * text (his English playlist on two maamarim of 5666, each numbered from 1): then the playlist's own
 * order (`series_pos`) keeps each text together. Otherwise by number.
 */
export function trackSort(rows: Row[]): Row[] {
  const nos = rows.map((r) => r.part_no).filter((n) => n !== null);
  const sr = rows[0]?.series_id;
  if (new Set(nos).size === nos.length || !sr || rows.some((r) => r.series_id !== sr || typeof r.series_pos !== 'number')) return rows;
  return [...rows].sort((a, b) => (a.series_pos ?? 0) - (b.series_pos ?? 0) || a.o - b.o);
}

/** Session order: `part_no` as the data gives it (holes kept), then the catalog order. */
export function sessionSort(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o);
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
 * A course's label: `courses.json` `name`, and `name_en` where the data has an English label for what
 * the course is keyed on (unified `courses.py` `course_names`: `subject_label`, `work_year_label`). A
 * `work_year` course's Hebrew is its work (`subject`) and its year (`year`) in Hebrew numerals, as the
 * year is written elsewhere on the site; when all of it is one series that is a course of its own
 * (`Series.shape`), it is that series' name, which says more than the sefer and the year do. A
 * farbrengen on no day of the calendar has only its year for a name in the data, so it says what it is.
 */
function courseLabel(ctx: SiteCtx, d: DataCourse, rows: Row[]): Bilingual {
  const first = rows[0] as Row;
  const name = d.name ?? first.id;
  if (d.method === 'work_year') {
    const s = rows.every((r) => r.series_id && r.series_id === first.series_id) ? ctx.model.series.get(first.series_id as string) : undefined;
    if (s?.shape === 'course' && s.name) return { he: s.name, en: s.name };
  }
  if (d.method === 'event' && !rows.some(dayOf)) {
    const y = yearSpan(taughtYears(rows));
    if (y) return { en: `Farbrengen, ${y[0]}`, he: `התוועדות, ${y[1]}` };
  }
  const en = d.name_en ?? name;
  if (d.method === 'work_year' && d.subject) {
    const y = d.year ? yearNum(d.year) : null;
    const he = subjBi(ctx, d.subject).he;
    return { he: y ? `${he} ${hebYear(y)}` : he, en };
  }
  return { he: name, en };
}

/** A language with this many recordings of a course, or fewer, is one track. */
const ONE_TRACK_MAX = 4;

/**
 * The tracks of a course: its series, else its language; in a pass (one run already), and for a
 * language with only a few recordings of the course, the language alone. A series in two languages is
 * a track in each.
 */
export function trackRows(rows: Row[], pass = false): Map<string, Row[]> {
  const nOf = (l: LangCode | null) => rows.filter((r) => r.l === l).length;
  const langsOf = new Map<string, Set<LangCode | null>>();
  for (const r of rows) if (r.series_id) langsOf.set(r.series_id, (langsOf.get(r.series_id) ?? new Set()).add(r.l));
  const out = new Map<string, Row[]>();
  for (const r of rows) {
    const mixed = (langsOf.get(r.series_id ?? '')?.size ?? 0) > 1;
    const k = r.series_id && !pass && nOf(r.l) > ONE_TRACK_MAX ? `s${r.series_id}${mixed ? `-${r.l ?? 'x'}` : ''}` : `l${r.l ?? 'x'}`;
    out.set(k, [...(out.get(k) ?? []), r]);
  }
  for (const [k, rs] of out) out.set(k, trackSort(rs));
  return out;
}

/** "5779" / "5775–5779" and its Hebrew, or null when no session is dated. */
export function yearSpan(ys: number[]): [string, string] | null {
  const a = ys[0];
  const b = ys[ys.length - 1];
  if (a === undefined || b === undefined) return null;
  return a === b ? [String(a), hebYear(a)] : [`${a}–${b}`, `${hebYear(a)}–${hebYear(b)}`];
}

/**
 * A track's label: its language; when the course has two or more tracks in that language, the years
 * they were taught (`class_date.taught_year`) where those tell the tracks apart ("Yiddish, 5779"),
 * else the series number, else the source ("Yiddish, 5782, chasidut.net"), else "another run".
 */
export function trackLabel(ctx: SiteCtx, key: string, rows: Row[], all: Map<string, Row[]>): Bilingual {
  const l = rows[0]?.l ?? null;
  const lang = l ? LANG_T[l] ?? { en: l, he: l } : { en: 'Other', he: 'אחר' };
  const same = [...all.values()].filter((rs) => rs[0]?.l === l);
  if (same.length < 2) return lang;
  // The years taught name this track when no other track of the language was taught in the same years.
  const y = yearSpan(taughtYears(rows));
  if (y && same.filter((rs) => yearSpan(taughtYears(rs))?.[0] === y[0]).length === 1) return { en: `${lang.en}, ${y[0]}`, he: `${lang.he}, ${y[1]}` };
  const s = key.startsWith('s') ? ctx.model.series.get(rows[0]?.series_id ?? '') : undefined;
  if (s?.series_no) return { en: `${lang.en}, series ${s.series_no}`, he: `${lang.he}, סדרה ${s.series_no}` };
  const src = SRC_T[rows[0]?.src ?? ''];
  const srcs = same.map((rs) => rs[0]?.src);
  if (src && new Set(srcs).size > 1 && srcs.filter((x) => x === rows[0]?.src).length === 1) return { en: `${lang.en}${y ? `, ${y[0]}` : ''}, ${src.en}`, he: `${lang.he}${y ? `, ${y[1]}` : ''}, ${src.he}` };
  return { en: `${lang.en}, another run`, he: `${lang.he}, סבב נוסף` };
}

/** Parsha sort key: the book's order, then the parsha's (as the `today` module orders them). */
export function parshaOrd(ctx: SiteCtx, sid: Sid): number {
  const s = ctx.subject(sid);
  if (!s) return 1e6;
  const book = s.parent !== null ? ctx.model.subjects[s.parent]?.ord ?? 0 : 0;
  return book * 1000 + s.ord;
}

/** The heading a pass course sits under on its sefer's page, before the other headings. */
const PASS_GROUP: Bilingual = { en: 'Through the sefer in one year', he: 'הספר כסדרו בשנה אחת' };

function groupOf(ctx: SiteCtx, conf: WorkConf | undefined, work: Sid, r: Row, method: string): Course['group'] {
  const g = conf?.group ?? 'none';
  if (method === 'pass' && g !== 'none') return { key: 'pass', label: PASS_GROUP, ord: -1 };
  if (g === 'parsha') {
    const p = r.parsha[0];
    if (p) return { key: ctx.sectionKey(p), label: subjBi(ctx, p), ord: parshaOrd(ctx, p) };
    if (r.cal.length) return { key: 'other', label: { en: 'Festivals and other days', he: 'מועדים ושאר ימים' }, ord: 1e7 };
    return { key: 'none', label: { en: 'Parsha not given', he: 'ללא ציון פרשה' }, ord: 2e7 };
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
      const members = d.r.map((o) => inSel.get(o)).filter((r): r is Row => !!r);
      const rows = d.method === 'pass' ? members : sessionSort(members);
      const first = rows[0];
      if (!first) continue;
      const farbrengen = rows.every((r) => r.genre.includes('genre:farbrengen'));
      const tm = trackRows(rows, d.method === 'pass');
      const tracks: Track[] = [...tm.entries()]
        .map(([key, rs]) => ({ key, l: rs[0]?.l ?? null, series: rs[0]?.series_id ?? null, label: trackLabel(ctx, key, rs, tm), rows: rs }))
        .sort((a, b) => (LANG_ORDER[a.l ?? ''] ?? 9) - (LANG_ORDER[b.l ?? ''] ?? 9) || (taughtYears(a.rows)[0] ?? 1e5) - (taughtYears(b.rows)[0] ?? 1e5) || (ctx.model.series.get(a.series ?? '')?.series_no ?? 0) - (ctx.model.series.get(b.series ?? '')?.series_no ?? 0) || a.key.localeCompare(b.key));
      const pieceSlug = d.method === 'piece' && d.subject ? ctx.subject(d.subject)?.slug : undefined;
      const key = pieceSlug ? `m-${slug(pieceSlug)}` : `c-${d.id}`;
      if (keys.has(key)) throw new Error(`reb-shlomo-kaplan: course key ${key} is shared by two courses`);
      keys.add(key);
      const work = d.work ?? (farbrengen ? null : workOfRows(works(ctx), rows));
      out.push({
        id: d.id, key, rule: d.method, subject: d.subject ?? null, rows: tracks.length === 1 ? tracks[0]?.rows ?? rows : rows, tracks, farbrengen, work,
        group: work ? groupOf(ctx, conf.get(work), work, first, d.method) : null,
        label: courseLabel(ctx, d, rows),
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
    // Every course that is not a farbrengen sits on a sefer page, or is a course of talks (its rows name no work).
    const lost = out.filter((c) => !c.farbrengen && (c.work ? !conf.has(c.work) : c.rows.some((r) => r.work.length)));
    if (lost.length) throw new Error(`reb-shlomo-kaplan: courses on no sefer page (add the work to /sefarim/ params.works): ${lost.map((c) => `${c.key} ${c.work}`).join(', ')}`);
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

/** His single talks: rows in no course (`course` null) and on no sefer (no `work`, and no entry for their genre). Listed by day on /year/. */
export function talks(ctx: SiteCtx): Row[] {
  return ctx.cache('k:talks', () => ctx.rows.filter((r) => !r.course && !r.work.length && !workOfRows(works(ctx), [r])));
}

/** His talks in several sessions: courses that are on no sefer and are not farbrengens. Listed with the talks. */
export function talkCourses(ctx: SiteCtx): Course[] {
  return courses(ctx).filter((c) => !c.farbrengen && !c.work);
}

/**
 * Rows of a sefer the data has not put in a course (`course` null, `work` set), by the sefer of
 * `params.works` they belong to (the first listed that the row's `work` names). The build fails on
 * a row whose works are all unlisted: it would be on no page.
 */
export function loose(ctx: SiteCtx): Map<Sid, Row[]> {
  return ctx.cache('k:loose', () => {
    const ws = works(ctx);
    const out = new Map<Sid, Row[]>();
    const lost: string[] = [];
    for (const r of ctx.rows) {
      if (r.course) continue;
      const w = workOfRows(ws, [r]);
      if (!w && !r.work.length) continue; // a talk
      if (!w) {
        lost.push(`${r.id} ${r.work.join(' ')}`);
        continue;
      }
      out.set(w, [...(out.get(w) ?? []), r]);
    }
    if (lost.length) throw new Error(`reb-shlomo-kaplan: rows in no course and on no listed sefer: ${lost.join(', ')}`);
    for (const [w, rs] of out) out.set(w, [...rs].sort((a, b) => sectionOrd(ctx, a, w) - sectionOrd(ctx, b, w) || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o));
    return out;
  });
}

function sectionOrd(ctx: SiteCtx, r: Row, work: Sid): number {
  const s = sectionUnder(ctx, r, work);
  return s ? ctx.subject(s)?.ord ?? 0 : 1e7;
}

/**
 * The rows of a sefer that are in no course, under a heading that says so; by the work's section
 * (a chapter, a parsha) where the rows carry one. '' when there are none.
 */
export function looseHtml(ctx: SiteCtx, work: Sid, rows: Row[], opts: { heading?: boolean; id?: string } = {}): string {
  if (!rows.length) return '';
  const bySec = new Map<string, { sid: Sid | null; rows: Row[] }>();
  for (const r of rows) {
    const s = sectionUnder(ctx, r, work);
    const k = s ?? '';
    const g = bySec.get(k) ?? { sid: s, rows: [] };
    g.rows.push(r);
    bySec.set(k, g);
  }
  const groups = [...bySec.values()];
  const body = groups.length > 1 || groups[0]?.sid
    ? groups.map((g) => `<h3 class="kp-day">${g.sid ? ctx.subjectHtml(g.sid) : t2('No chapter given', 'ללא פרק')} <span class="kp-h-n">${ctx.statsHtml(g.rows)}</span></h3>${sessionList(ctx, g.rows, { toolbar: false })}`).join('')
    : sessionList(ctx, rows);
  const note = `<p class="kp-intro">${t2(
    `${rows.length === 1 ? 'This class is' : `These ${num(rows.length)} classes are`} on this sefer, but the data does not join ${rows.length === 1 ? 'it' : 'them'} to a course yet.`,
    `${rows.length === 1 ? 'שיעור זה' : `${num(rows.length)} שיעורים אלה`} על ספר זה, אך הנתונים עוד אינם משייכים ${rows.length === 1 ? 'אותו' : 'אותם'} לקורס.`,
  )}</p>`;
  return `<section class="kp-loose" id="${esc(opts.id ?? 'loose')}">${opts.heading === false ? '' : `<h2>${t2('Not in a course', 'שלא בתוך קורס')} <span class="kp-h-n">${ctx.statsHtml(rows)}</span></h2>`}${note}${body}</section>`;
}

/**
 * A farbrengen's occasion: the first day (`cal:MM-DD`) its first session carries. For a chasidut.net
 * farbrengen that is the day of its `event` key; for an HM one, the day of its `occasion` (or the
 * first of the two days a two-day occasion names).
 */
export function farbDay(c: Course): Sid | null {
  for (const r of c.rows) {
    const d = dayOf(r);
    if (d) return d;
  }
  return null;
}

/** The year a farbrengen was held (`class_date.taught_year` of its sessions), or null. */
export function farbYear(c: Course): number | null {
  return taughtYears(c.rows)[0] ?? null;
}

/** The farbrengens in calendar order of their occasion, then by year. */
export function farbrengens(ctx: SiteCtx): Course[] {
  return ctx.cache('k:farb', () => courses(ctx).filter((c) => c.farbrengen).sort((a, b) => {
    const da = farbDay(a);
    const db = farbDay(b);
    return (da ? calOrder(da) : 1e7) - (db ? calOrder(db) : 1e7) || (farbYear(a) ?? 1e5) - (farbYear(b) ?? 1e5) || a.ord - b.ord;
  }));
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
