/**
 * Helpers shared by reb-yoel's site modules (not a module itself: no route names it).
 * Nothing here names Reb Yoel: the teacher comes from the site's selection, so another
 * teacher's site can reuse these modules unchanged (see the README).
 */
import type { Bilingual, RecordingDetail, Series, SeriesSegment } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/util';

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
export function seriesLabel(ctx: SiteCtx, s: Series, withLang = true): SeriesLabel {
  return ctx.cache(`rc:serlabel:${s.id}:${withLang}`, () => {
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
    if (withLang && s.src === 'otzer' && lang) {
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

export interface LongCourse { id: string; series: Series; rows: RecordingDetail[]; seconds: number; complete: boolean }

/**
 * The selection's long series: at least `minHours` of canonical rows. Listed complete cycles
 * (`complete`, in their order) first, then by hours.
 */
export function longCourses(ctx: SiteCtx, minHours: number, complete: string[], where?: unknown): LongCourse[] {
  return ctx.cache(`rc:long:${minHours}:${complete.join(',')}:${JSON.stringify(where ?? null)}`, () => {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, where)) if (r.series_id) by.set(r.series_id, [...(by.get(r.series_id) ?? []), r]);
    const out: LongCourse[] = [];
    for (const [id, rows] of by) {
      const s = ctx.model.series.get(id);
      if (!s) continue;
      const seconds = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
      if (seconds < minHours * 3600 && !complete.includes(id)) continue;
      out.push({ id, series: s, rows, seconds, complete: complete.includes(id) });
    }
    const rank = (c: LongCourse) => (c.complete ? complete.indexOf(c.id) : 1e6);
    return out.sort((a, b) => rank(a) - rank(b) || b.seconds - a.seconds || a.id.localeCompare(b.id));
  });
}

/** The site-relative route whose module and params match, for links between site modules. */
export function findRoute(ctx: SiteCtx, module: string, pred: (p: Params) => boolean = () => true): RouteConfig | undefined {
  return ctx.routes.find((r) => r.module === module && pred((r.params ?? {}) as Params));
}

/**
 * A board of long courses: big number, cleaned title, "N classes · N hours", the language,
 * a "Complete cycle" badge, and local progress (the framework's `[data-ms-course]` counter,
 * fed by an id shard per course).
 */
export function courseBoard(ctx: SiteCtx, courses: LongCourse[]): string {
  if (!courses.length) return '';
  const items = courses.map((c) => {
    const href = ctx.href('site:course', () => true, { series: c.id }) ?? ctx.href('course', (q) => q['by'] === 'series', { series: c.id });
    const lab = seriesLabel(ctx, c.series);
    const st = ctx.stats(c.rows);
    const badge = c.complete ? ` <span class="ms-badge">${ctx.t('completeCycle')}</span>` : '';
    const lang = lab.lang ? ` <span class="ms-sep" aria-hidden="true">·</span> <span class="ry-lang">${ctx.t(lab.lang)}</span>` : '';
    const ids = ctx.shard(`ids-${c.id}`, c.rows.map((r) => r.id));
    const title = `<span class="ry-course-t">${lab.html}</span>`;
    const inner = `<span class="ry-big" aria-hidden="true">${num(st.h)}</span>${title}<span class="ry-course-meta">${ctx.statsHtml(c.rows)}${lang}${badge}</span>`;
    const progress = `<div class="ry-course-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${st.n}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.n)} ${ctx.t('heard')}</span></div></div>`;
    return `<li class="ry-course${c.complete ? ' is-complete' : ''}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}${progress}</li>`;
  });
  return `<ol class="ry-courses">${items.join('')}</ol>`;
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

// ---------------------------------------------------------------------------
// Courses (reb-chaim-shalom.md): a course is one of the teacher's series (`series_id`), its rows in
// `Series.r` order. Since team 4 (d1-12) a class that HM files with no series of its own is a series
// too (`Series.series_method` `hm_class`: Kuntres UMaayan 30612, Kuntres HaAvoda 30613), and `Series.r`
// follows unified `series_pos` (`Series.order_method`: section → class → part, never interleaved).
// Everything below reads fields: `Series.r`, `Series.work`, `Series.lang`, `Series.series_method`,
// row `section`, `units[].uid` / `ord`, `rebbe`, `Subject.parent` / `facet` / `ord` / `level`.
// ---------------------------------------------------------------------------

export interface Course {
  /** URL key: the series id. */
  key: string;
  series: Series;
  /** The course's rows in play order (`Series.r`). */
  rows: RecordingDetail[];
  work: string | null;
  lang: 'he' | 'yi' | 'en' | null;
  /** The Rebbe whose teaching the course is (rows' `rebbe`, when one holds 80% or more), else null. */
  rebbe: string | null;
  seconds: number;
}

/** Series with fewer canonical rows of the selection get no course (the course route's `min_rows`, default 5). */
export function minRows(ctx: SiteCtx): number {
  const r = ctx.routes.find((x) => x.module === 'site:course');
  const p = (r?.params ?? {}) as Params;
  return typeof p['min_rows'] === 'number' ? p['min_rows'] : 5;
}

function majority<T>(vals: (T | null)[], share: number): T | null {
  const m = new Map<T, number>();
  for (const v of vals) if (v !== null) m.set(v, (m.get(v) ?? 0) + 1);
  let best: T | null = null;
  let n = 0;
  for (const [k, c] of m) if (c > n) { best = k; n = c; }
  return best !== null && n >= vals.length * share ? best : null;
}

/** Every course of the selection, by Rebbe (chronological, `Subject.ord`), then `series_ord`. */
export function allCourses(ctx: SiteCtx): Course[] {
  return ctx.cache('rc:courses', () => {
    const min = minRows(ctx);
    const inSel = new Map(ctx.rows.map((r) => [r.o, r]));
    const out: Course[] = [];
    const bySeries = new Map<string, number>();
    for (const r of ctx.rows) if (r.series_id) bySeries.set(r.series_id, (bySeries.get(r.series_id) ?? 0) + 1);
    for (const [id, n] of bySeries) {
      const s = ctx.model.series.get(id);
      // A chasidut.net series is one subcategory (a chapter, a month, an occasion), not a course (owner decision 2,
      // 2026-12-18): only the Otzer HaChassidus and Heichal Menachem series are courses.
      if (!s || n < min || s.src === 'chasidut') continue;
      const rows = s.r.map((x) => inSel.get(x)).filter((r): r is RecordingDetail => r !== undefined);
      const rebbe = majority(rows.map((r) => r.rebbe[0] ?? null), 0.8);
      out.push({ key: id, series: s, rows, work: s.work, lang: (s.lang as Course['lang']) ?? null, rebbe, seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) });
    }
    const rank = (c: Course) => (c.rebbe ? ctx.subject(c.rebbe)?.ord ?? 900 : 999);
    return out.sort((a, b) => rank(a) - rank(b) || (a.series.series_ord ?? 1e9) - (b.series.series_ord ?? 1e9) || a.key.localeCompare(b.key));
  });
}

export function courseByKey(ctx: SiteCtx, key: string): Course | undefined {
  return allCourses(ctx).find((c) => c.key === key);
}

/** Rows of the selection in a course (each row once). */
export function courseRowIds(ctx: SiteCtx): Set<string> {
  return ctx.cache('rc:courseIds', () => new Set(allCourses(ctx).flatMap((c) => c.rows.map((r) => r.id))));
}

/**
 * The course's title. A series of one HM class (`series_method` `hm_class`) is named by its work: its
 * category's own title is the class's range ("פרק א - פרק ז"), and the plain title (for <title>) adds the
 * language, to tell it from his other course on the same sefer. Any other series: the cleaned series label.
 */
export function courseTitle(ctx: SiteCtx, c: Course): SeriesLabel {
  // The language is shown as a chip beside the title, so the HTML title leaves it out.
  if (c.series.series_method !== 'hm_class' || !c.work) return seriesLabel(ctx, c.series, false);
  return ctx.cache(`rc:ctitle:${c.key}`, () => {
    const w = ctx.subject(c.work as string);
    const he = [w?.label_he ?? w?.label_en ?? '', c.lang ? LANG_HE[c.lang] : ''].filter(Boolean);
    const en = [w?.label_en ?? w?.label_he ?? '', c.lang ? LANG_EN[c.lang] : ''].filter(Boolean);
    return { html: ctx.subjectHtml(c.work as string), plain: { he: he.join(' · '), en: en.join(' · ') }, lang: c.lang };
  });
}

/**
 * Sections too broad to be a place in the sefer: a `book` section of Torah Or / Likkutei Torah
 * (`Subject.level`; a row carries it beside its parsha) and the levels above a chapter.
 */
const BROAD = new Set(['volume', 'rebbe', 'book']);

/** Of a row's sections, the ones to file it under: the finest (`Subject.level`), dropping a broad level when a finer one is there. */
export function placeSections(ctx: SiteCtx, secs: string[]): string[] {
  const fine = secs.filter((s) => !BROAD.has(ctx.subject(s)?.level ?? ''));
  return fine.length ? fine : secs;
}

/** Subject.ord from the root down, to sort sections in book order across levels (a year under its Rebbe). */
export function ordPath(ctx: SiteCtx, sid: string): number[] {
  const out: number[] = [];
  let s = ctx.subject(sid);
  for (let guard = 0; s && guard < 20; guard++) {
    out.unshift(s.ord ?? 0);
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return out;
}

export function ordCmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) - (b[i] as number);
  return a.length - b.length;
}

/**
 * The leaf sections of a work in book order (children of the work, then their children; pieces and broad levels left
 * out). A Pirkei Avos chapter is a leaf: its `mishna` children are only the mishnayos some recording names (unified
 * row 27), not the chapter's full list, so they cannot be counted as the work's sections.
 */
export function workSections(ctx: SiteCtx, work: string): string[] {
  return ctx.cache(`rc:wsecs:${work}`, () => {
    const w = ctx.subject(work);
    if (!w) return [];
    const out: string[] = [];
    const walk = (i: number) => {
      const kids = [...(ctx.model.children.get(i) ?? [])].filter((k) => k.facet === 'section').sort((a, b) => a.ord - b.ord);
      for (const k of kids) {
        const sub = (ctx.model.children.get(k.i) ?? []).filter((x) => x.facet === 'section' && x.level !== 'mishna');
        if (sub.length) walk(k.i);
        else if (!BROAD.has(k.level ?? '')) out.push(k.sid);
      }
    };
    walk(w.i);
    return out;
  });
}

export interface Coverage { secs: string[]; on: Set<string>; have: number; total: number }

/** Which of the work's sections the course's rows carry (each row its own chapter: `section_method` `title_narrow`, team 5). */
export function coverage(ctx: SiteCtx, c: Course): Coverage | null {
  if (!c.work) return null;
  const secs = workSections(ctx, c.work);
  if (!secs.length) return null;
  const carried = new Set(c.rows.flatMap((r) => r.section));
  const on = new Set(secs.filter((s) => carried.has(s)));
  return on.size ? { secs, on, have: on.size, total: secs.length } : null;
}

/**
 * "Taught 5776–5777": the Hebrew years the course was given (`RecordingDetail.class_date.taught_year`, a
 * date a source states, never the `ceiling`), when at least 80% of its rows have one; else ''.
 */
export function taughtHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ys = rows.map((r) => r.class_date?.taught_year ?? null).filter((y): y is number => y !== null);
  if (!rows.length || ys.length < rows.length * 0.8) return '';
  const a = Math.min(...ys);
  const z = Math.max(...ys);
  const he = a === z ? hebYear(a) : `${hebYear(a)}–${hebYear(z)}`;
  const en = a === z ? String(a) : `${a}–${z}`;
  return `<span class="rc-taught">${ctx.b({ en: `Taught ${en}`, he: `נלמד ${he}` })}</span>`;
}

