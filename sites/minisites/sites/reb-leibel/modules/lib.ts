/**
 * Helpers shared by reb-leibel's site modules (not a module itself: no route names it).
 * Copied from reb-yoel's lib (seriesLabel, findRoute, oneTeacher) and extended with the
 * curriculum: the courses of the data (`courses.json`, `RecordingDetail.course`) in the learning
 * order the `/courses/` route's params give. Nothing here names the teacher, and nothing reads a
 * title or a label to find structure: a course's rows are the rows that name it in `course`
 * (narrowed by `l`, `src` or `series_id` where the data's course holds more than one language or
 * source), played in their series' order (`Series.r`), named by the data's work and the series' own
 * class segment (`Series.segments`).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join as pjoin } from 'node:path';
import { DATA_FILES, type Bilingual, type Course as DataCourse, type RecordingDetail, type Series, type SeriesSegment } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { hebYear } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export function strList(p: Params, k: string): string[] {
  const v = p[k];
  return Array.isArray(v) ? v.map(String) : [];
}

export interface SeriesLabel {
  /** HTML: data parts in isolates, the "Series N" token as chrome in both languages. */
  html: string;
  /** Plain text for <title>. */
  plain: Bilingual;
  /** Language of the series (`Series.lang`: the HM library or the otzer classes' language). */
  lang: 'he' | 'yi' | 'en' | null;
}

const LANG_EN = { he: 'Hebrew', yi: 'Yiddish', en: 'English' } as const;
const LANG_HE = { he: 'לשון הקודש', yi: 'אידיש', en: 'אנגלית' } as const;

/**
 * A series label for display (reb-yoel.md "Data needs"), from the series' typed path
 * (`Series.segments`). HM: the category above the teacher's and those under it, with the
 * `Series #n` category as "Series n" (`series_no`, `series_note`); the library root and the
 * teacher's own category are dropped. otzer: the sefer and the language.
 */
export function seriesLabel(ctx: SiteCtx, s: Series): SeriesLabel {
  return ctx.cache(`ry:serlabel:${s.id}`, () => {
    const lang: SeriesLabel['lang'] = s.lang ?? null;
    const workHe = s.work ? (ctx.subject(s.work)?.label_he ?? null) : null;
    const workEn = s.work ? (ctx.subject(s.work)?.label_en ?? null) : null;
    const segs = s.segments ?? [];
    let keep: SeriesSegment[] = [];
    if (segs.length) {
      const at = segs.findIndex((x) => x.seg === 'speaker');
      keep = at > 0 ? [segs[at - 1] as SeriesSegment, ...segs.slice(at + 1)] : segs.slice(-2);
      keep = keep.filter((x) => x !== segs[0] && x.seg !== 'speaker');
    }
    // The sefer's name leads unless a kept category is a work (it names the sefer).
    const lead = workHe && !keep.some((x) => x.seg === 'work') ? workHe : null;
    const htmlParts: string[] = [];
    const he: string[] = [];
    const en: string[] = [];
    if (lead) {
      htmlParts.push(ctx.subjectHtml(s.work as string));
      he.push(lead);
      en.push(workEn ?? lead);
    }
    if (s.src === 'otzer' && lang) {
      htmlParts.push(ctx.t(lang));
      he.push(LANG_HE[lang]);
      en.push(LANG_EN[lang]);
    }
    for (const x of keep) {
      if (x.seg === 'series' && s.series_no != null) {
        const n = s.series_no;
        const rest = s.series_note ?? '';
        htmlParts.push(`${bi(`Series ${n}`, `סדרה ${n}`)}${rest ? ` <span dir="auto">${esc(rest)}</span>` : ''}`);
        he.push(`סדרה ${n}${rest ? ` ${rest}` : ''}`);
        en.push(`Series ${n}${rest ? ` ${rest}` : ''}`);
      } else {
        htmlParts.push(`<span dir="auto">${esc(x.label)}</span>`);
        he.push(x.label);
        en.push(x.label);
      }
    }
    if (!htmlParts.length) {
      htmlParts.push(`<span dir="auto">${esc(s.label)}</span>`);
      he.push(s.label);
      en.push(s.label);
    }
    const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
    return { html: htmlParts.join(sep), plain: { he: he.join(' · '), en: en.join(' · ') }, lang };
  });
}

/** The site-relative route whose module and params match, for links between site modules. */
export function findRoute(ctx: SiteCtx, module: string, pred: (p: Params) => boolean = () => true): RouteConfig | undefined {
  return ctx.routes.find((r) => r.module === module && pred((r.params ?? {}) as Params));
}

