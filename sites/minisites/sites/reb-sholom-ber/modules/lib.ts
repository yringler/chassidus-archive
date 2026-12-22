/**
 * Helpers shared by reb-sholom-ber's site modules (not a module: no route names it).
 *
 * Fields read, never a title or a label's text (AGENTS.md "Data first"):
 * - a halacha class's area is `chasidut.area.key` (chasidut archive_ids `area`: a hand-made group of the
 *   site's halacha subcategories, `../chasidut/data/archive_map.json` `categories.הלכה.areas`);
 * - a series is the row's `series_id` (`series.json`: `label_parts`, the site's category and subcategory,
 *   or a numbered run's stem, `name_method` `title_numbered_run`), its order `series_pos`;
 * - a part is `part_no` (`part_no_method` `title_chelek` / `title_dash_run`);
 * - the year a class went up is `class_date.ceiling` (the upload day, `site_added`): an upper bound of the
 *   class date, never the date, and named so on every page;
 * - an occasion is a `cal` sid with role "occasion", a month dropped when one of its days is there.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { select, type TopSelect } from '../../../build/select';
import type { RouteConfig } from '../../../build/config';
import { partLabel } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** An area of the halacha shiur, as the `/halacha/` route's `areas` lists them (key = chasidut `area`). */
export interface Area { key: string; slug: string; label: Bilingual; sub?: Bilingual }

export function areas(ctx: SiteCtx): Area[] {
  const r = ctx.routes.find((x) => x.module === 'site:halacha' && !x.path.includes(':'));
  const a = r?.params?.['areas'];
  if (!Array.isArray(a) || !a.length) throw new Error('reb-sholom-ber: the /halacha/ route needs params.areas');
  return a as Area[];
}

/** The row's halacha area key (chasidut archive_ids `area`), or null. */
export function areaOf(r: RecordingDetail): string | null {
  return r.chasidut?.area?.key ?? null;
}

export function areaRows(ctx: SiteCtx, key: string): RecordingDetail[] {
  return ctx.cache(`rsb:area:${key}`, () => ctx.rows.filter((r) => areaOf(r) === key));
}

/** Every row of the halacha shiur has an area; the build fails on a row with an area the site does not list. */
export function checkAreas(ctx: SiteCtx): void {
  ctx.cache('rsb:areacheck', () => {
    const keys = new Set(areas(ctx).map((a) => a.key));
    for (const r of ctx.rows) {
      const a = areaOf(r);
      if (a !== null && !keys.has(a)) throw new Error(`reb-sholom-ber: row ${r.id} has area ${a}, not in /halacha/ params.areas`);
    }
    return true;
  });
}

export function areaHref(ctx: SiteCtx, a: Area): string | null {
  return ctx.href('site:halacha', () => true, { area: a.slug });
}

/** The year a row went up on chasidut.net or YouTube (`class_date.ceiling`, `ceiling_method` `site_added` or `youtube_upload_day`), or null (an HM row). */
export function upYear(r: RecordingDetail): number | null {
  const m = r.class_date?.ceiling_method;
  const c = m === 'site_added' || m === 'youtube_upload_day' ? r.class_date?.ceiling ?? null : null;
  return c && /^\d{4}/.test(c) ? Number(c.slice(0, 4)) : null;
}

/** Newest first by upload day, then ordinal. */
export function newest(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (b.class_date?.ceiling ?? '').localeCompare(a.class_date?.ceiling ?? '') || b.o - a.o);
}

/** In series order (`series_pos`), then ordinal. */
export function inSeries(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
}

export interface SeriesInfo { id: string; rows: RecordingDetail[]; area: string | null }

/** The selection's series (`series_id`), each with its rows in series order; most rows first. */
export function seriesList(ctx: SiteCtx): SeriesInfo[] {
  return ctx.cache('rsb:series', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.series_id) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
    return [...m].map(([id, rows]) => ({ id, rows: inSeries(rows), area: rows.map(areaOf).find((a) => a !== null) ?? null }))
      .sort((a, b) => b.rows.length - a.rows.length || a.id.localeCompare(b.id));
  });
}

/** A series with its own page: two or more rows. */
export const SERIES_MIN = 2;

/**
 * The series that get a page: two or more rows, and either in the halacha shiur (an `area`) or a numbered run
 * (`series.json` `name_method` `title_numbered_run`, the Genazim). The library's other series (the site's
 * whole-category מיוחדים and its small history subcategories) are the /library/ page's groups.
 */
export function pagedSeries(ctx: SiteCtx): SeriesInfo[] {
  return ctx.cache('rsb:paged', () => seriesList(ctx).filter((s) => s.rows.length >= SERIES_MIN
    && (s.area !== null || ctx.model.series.get(s.id)?.name_method === 'title_numbered_run')));
}