/** "Complete": the course covers every section of its work. */
export function isComplete(ctx: SiteCtx, c: Course): boolean {
  const cv = coverage(ctx, c);
  return !!cv && cv.have === cv.total;
}

/** The tick bar: one tick per section, filled where he taught it. Over 80 sections: a line of text only. */
export function coverageHtml(ctx: SiteCtx, c: Course): string {
  const cv = coverage(ctx, c);
  if (!cv) return '';
  const cap = `<span class="rc-cov-t">${num(cv.have)} / ${num(cv.total)} ${ctx.b({ en: 'sections', he: 'סימנים' })}</span>`;
  if (cv.total > 80) return `<span class="rc-cov">${cap}</span>`;
  const ticks = cv.secs.map((s) => `<i class="${cv.on.has(s) ? 'on' : 'off'}"></i>`).join('');
  return `<span class="rc-cov">${cap}<span class="rc-ticks" aria-hidden="true" style="--n:${cv.total}">${ticks}</span></span>`;
}

export function langChip(ctx: SiteCtx, lang: Course['lang']): string {
  return lang ? `<span class="rc-lang rc-lang-${lang}">${ctx.t(lang)}</span>` : '';
}

export function courseHref(ctx: SiteCtx, c: Course): string | null {
  return ctx.href('site:course', () => true, { course: c.key });
}