/** One course of the curriculum, as written in the `/courses/` route's `curriculum` param. */
export interface CourseItem {
  /** A course of the data (`courses.json` `id`). */
  course: number;
  /**
   * Narrowing, where the data's course is wider than one course of study (it joins every language
   * and source of a text: unified/docs/classes-courses.md): only rows with this `l`, `src` or
   * `series_id`. The narrowed rows must be exactly one series' rows of the selection.
   */
  l?: string;
  src?: string;
  series?: string;
  /** URL key under /courses/. */
  key: string;
  /** A complete cycle of the work (shown with the badge). */
  complete?: boolean;
  /** A work whose numbered sections the course page shows as a tick bar (the framework course's `coverage`). */
  coverage?: string;
  /** A short hand-written line under the title (draft, for owner review). */
  note?: Bilingual;
  /** A hand-written name in place of the class's own, where that only repeats the work (draft). */
  name?: Bilingual;
}

export interface Course {
  item: CourseItem;
  key: string;
  /** Position in the curriculum, from 1. */
  n: number;
  /** The data's top work of the course (`courses.json` `work`). */
  work: string;
  /** The series the rows are (`series_id`): the course page plays in its order. */
  series: string;
  rows: RecordingDetail[];
  seconds: number;
  /** Bilingual HTML title: the work, then the class's own name. */
  html: string;
  /** The class's own name alone (the work's name when it has none), for a board under the work's heading. */
  short: string;
  plain: Bilingual;
  lang: 'he' | 'yi' | 'en' | null;
}

/** The `curriculum` param of the site's `site:courses` route. */
export function curriculumItems(ctx: SiteCtx): CourseItem[] {
  const r = findRoute(ctx, 'site:courses');
  const v = r?.params?.['curriculum'];
  if (!Array.isArray(v)) throw new Error('reb-leibel: the site:courses route needs params.curriculum');
  return v as CourseItem[];
}

/** The data's courses (`courses.json`) by id. */
function dataCourses(ctx: SiteCtx): Map<number, DataCourse> {
  return ctx.cache('rl:data-courses', () => {
    const f = pjoin(ctx.model.dir, DATA_FILES.courses);
    if (!existsSync(f)) throw new Error(`reb-leibel: ${DATA_FILES.courses} is missing from the data build`);
    return new Map((JSON.parse(readFileSync(f, 'utf8')) as DataCourse[]).map((c) => [c.id, c]));
  });
}

const LANG_OF: Record<string, 'he' | 'yi' | 'en'> = { yi: 'yi', en: 'en', he: 'he' };
/** Series segments that are the class's own name (not the library, the work or the teacher). */
const OWN_SEG = new Set(['title', 'section', 'piece']);

/** The curriculum's courses with their rows (the selection's canonical rows), in order. */
export function curriculum(ctx: SiteCtx): Course[] {
  return ctx.cache('rl:curriculum', () => {
    const out: Course[] = [];
    for (const item of curriculumItems(ctx)) {
      const d = dataCourses(ctx).get(item.course);
      if (!d || !d.work) throw new Error(`reb-leibel: curriculum course ${item.course} is not a course with a work in courses.json`);
      const picked = ctx.rows.filter((r) => r.course?.id === item.course && (!item.l || r.l === item.l) && (!item.src || r.src === item.src) && (!item.series || r.series_id === item.series));
      const ser = [...new Set(picked.map((r) => r.series_id))];
      const sid = ser[0];
      if (ser.length !== 1 || !sid) throw new Error(`reb-leibel: curriculum course ${item.key} is in ${ser.length} series (${ser.join(', ')}); narrow it by l, src or series`);
      const s = ctx.model.series.get(sid);
      if (!s) throw new Error(`reb-leibel: series ${sid} is not in series.json`);
      const all = ctx.rows.filter((r) => r.series_id === sid);
      if (all.length !== picked.length) throw new Error(`reb-leibel: curriculum course ${item.key} has ${picked.length} rows, its series ${sid} ${all.length}`);
      const at = new Map(s.r.map((o, i) => [o, i]));
      const rows = picked.sort((a, b) => (at.get(a.o) ?? 0) - (at.get(b.o) ?? 0));
      const ls = new Set(rows.map((r) => r.l));
      const lang: Course['lang'] = s.lang ?? (ls.size === 1 ? LANG_OF[[...ls][0] as string] ?? null : null);
      const seg = s.segments?.[s.segments.length - 1];
      const own = seg && OWN_SEG.has(seg.seg) ? seg.label : null;
      const w = ctx.subject(d.work);
      const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
      const nameHtml = item.name ? ctx.b(item.name) : own ? `<span dir="auto">${esc(own)}</span>` : null;
      const short = nameHtml ?? ctx.subjectHtml(d.work);
      const html = nameHtml ? `${ctx.subjectHtml(d.work)}${sep}${nameHtml}` : short;
      const wEn = w?.label_en ?? w?.label_he ?? d.work;
      const wHe = w?.label_he ?? d.work;
      const nEn = item.name?.en ?? own;
      const nHe = item.name?.he ?? own;
      const plain = nEn && nHe ? { en: `${wEn} · ${nEn}`, he: `${wHe} · ${nHe}` } : { en: wEn, he: wHe };
      out.push({
        item, key: item.key, n: out.length + 1, work: d.work, series: sid, rows,
        seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0),
        html, short, plain, lang,
      });
    }
    return out;
  });
}

