/**
 * Helpers shared by this site's modules (copied from reb-yoel) (not a module itself: no route names it).
 * Nothing here names the teacher: the teacher comes from the site's selection, so another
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

export interface LongCourse { id: string; series: Series; rows: RecordingDetail[]; seconds: number; complete: boolean }

/**
 * The selection's long series: at least `minHours` of canonical rows; a @chassidus channel playlist only when
 * the data says it is a course (`Series.shape`), since most of them are an evening, one maamar or a pile of clips. Listed complete cycles
 * (`complete`, in their order) first, then by hours.
 */
export function longCourses(ctx: SiteCtx, minHours: number, complete: string[], where?: unknown): LongCourse[] {
  return ctx.cache(`ry:long:${minHours}:${complete.join(',')}:${JSON.stringify(where ?? null)}`, () => {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, where)) if (r.series_id) by.set(r.series_id, [...(by.get(r.series_id) ?? []), r]);
    const out: LongCourse[] = [];
    for (const [id, rows] of by) {
      const s = ctx.model.series.get(id);
      if (!s || (s.src === 'ytchassidus' && s.shape !== 'course')) continue;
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
 * "Taught 5784–5785 · 162 of 173 dated": the Hebrew years the rows were given in, from the date a
 * source states (`RecordingDetail.class_date.taught_year`; never `ceiling`, an upload time), with
 * how many rows carry one. Empty when fewer than half the rows are dated.
 */
export function taughtHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ys = rows.map((r) => r.class_date?.taught_year ?? null).filter((y): y is number => y !== null);
  if (!rows.length || ys.length * 2 < rows.length) return '';
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const he = lo === hi ? hebYear(lo) : `${hebYear(lo)}–${hebYear(hi)}`;
  const en = lo === hi ? String(lo) : `${lo}–${hi}`;
  const all = ys.length === rows.length;
  return `<span class="ry-taught">${bi(`Taught ${en}${all ? '' : ` · ${num(ys.length)} of ${num(rows.length)} dated`}`, `נלמד ${he}${all ? '' : ` · ${num(ys.length)} מתוך ${num(rows.length)} מתוארכים`}`)}</span>`;
}

/**
 * A board of long courses: big number, cleaned title, "N classes · N hours", the language,
 * a "Complete cycle" badge, the years taught (`taughtHtml`; `taught: false` leaves it out), and local progress (the framework's `[data-ms-course]` counter,
 * fed by an id shard per course).
 */
export function courseBoard(ctx: SiteCtx, courses: LongCourse[], o: { taught?: boolean } = {}): string {
  if (!courses.length) return '';
  const items = courses.map((c) => {
    const href = ctx.href('site:course', () => true, { series: c.id }) ?? ctx.href('course', (q) => q['by'] === 'series', { series: c.id });
    const lab = seriesLabel(ctx, c.series);
    const st = ctx.stats(c.rows);
    const badge = c.complete ? ` <span class="ms-badge">${ctx.t('completeCycle')}</span>` : '';
    const lang = lab.lang && c.series.src !== 'otzer' ? ` <span class="ms-sep" aria-hidden="true">·</span> <span class="ry-lang">${ctx.t(lab.lang)}</span>` : '';
    const ids = ctx.shard(`ids-${c.id}`, c.rows.map((r) => r.id));
    const title = `<span class="ry-course-t">${lab.html}</span>`;
    const taught = o.taught === false ? '' : taughtHtml(ctx, c.rows);
    const inner = `<span class="ry-big" aria-hidden="true">${num(st.h)}</span>${title}<span class="ry-course-meta">${ctx.statsHtml(c.rows)}${lang}${badge}</span>${taught ? `<span class="ry-course-meta">${taught}</span>` : ''}`;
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