/** A numbered course card list (numbers drawn by CSS as Hebrew letters in RTL). */
export function courseCards(ctx: SiteCtx, list: Course[]): string {
  if (!list.length) return '';
  const items = list.map((c) => {
    const href = courseHref(ctx, c);
    const t = courseTitle(ctx, c);
    const st = ctx.stats(c.rows);
    const done = isComplete(ctx, c) ? ` <span class="ms-badge">${ctx.b({ en: 'Whole sefer', he: 'כל הספר' })}</span>` : '';
    const units = new Set(c.rows.map((r) => (r.units.find((u) => u.primary) ?? r.units[0])?.uid ?? `r${r.id}`)).size;
    const meta = `<span class="rc-card-meta">${langChip(ctx, c.lang)} <span class="rc-nh">${ctx.b({ en: `${units === 1 ? '1 class' : `${num(units)} classes`} · ${num(st.n)} recordings · ${num(st.h)} h`, he: `${units === 1 ? 'שיעור אחד' : `${num(units)} שיעורים`} · ${num(st.n)} הקלטות · ${num(st.h)} שעות` })}</span>${done}</span>`;
    const ids = ctx.shard(`ids-${c.key}`, c.rows.map((r) => r.id));
    const progress = `<div class="rc-card-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${st.n}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(st.n)} ${ctx.t('heard')}</span></div></div>`;
    const inner = `<span class="rc-card-t">${t.html}</span>${meta}${coverageHtml(ctx, c)}`;
    return `<li class="rc-card">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}${progress}</li>`;
  });
  return `<ol class="rc-cards">${items.join('')}</ol>`;
}

