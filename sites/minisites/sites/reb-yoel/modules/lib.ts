/**
 * Helpers shared by reb-yoel's site modules (not a module itself: no route names it).
 * Nothing here names Reb Yoel: the teacher comes from the site's selection, so another
 * teacher's site can reuse these modules unchanged (see the README).
 */
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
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

const LANG_PARTS: Record<string, 'he' | 'yi' | 'en'> = {
  'אידיש': 'yi', yi: 'yi', 'לשון הקודש': 'he', he: 'he', 'אנגלית': 'en', English: 'en', en: 'en',
};

/** The speakers' Hebrew names in the selection (a series path part equal to one is dropped). */
function speakerNames(ctx: SiteCtx): Set<string> {
  return ctx.cache('ry:speakerNames', () => {
    const out = new Set<string>();
    for (const r of ctx.rows) {
      if (r.speaker_id === null) continue;
      const s = ctx.model.speakers.get(r.speaker_id);
      if (s?.name_he) out.add(s.name_he.trim());
    }
    return out;
  });
}

const SERIES_RE = /^Series\s*#\s*(\d+)\s*(.*)$/;

export interface SeriesLabel {
  /** HTML: data parts in isolates, the "Series N" token as chrome in both languages. */
  html: string;
  /** Plain text for <title>. */
  plain: Bilingual;
  /** Language of the series' source category, when the label says. */
  lang: 'he' | 'yi' | 'en' | null;
}

/**
 * A series label cleaned for display (reb-yoel.md "Data needs"). HM labels are whole category
 * paths (`אידיש / ספרים / אדמו"ר הזקן / תניא / תניא - לקוטי אמרים / ר' יואל כהן / Series # 1 …`);
 * otzer labels are `work | language | N classes`. Kept: the part naming the sefer or maamar and
 * the series number; dropped: the language root, the shelf names and the teacher's own name.
 */
export function seriesLabel(ctx: SiteCtx, s: Series): SeriesLabel {
  return ctx.cache(`ry:serlabel:${s.id}`, () => {
    const parts = s.label_parts.map((x) => x.trim()).filter(Boolean);
    let lang: SeriesLabel['lang'] = null;
    const workHe = s.work ? (ctx.subject(s.work)?.label_he ?? null) : null;
    const workEn = s.work ? (ctx.subject(s.work)?.label_en ?? null) : null;
    let keep: string[];
    if (parts[0]?.startsWith('work:')) {
      lang = LANG_PARTS[parts[1] ?? ''] ?? null;
      keep = [];
    } else {
      if (parts[0] && LANG_PARTS[parts[0]]) lang = LANG_PARTS[parts[0]] ?? null;
      const names = speakerNames(ctx);
      const at = parts.findIndex((x) => names.has(x));
      if (at > 0) keep = [parts[at - 1] as string, ...parts.slice(at + 1)];
      else keep = parts.slice(-2);
      keep = keep.filter((x) => !LANG_PARTS[x] && !names.has(x));
    }
    // The sefer's name leads unless a kept part already names it.
    const lead = workHe && !keep.some((x) => x.includes(workHe)) ? workHe : null;
    const htmlParts: string[] = [];
    const he: string[] = [];
    const en: string[] = [];
    if (lead) {
      htmlParts.push(ctx.subjectHtml(s.work as string));
      he.push(lead);
      en.push(workEn ?? lead);
    }
    if (parts[0]?.startsWith('work:') && parts[1]) {
      const l = LANG_PARTS[parts[1]];
      htmlParts.push(l ? ctx.t(l) : `<span dir="auto">${esc(parts[1])}</span>`);
      he.push(parts[1]);
      en.push(l === 'he' ? 'Hebrew' : l === 'yi' ? 'Yiddish' : l === 'en' ? 'English' : parts[1]);
    }
    for (const x of keep) {
      const m = SERIES_RE.exec(x);
      if (m) {
        const rest = (m[2] ?? '').replace(/^[-–\s]+/, '').trim();
        htmlParts.push(`${bi(`Series ${m[1]}`, `סדרה ${m[1]}`)}${rest ? ` <span dir="auto">${esc(rest)}</span>` : ''}`);
        he.push(`סדרה ${m[1]}${rest ? ` ${rest}` : ''}`);
        en.push(`Series ${m[1]}${rest ? ` ${rest}` : ''}`);
      } else {
        htmlParts.push(`<span dir="auto">${esc(x)}</span>`);
        he.push(x);
        en.push(x);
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
  return ctx.cache(`ry:long:${minHours}:${complete.join(',')}:${JSON.stringify(where ?? null)}`, () => {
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
