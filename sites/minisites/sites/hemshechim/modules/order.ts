/**
 * hemshechim: the maamar order of each hemshech (`hemshechim.json` in the data, hand-made in
 * `unified/data/vocab/hemshechim.json`, draft for owner review) and what the site's modules build
 * from it: the recordings of each maamar and the teachers' courses (a series, a gurari course folder,
 * or a teacher's HM classes that have no series). Not a route module; the site's modules import it.
 *
 * Fields read (nothing here reads a title or a label): `RecordingDetail.hemshech` (which maamar a row
 * is on, placed by the data pipeline; the same maamar as the row's `section` of level `maamar`, team 5),
 * the teacher folder's `teacher.course` (the course a gurari folder belongs to), `Series.lang`,
 * `series_no`, `series_method`, and `series_pos` (a row's place in its series: class, then part).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Hemshech, type HemshechMaamar, type RecordingDetail, type Src } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { SRC_KEY } from '../../../build/layout';
import { orderIn } from '../../../build/derive';

export type Maamar = HemshechMaamar;
export type { Hemshech };

/** A course: one teacher's run through one hemshech. */
export interface Course {
  id: string;
  speaker: number | null;
  /** Bilingual HTML of the course's own label (series, folder), without the teacher. */
  label: string;
  rows: RecordingDetail[];
  seconds: number;
  /** Maamar indexes (into Hemshech.maamarim) the course reaches. */
  reach: Set<number>;
}

export interface Placed {
  h: Hemshech;
  /** Rows of each maamar, in course order; index = maamar index. */
  byMaamar: RecordingDetail[][];
  /** Rows no entry claims. */
  other: RecordingDetail[];
  /** Maamar index of a row id (-1 = other). */
  idx: Map<string, number>;
  courses: Course[];
  rows: RecordingDetail[];
}

export const OTHER_KEY = 'other';
/** Courses with fewer rows get no page of their own (the course route's `min`). */
export const MIN_COURSE = 2;
export function hasPage(c: { rows: unknown[] }): boolean {
  return c.rows.length >= MIN_COURSE;
}

/** The data's hemshech list; empty in a build without it (older builds, the fixture). */
function loadOrder(ctx: SiteCtx): Hemshech[] {
  return ctx.cache('hm:order', () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
  });
}

export function hemshech(ctx: SiteCtx, key: string): Hemshech {
  const h = loadOrder(ctx).find((x) => x.key === key);
  if (h) return h;
  // A build without hemshechim.json: the hemshech with no maamarim (every row under "other").
  const work = key === 'ayin-beis' ? 'work:hemshech_ayin_beis' : 'work:hemshech_samach_vav';
  return { key, work, name: { he: key, en: key }, years: { he: '', en: '' }, maamarim: [] };
}

export function allHemshechim(ctx: SiteCtx): Hemshech[] {
  return loadOrder(ctx);
}

/**
 * Course id of a row: its series, a gurari course folder, or `<src>-<speaker>`: a teacher's classes in one
 * source with no series, and his series that are one HM class each (`Series.series_method` `hm_class`, team 4:
 * HM files a teacher's hemshech course as one category per maamar, and each became a series of its own; the
 * course is the run through the hemshech, so they are one course again: R' Leima Wilhelm's Ayin-Beis, series
 * 30677, is `hm-13`; R' Zalman Gopin's ten Samach-Vav classes `hm-40`).
 */
function courseId(ctx: SiteCtx, r: RecordingDetail): string {
  const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
  if (s && s.series_method !== 'hm_class') {
    const c = s.teacher?.course;
    return c ? `${s.src}:${c.path}` : s.id;
  }
  // 2026-12-26: a row of another source in no series is its source's, not Heichal Menachem's (a channel's video, a Drive's file)
  return r.src === 'otzer' || r.src === 'hm' ? `${r.src === 'otzer' ? 'oz' : 'hm'}-${r.speaker_id ?? 'x'}` : `${r.src}-${r.speaker_id ?? 'x'}`;
}