/** Courses grouped by Rebbe (chronological), whole-sefer courses first in each group. */
export function byRebbe(ctx: SiteCtx, list: Course[]): { rebbe: string | null; courses: Course[] }[] {
  const m = new Map<string | null, Course[]>();
  for (const c of list) m.set(c.rebbe, [...(m.get(c.rebbe) ?? []), c]);
  return [...m.entries()].map(([rebbe, cs]) => ({
    rebbe,
    courses: [...cs].sort((a, b) => Number(isComplete(ctx, b)) - Number(isComplete(ctx, a))),
  }));
}

export function rebbeLabel(ctx: SiteCtx, rebbe: string | null): string {
  return rebbe ? ctx.subjectHtml(rebbe) : ctx.b({ en: 'Several Rebbeim', he: 'מכמה מרבותינו' });
}

export function rebbeAnchor(rebbe: string | null): string {
  return `r-${(rebbe ?? 'several').replace(/^rebbe:/, '').replace(/[^a-z0-9]+/g, '-')}`;
}

/** "His courses on this sefer": the courses whose work is `work` or one of its parts, as a short list. */
export function coursesOnHtml(ctx: SiteCtx, work: string): string {
  const list = allCourses(ctx).filter((c) => c.work === work || (c.work ?? '').startsWith(`${work}/`));
  if (!list.length) return '';
  const items = list.map((c) => {
    const h = courseHref(ctx, c);
    const t = `${courseTitle(ctx, c).html} ${langChip(ctx, c.lang)} <span class="ms-n">${ctx.statsHtml(c.rows)}</span>`;
    return `<li>${h ? `<a href="${esc(h)}">${t}</a>` : t}</li>`;
  }).join('');
  return `<section class="rc-on"><h2>${ctx.b({ en: 'As a course, in order', he: 'כקורס, לפי הסדר' })}</h2><ul>${items}</ul></section>`;
}

/** Put `block` right after the page's `</header>` (the page head). */
export function afterHead(html: string, block: string): string {
  if (!block) return html;
  const at = html.indexOf('</header>');
  return at < 0 ? block + html : html.slice(0, at + 9) + block + html.slice(at + 9);
}

/** "N classes" / "N courses" with the singular for one. */
export function classesHtml(ctx: SiteCtx, n: number): string {
  return ctx.b(n === 1 ? { en: '1 class', he: 'שיעור אחד' } : { en: `${num(n)} classes`, he: `${num(n)} שיעורים` });
}

export function coursesHtml(ctx: SiteCtx, n: number): string {
  return ctx.b(n === 1 ? { en: '1 course', he: 'קורס אחד' } : { en: `${num(n)} courses`, he: `${num(n)} קורסים` });
}
