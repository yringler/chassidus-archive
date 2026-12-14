/**
 * Helpers shared by jacobson's site modules (not a module: no route names it).
 *
 * Everything here reads fields: the course a row belongs to is its `series_id`; its chapter, its
 * `section` (the chapter number is the section subject's `n`); its place in the chapter, its
 * `units[].ord`. The introduction and the summations of the Tanya course have no section in the
 * data (data gap 1 in docs/minisites/jacobson.md), so site.json names them as two ordered rid
 * lists, the way english.md's start-here paths do. Nothing parses a title.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { esc, fillPath, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export function bil(v: unknown): Bilingual | null {
  if (v && typeof v === 'object' && 'en' in v && 'he' in v) return v as Bilingual;
  return null;
}

/** "6 classes · 4.1 h" (counts are recordings: each side of a class is a recording). */
export function countLine(ctx: SiteCtx, rows: RecordingDetail[]): string {
  return ctx.statsHtml(rows);
}

/** Two-span chrome (English and Hebrew). */
export function t2(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

/** Rows in their class order: `units[0].ord` (the source's order inside the class), then ordinal. */
export function byOrd(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (a.units[0]?.ord ?? 1e9) - (b.units[0]?.ord ?? 1e9) || a.o - b.o);
}

// --- courses -----------------------------------------------------------------------------

export interface Stop {
  /** `intro`, `summations`, or the chapter number as a string. */
  key: string;
  /** Chapter number (the section subject's `n`); null for the parts around the chapters. */
  n: number | null;
  /** Site-relative path. */
  path: string;
  title: Bilingual;
  /** Short label for the grid, prev/next and breadcrumbs. */
  short: Bilingual;
  sid: string | null;
  rows: RecordingDetail[];
}

export interface Course {
  key: string;
  /** The grid route (holds the course's definition). */
  route: RouteConfig;
  title: Bilingual;
  series: string;
  work: string;
  /** Every stop in course order: before, chapters by number, after. */
  stops: Stop[];
  /** Chapters the sefer has (Igeres HaTeshuva: 12), for the "not recorded" cells; null = only those recorded. */
  chapters: number | null;
  all: RecordingDetail[];
}

interface Part { key: string; path: string; title: Bilingual; short: Bilingual; rids: string[] }

function part(v: unknown): Part | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  const title = bil(p['title']);
  const short = bil(p['short']) ?? title;
  if (typeof p['key'] !== 'string' || typeof p['path'] !== 'string' || !title || !short || !Array.isArray(p['rids'])) throw new Error('jacobson course: before/after need key, path, title, rids');
  return { key: p['key'], path: p['path'], title, short, rids: p['rids'].map(String) };
}

/** The course a route belongs to (`params.course`), built once from its grid route. */
export function course(ctx: SiteCtx, key: string): Course {
  return ctx.cache(`jc:course:${key}`, () => {
    const route = ctx.routes.find((r) => params(r)['course'] === key && params(r)['kind'] === 'grid');
    if (!route) throw new Error(`jacobson: no grid route for course "${key}"`);
    const p = params(route);
    const series = String(p['series']);
    const work = String(p['work']);
    const before = part(p['before']);
    const after = part(p['after']);
    const all = ctx.rows.filter((r) => r.series_id === series);
    const byId = new Map(all.map((r) => [r.id, r]));
    const pick = (pt: Part): RecordingDetail[] => pt.rids.map((id) => {
      const r = byId.get(id);
      if (!r) throw new Error(`jacobson course ${key}: rid ${id} is not in series ${series}`);
      return r;
    });
    const placed = new Set([...(before?.rids ?? []), ...(after?.rids ?? [])]);
    const prefix = `sec:${work.slice('work:'.length)}:`;
    const chapters = new Map<string, RecordingDetail[]>();
    const loose: string[] = [];
    for (const r of all) {
      if (placed.has(r.id)) continue;
      const sid = r.section.find((s) => s.startsWith(prefix));
      if (!sid) {
        loose.push(r.id);
        continue;
      }
      chapters.set(sid, [...(chapters.get(sid) ?? []), r]);
    }
    if (loose.length) throw new Error(`jacobson course ${key}: ${loose.length} rows have no chapter and are not in before/after (${loose.slice(0, 5).join(', ')})`);
    const base = route.path;
    const chStops: Stop[] = [...chapters.entries()].map(([sid, rows]) => {
      const s = ctx.subject(sid);
      const n = s?.n ?? null;
      if (n === null) throw new Error(`jacobson course ${key}: section ${sid} has no n`);
      const title = { en: s?.label_en ?? `Chapter ${n}`, he: s?.label_he ?? sid };
      return { key: String(n), n, path: `${base}${n}/`, title, short: title, sid, rows: byOrd(rows) };
    }).sort((a, b) => (a.n as number) - (b.n as number));
    const stops: Stop[] = [];
    if (before) stops.push({ key: before.key, n: null, path: before.path, title: before.title, short: before.short, sid: null, rows: pick(before) });
    stops.push(...chStops);
    if (after) stops.push({ key: after.key, n: null, path: after.path, title: after.title, short: after.short, sid: null, rows: pick(after) });
    const ordered = stops.flatMap((s) => s.rows);
    return {
      key, route, series, work, stops, all: ordered,
      title: route.title ?? { en: key, he: key },
      chapters: typeof p['chapters'] === 'number' ? p['chapters'] : null,
    };
  });
}

/** The course-wide next-up shard: ids per stop, seconds per id, the URL of each stop. */
export function nextShard(ctx: SiteCtx, c: Course): string {
  return ctx.cache(`jc:next:${c.key}`, () => ctx.shard(`next-${c.key}`, {
    p: c.stops.map((s) => s.rows.map((r) => r.id)),
    d: c.all.map((r) => r.duration_s ?? 0),
    u: c.stops.map((s) => ctx.base + s.path),
  }));
}

/** Seconds and ids of the whole course, for an hours-weighted progress bar. */
export function hoursShard(ctx: SiteCtx, c: Course): string {
  return ctx.cache(`jc:hours:${c.key}`, () => ctx.shard(`course-${c.key}`, { ids: c.all.map((r) => r.id), d: c.all.map((r) => r.duration_s ?? 0) }));
}

/** One id group per recording of a stop (the grid cell counts heard recordings). */
export function stopShard(ctx: SiteCtx, c: Course, s: Stop): string {
  return ctx.cache(`jc:stop:${c.key}:${s.key}`, () => ctx.shard(`stop-${c.key}-${s.key}`, s.rows.map((r) => [r.id])));
}

/** The course's progress line and next-up link (client hooks data-ms-course, data-ms-next). */
export function progressHtml(ctx: SiteCtx, c: Course, o: { bar?: boolean } = {}): string {
  const total = c.all.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  const bar = `<div class="ms-progress jc-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(hoursShard(ctx, c))}"><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(total))} ${ctx.t('hoursHeard')}</span></div>`;
  const next = `<p class="ms-nextup jc-nextup" data-ms-next="${esc(nextShard(ctx, c))}" data-ms-base="${esc(ctx.base + c.route.path)}" hidden></p>`;
  // Without the bar (a chapter page, which shows its own): the next-up link alone.
  return o.bar === false ? `<div class="jc-course-bar">${next}</div>` : `<div class="jc-course-bar" data-ms-course>${bar}${next}</div>`;
}

/** Absolute href of another mini-site's page (`/tanya/likkutei-amarim/:n/`) for a chapter. */
export function othersHref(c: Course, n: number): string | null {
  const o = params(c.route)['others'];
  return typeof o === 'string' ? fillPath(o, { n: String(n) }) : null;
}