/** The rows' series when they are all in one (an `hm_class` course of one class: its language label). */
function oneSeries(ctx: SiteCtx, rows: RecordingDetail[]) {
  const ids = new Set(rows.map((r) => r.series_id));
  const id = ids.size === 1 ? [...ids][0] : null;
  return id ? ctx.model.series.get(id) : undefined;
}

export function placed(ctx: SiteCtx, key: string): Placed {
  return ctx.cache(`hm:placed:${key}`, () => {
    const h = hemshech(ctx, key);
    const rows = ctx.rows.filter((r) => r.work.includes(h.work));
    const at = new Map(h.maamarim.map((m, i) => [m.key, i]));
    const idx = new Map<string, number>();
    for (const r of rows) {
      const m = r.hemshech?.hemshech === h.key ? r.hemshech.maamar : null;
      idx.set(r.id, m === null ? -1 : (at.get(m) ?? -1));
    }
    // A gurari course is named by the smallest series id among its folders.
    const courseName = new Map<string, string>();
    for (const r of rows) {
      if (!r.series_id) continue;
      const c = courseId(ctx, r);
      if (c === r.series_id || !c.includes(':')) continue;
      const n = courseName.get(c);
      if (n === undefined || r.series_id < n) courseName.set(c, r.series_id);
    }
    // Course order: rows no maamar claims last; then the maamar (the row's `hemshech`, in the order of
    // hemshechim.json); inside a maamar, two rows of one series by their place there (`series_pos`: the
    // maamar section's `ord`, then the run (class year) where a maamar's parts repeat, then part), else the
    // class (unit) as it comes, its order, part number, ordinal. Since data commit 16110a6 every hemshech
    // maamar has its section and `series_pos` orders repeated runs, so `series_pos` alone gives the same
    // order on today's data (checked: identical output with `series_pos` first); the maamar stays first
    // only so that the comparator is total whatever a series' positions say.
    const sortRows = (a: RecordingDetail, b: RecordingDetail) => {
      const ia = idx.get(a.id) ?? -1;
      const ib = idx.get(b.id) ?? -1;
      if ((ia < 0) !== (ib < 0)) return ia < 0 ? 1 : -1;
      if (ia !== ib) return ia - ib;
      if (a.series_id && a.series_id === b.series_id && a.series_pos !== undefined && b.series_pos !== undefined) return a.series_pos - b.series_pos;
      const ua = a.units[0]?.uid ?? null;
      const ub = b.units[0]?.uid ?? null;
      if (ua !== null && ua === ub) return orderIn(a, ua) - orderIn(b, ub);
      return (a.series_id ?? '').localeCompare(b.series_id ?? '') || (ua ?? 0) - (ub ?? 0) || (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || a.o - b.o;
    };
    const byMaamar: RecordingDetail[][] = h.maamarim.map(() => []);
    const other: RecordingDetail[] = [];
    for (const r of [...rows].sort(sortRows)) {
      const i = idx.get(r.id) ?? -1;
      if (i < 0) other.push(r);
      else (byMaamar[i] as RecordingDetail[]).push(r);
    }
    const cm = new Map<string, Course>();
    for (const r of [...rows].sort(sortRows)) {
      const c0 = courseId(ctx, r);
      const id = courseName.get(c0) ?? c0;
      let c = cm.get(id);
      if (!c) {
        c = { id, speaker: r.speaker_id, label: '', rows: [], seconds: 0, reach: new Set() };
        cm.set(id, c);
      }
      c.rows.push(r);
      c.seconds += r.duration_s ?? 0;
      const i = idx.get(r.id) ?? -1;
      if (i >= 0) c.reach.add(i);
    }
    for (const c of cm.values()) c.label = courseLabel(ctx, c.id, c.rows);
    // Courses: most hours first.
    const courses = [...cm.values()].sort((a, b) => b.seconds - a.seconds);
    return { h, byMaamar, other, idx, courses, rows };
  });
}

const SRC_LABEL: Record<string, { en: string; he: string }> = {
  hm: { en: 'Heichal Menachem classes', he: 'שיעורים מהיכל מנחם' },
  oz: { en: 'Otzer HaChassidus classes', he: 'שיעורים מאוצר החסידות' },
};

/**
 * A course's own label: a teacher course folder's name; a series' language (`Series.lang`), with
 * its number (`series_no`) when it has one; the plain series label when it has neither. A `<src>-<speaker>`
 * course whose rows are all one series is labelled as that series.
 */
function courseLabel(ctx: SiteCtx, id: string, rows: RecordingDetail[]): string {
  const r = rows[0] as RecordingDetail;
  const other = /^([a-z]{3,})-(\d+|x)$/.exec(id)?.[1] as Src | undefined;
  const loose = /^(hm|oz)-/.test(id) || (other !== undefined && other in SRC_KEY);
  const s = loose ? oneSeries(ctx, rows) : r.series_id ? ctx.model.series.get(r.series_id) : undefined;
  if (s?.teacher) return `<span dir="auto">${esc(s.teacher.course?.name ?? s.label)}</span>`;
  if (s) {
    const parts = [s.lang ? ctx.t(s.lang) : '', s.series_no !== null && s.series_no !== undefined ? `#${s.series_no}` : ''].filter(Boolean);
    return parts.length ? parts.join(' ') : `<span dir="auto">${esc(s.label)}</span>`;
  }
  if (other && SRC_KEY[other]) return ctx.t(SRC_KEY[other]);
  const k = id.slice(0, 2);
  return ctx.b(SRC_LABEL[k] ?? (SRC_LABEL['hm'] as { en: string; he: string }));
}

/** Course title: the teacher, then the course label. */
export function courseTitle(ctx: SiteCtx, c: Course): string {
  return `${ctx.speakerHtml(c.speaker)} <span class="hm-course-sub">${c.label}</span>`;
}

export function hoursOf(seconds: number): number {
  return seconds >= 36000 ? Math.round(seconds / 3600) : Math.round(seconds / 360) / 10;
}

/** "117 h" / "117 שעות" with a big number. */
export function hoursHtml(seconds: number): string {
  const h = hoursOf(seconds).toLocaleString('en-US');
  return `<span class="hm-hours"><b>${h}</b> <span class="ui-en">h</span><span class="ui-he" lang="he" dir="rtl">שעות</span></span>`;
}

export function hebYearOf(y: number | null | undefined): string {
  if (!y) return '';
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
  const n = y % 1000;
  let s = (hundreds[Math.floor(n / 100)] ?? '') + (tens[Math.floor((n % 100) / 10)] ?? '') + (ones[n % 10] ?? '');
  s = s.replace('יה', 'טו').replace('יו', 'טז');
  return s.length > 1 ? `${s.slice(0, -1)}״${s.slice(-1)}` : `${s}׳`;
}

/** The maamar's when-line: occasion and year, bilingual. */
export function whenHtml(m: Maamar): string {
  const parts: string[] = [];
  const y = m.year ? `<span class="ui-en">${m.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYearOf(m.year)}</span>` : '';
  if (m.when) parts.push(`<span class="ui-en">${esc(m.when.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(m.when.he)}</span>`);
  if (y) parts.push(y);
  return parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ');
}

/** Hidden heard/current markers: the framework marks `.ms-row[data-id]` elements heard and current. */
export function markers(rows: RecordingDetail[]): string {
  return rows.map((r) => `<i class="ms-row" data-id="${esc(r.id)}" hidden></i>`).join('');
}

/**
 * "Taught 5776–5782": the years the course was given (`class_date.taught_year`, a date a source states;
 * never the `ceiling`), when at least 80% of its rows have one; '' otherwise.
 */
export function taughtHtml(rows: RecordingDetail[]): string {
  const ys = rows.map((r) => r.class_date?.taught_year ?? null).filter((y): y is number => y !== null);
  if (!rows.length || ys.length < rows.length * 0.8) return '';
  const a = Math.min(...ys);
  const z = Math.max(...ys);
  const en = a === z ? String(a) : `${a}–${z}`;
  const he = a === z ? hebYearOf(a) : `${hebYearOf(a)}–${hebYearOf(z)}`;
  return `<span class="hm-taught"><span class="ui-en">Taught ${en}</span><span class="ui-he" lang="he" dir="rtl">נלמד ${he}</span></span>`;
}