/** The curriculum course a row is in. */
export function courseOfRow(ctx: SiteCtx): Map<string, Course> {
  return ctx.cache('rl:courseOf', () => new Map(curriculum(ctx).flatMap((c) => c.rows.map((r) => [r.id, c] as const))));
}

/**
 * "Taught 5767" / "Taught 5767–5768": the Hebrew years the sources state for a course's classes
 * (`class_date.taught_year`); '' when none is dated. The years cover only the dated classes.
 */
export function taughtHtml(rows: RecordingDetail[]): string {
  const ys = [...new Set(rows.map((r) => r.class_date?.taught_year).filter((y): y is number => typeof y === 'number'))].sort((a, b) => a - b);
  const a = ys[0];
  const b = ys[ys.length - 1];
  if (a === undefined || b === undefined) return '';
  return `<span class="rl-taught">${a === b ? bi(`Taught ${a}`, `נלמד ${hebYear(a)}`) : bi(`Taught ${a}–${b}`, `נלמד ${hebYear(a)}–${hebYear(b)}`)}</span>`;
}

/** The curriculum's courses in runs of one work (the board's headings), in order. */
export function byWork(courses: Course[]): { work: string; courses: Course[] }[] {
  const out: { work: string; courses: Course[] }[] = [];
  for (const c of courses) {
    const last = out[out.length - 1];
    if (last && last.work === c.work) last.courses.push(c);
    else out.push({ work: c.work, courses: [c] });
  }
  return out;
}

export function courseHref(ctx: SiteCtx, c: Course): string | null {
  return ctx.href('site:course', () => true, { course: c.key });
}

/**
 * The board: a numbered spine per course (its place in the curriculum), the hours as the big
 * figure, title, "N classes · N hours", language, the complete badge, and local progress (the
 * framework's `[data-ms-course]` counter over an id shard per course).
 */
export function courseBoard(ctx: SiteCtx, courses: Course[]): string {
  if (!courses.length) return '';
  const items = courses.map((c) => {
    const href = courseHref(ctx, c);
    const st = ctx.stats(c.rows);
    const badge = c.item.complete ? ` <span class="ms-badge">${ctx.t('completeCycle')}</span>` : '';
    const lang = c.lang ? ` <span class="ms-sep" aria-hidden="true">·</span> <span class="ry-lang">${ctx.t(c.lang)}</span>` : '';
    const taught = taughtHtml(c.rows);
    const when = taught ? ` <span class="ms-sep" aria-hidden="true">·</span> ${taught}` : '';
    const ids = ctx.shard(`ids-${c.key}`, c.rows.map((r) => r.id));
    const note = c.item.note ? `<span class="rl-note">${ctx.b(c.item.note)}</span>` : '';
    const inner = `<span class="rl-step" aria-hidden="true">${num(c.n)}</span><span class="ry-big">${num(st.h)}</span><span class="ry-course-t">${c.short}</span>${note}<span class="ry-course-meta">${ctx.statsHtml(c.rows)}${lang}${when}${badge}</span>`;
    const progress = `<div class="ry-course-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${st.n}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.n)} ${ctx.t('heard')}</span></div></div>`;
    return `<li class="ry-course${c.item.complete ? ' is-complete' : ''}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}${progress}</li>`;
  });
  return `<ol class="ry-courses rl-courses">${items.join('')}</ol>`;
}

/** Link to the sister site `maamarim`'s page for a maamar (`/maamarim/m/<sha256(piece_sid)[:10]>/`), when another teacher taught it. */
export function othersHref(ctx: SiteCtx, pat: string | null, sid: string, min = 2): string | null {
  const pc = ctx.model.pieces.get(sid);
  if (!pat || !pc || pc.speakers.length < min) return null;
  return pat.replace(':piece', createHash('sha256').update(sid).digest('hex').slice(0, 10));
}

/**
 * A site with one teacher: drop the framework's "· 1 teachers" from stats lines (the modules
 * print it on headings and toc cells, where it says nothing here). No-op on many-teacher pages.
 */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html
    .split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('')
    .split(` <span class="ms-cell-sp">· ${num(1)} ${ctx.t('speakers')}</span>`).join('');
}