export function seriesHref(ctx: SiteCtx, id: string): string | null {
  return pagedSeries(ctx).some((x) => x.id === id) ? ctx.href('site:series', () => true, { key: id }) : null;
}

/** The series' own name: the last of `label_parts` (the site's subcategory, or a run's stem), Hebrew as the site writes it. */
export function seriesLabel(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  const t = s ? (s.label_parts[s.label_parts.length - 1] ?? s.name ?? s.label) : id;
  return `<span lang="he" dir="rtl">${esc(t ?? id)}</span>`;
}

/** "2011–2026" (upload years) of rows, or ''. */
export function yearSpan(rows: RecordingDetail[]): string {
  const ys = rows.map(upYear).filter((y): y is number => y !== null);
  if (!ys.length) return '';
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

/** A row's extra label: its part (`part_no`), then the year it went up. */
export function rowX(r: RecordingDetail): [string, string] | null {
  const y = upYear(r);
  const p = r.part_no ? partLabel(r.part_no) : null;
  if (!p && !y) return null;
  if (!p) return [String(y), String(y)];
  if (!y) return p;
  return [`${p[0]} · ${y}`, `${p[1]} · ${y}`];
}

/** One line of an index of series: name (linked), classes, hours, upload years. */
export function seriesLine(ctx: SiteCtx, s: SeriesInfo): string {
  const href = seriesHref(ctx, s.id);
  const name = seriesLabel(ctx, s.id);
  const st = ctx.stats(s.rows);
  const span = yearSpan(s.rows);
  const meta = `<span class="ms-n" data-n="${st.n}">${num(st.n)}${SEP}${num(st.h)} ${ctx.t('hours')}${span ? `${SEP}<span class="rsb-span">${span}</span>` : ''}</span>`;
  return `<li class="rsb-sl">${href ? `<a href="${esc(href)}">${name}</a>` : name} ${meta}</li>`;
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

/** The month key of an occasion (`07`), from its month subject: itself or its parent. Null for a season. */
export function monthKey(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind === 'month') return ctx.sectionKey(sid);
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p && p.cal_kind === 'month' ? ctx.sectionKey(p.sid) : null;
}

/** Occasions of the selection, calendar order: sid → rows. */
export function occasions(ctx: SiteCtx): [string, RecordingDetail[]][] {
  return ctx.cache('rsb:occ', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) for (const c of occasionsOf(ctx, r)) m.set(c, [...(m.get(c) ?? []), r]);
    return [...m].sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]));
  });
}

export function occHref(ctx: SiteCtx, sid: string): string | null {
  return ctx.subject(sid) ? ctx.href('site:moadim', () => true, { cal: ctx.sectionKey(sid) }) : null;
}

/**
 * Whether the moadim site has a page for an occasion: a month always (`/moadim/month/:mm/`); any other sid when
 * moadim's own selection (its site.json `select`) holds `occasion_min` (default 20) recordings of it, as moadim's
 * lib.occasions decides. Read from moadim's site.json so the link follows that site's rule, not a copy of it.
 */
export function onMoadim(ctx: SiteCtx, sid: string): boolean {
  const s = ctx.subject(sid);
  if (!s) return false;
  if (s.cal_kind === 'month') return true;
  const mo = ctx.cache('rsb:moadim', () => {
    const f = join(ctx.contentDir, '..', '..', 'moadim', 'site.json');
    if (!existsSync(f)) return null;
    const j = JSON.parse(readFileSync(f, 'utf8')) as { select: TopSelect; occasion_min?: number };
    return { rows: select(ctx.model.rows, j.select, ctx.env), min: j.occasion_min ?? 20 };
  });
  return mo !== null && ctx.filter(mo.rows, { occasion: sid }).length >= mo.min;
}

/** A site with one teacher: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html.split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('');
}

/** Insert `extra` after the page head. */
export function afterHead(html: string, extra: string): string {
  const at = html.indexOf('</header>');
  return at < 0 ? extra + html : html.slice(0, at + 9) + extra + html.slice(at + 9);
}

/** The note every list of this site carries: the year shown is the upload's, and pending audio opens the source page. */
export function yearNote(ctx: SiteCtx): string {
  return `<p class="rsb-note">${ctx.b({
    en: 'The year beside a class is the year it went up on chasidut.net or YouTube, not the year he gave it. A class whose audio is not on our server yet opens its page at the source.',
    he: 'השנה ליד שיעור היא השנה שבה עלה לחסידות.נט או ליוטיוב, ולא השנה שבה נמסר. שיעור שהקובץ שלו עוד לא אצלנו נפתח בדף שלו באתר המקור.',
  })}</p>`;
}
