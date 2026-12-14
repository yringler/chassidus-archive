/**
 * Helpers shared by reb-leibel's site modules (not a module itself: no route names it).
 * Copied from reb-yoel's lib (seriesLabel, findRoute, oneTeacher) and extended with the
 * curriculum: the hand-ordered list of courses in the `/courses/` route's params. Nothing here
 * names the teacher, and nothing reads a title or a label to find structure: courses are HM
 * classes (`RecordingDetail.units[].uid`, `units.json`) or series (`series_id`), named by their
 * work's subject label and the class or series name the data gives.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, RecordingDetail, Series, SeriesSegment } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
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
  /** An HM class (`units.json` uid): the course plays in class order (`units[].ord`). */
  unit?: number;
  /** Or a series (`series.json` id), played in the series' own order. */
  series?: string;
  /** URL key under /courses/; default the unit's uid. Required for a series. */
  key?: string;
  /** The work the course teaches (a subject sid): names the course and groups the board. */
  work: string;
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
  rows: RecordingDetail[];
  seconds: number;
  /** Bilingual HTML title: the work, then the class's or series' own name. */
  html: string;
  /** The class's own name alone (the work's name for a series), for a board under the work's heading. */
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

const LANG_OF: Record<string, 'he' | 'yi' | 'en'> = { yi: 'yi', en: 'en', he: 'he' };

/** The curriculum's courses with their rows (the selection's canonical rows), in order. */
export function curriculum(ctx: SiteCtx): Course[] {
  return ctx.cache('rl:curriculum', () => {
    const out: Course[] = [];
    for (const item of curriculumItems(ctx)) {
      let rows: RecordingDetail[];
      let name: string;
      let lang: Course['lang'] = null;
      if (item.unit !== undefined) {
        const uid = item.unit;
        const ord = (r: RecordingDetail) => r.units.find((u) => u.uid === uid)?.ord ?? 0;
        rows = ctx.rows.filter((r) => r.units.some((u) => u.uid === uid)).sort((a, b) => ord(a) - ord(b) || a.o - b.o);
        name = ctx.model.units.get(uid)?.title ?? String(uid);
      } else if (item.series) {
        const s = ctx.model.series.get(item.series);
        if (!s) throw new Error(`reb-leibel: curriculum series ${item.series} is not in series.json`);
        const at = new Map(s.r.map((o, i) => [o, i]));
        rows = ctx.rows.filter((r) => r.series_id === item.series).sort((a, b) => (at.get(a.o) ?? 0) - (at.get(b.o) ?? 0));
        name = '';
        lang = s.lang ?? null;
      } else throw new Error('reb-leibel: a curriculum item needs unit or series');
      if (!rows.length) continue;
      if (!lang) {
        const ls = new Set(rows.map((r) => r.l));
        lang = ls.size === 1 ? LANG_OF[[...ls][0] as string] ?? null : null;
      }
      const w = ctx.subject(item.work);
      const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
      // A series is named by its work alone (its own name repeats the teacher); a class by the work and the class's name.
      const short = item.series ? ctx.subjectHtml(item.work) : item.name ? ctx.b(item.name) : `<span dir="auto">${esc(name)}</span>`;
      const html = item.series ? short : `${ctx.subjectHtml(item.work)}${sep}${short}`;
      const wEn = w?.label_en ?? w?.label_he ?? item.work;
      const wHe = w?.label_he ?? item.work;
      const nEn = item.name?.en ?? name;
      const nHe = item.name?.he ?? name;
      const plain = item.series ? { en: wEn, he: wHe } : { en: `${wEn} · ${nEn}`, he: `${wHe} · ${nHe}` };
      out.push({
        item,
        key: item.key ?? String(item.unit),
        n: out.length + 1,
        rows,
        seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0),
        html,
        short,
        plain,
        lang,
      });
    }
    return out;
  });
}

/** The curriculum's courses in runs of one work (the board's headings), in order. */
export function byWork(courses: Course[]): { work: string; courses: Course[] }[] {
  const out: { work: string; courses: Course[] }[] = [];
  for (const c of courses) {
    const last = out[out.length - 1];
    if (last && last.work === c.item.work) last.courses.push(c);
    else out.push({ work: c.item.work, courses: [c] });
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
    const ids = ctx.shard(`ids-${c.key}`, c.rows.map((r) => r.id));
    const note = c.item.note ? `<span class="rl-note">${ctx.b(c.item.note)}</span>` : '';
    const inner = `<span class="rl-step" aria-hidden="true">${num(c.n)}</span><span class="ry-big">${num(st.h)}</span><span class="ry-course-t">${c.short}</span>${note}<span class="ry-course-meta">${ctx.statsHtml(c.rows)}${lang}${badge}</span>`;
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
