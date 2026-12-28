/**
 * Helpers shared by dalfin's site modules (not a module: no route names it).
 *
 * Fields read, never a title or a label's text (AGENTS.md "Data first"):
 * - a course of the daily class: a `series_id` of his own channel (`src` dalfin) most of whose classes carry no
 *   `topics` (the series of talks on people are `topic:chassidim`, the Rebbe's family `topic:rebbe`), in the order posted (`inOrder`);
 * - the daily class: the classes of those courses, and the classes in no course that have a `work` or are a maamar
 *   and are neither a farbrengen nor a talk on people (`loose`);
 * - whose text a course is: the `rebbe` most of its classes carry; the maamar: `piece_sid` when every class has the same one;
 * - a farbrengen: `genre:farbrengen`; an evening in several videos: `event.key`, its parts `part_no`;
 * - a talk: `topics`, and every row that is none of the above; its room: `drive.playlists` (site.json `rooms`) or `src`;
 * - a date: `class_date.ceiling`, the day the video was posted, and always called that. The daily class has no other date.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { esc, type SiteCtx } from '../../../build/context';
import { hebYear, MONTH_ORDER, sections } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;
export const params = (route: RouteConfig): Params => (route.params ?? {}) as Params;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';
export const intro = (ctx: SiteCtx, p: Params): string => (p['intro'] ? `<p class="df-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '');

// --- dates -------------------------------------------------------------------------------------------------

/** The day the video was posted (ISO), '' when the data has none. */
export const posted = (r: RecordingDetail): string => r.class_date?.ceiling ?? '';
export const postedYear = (r: RecordingDetail): string => posted(r).slice(0, 4);

const FMT = {
  month: { en: new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }), he: new Intl.DateTimeFormat('he', { month: 'short', year: 'numeric', timeZone: 'UTC' }) },
  day: { en: new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), he: new Intl.DateTimeFormat('he', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) },
};

export function dateLabel(iso: string, f: keyof typeof FMT): Bilingual {
  const d = new Date(`${iso.length === 7 ? `${iso}-01` : iso}T00:00:00Z`);
  return { en: FMT[f].en.format(d), he: FMT[f].he.format(d) };
}

/** "Nov 2019 – Dec 2019", or one month. */
export function span(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ds = rows.map(posted).filter((d) => d).sort();
  const a = ds[0];
  const b = ds[ds.length - 1];
  if (!a || !b) return '';
  const from = dateLabel(a, 'month');
  const to = dateLabel(b, 'month');
  return a.slice(0, 7) === b.slice(0, 7) ? ctx.b(from) : ctx.b({ en: `${from.en} – ${to.en}`, he: `${from.he} – ${to.he}` });
}

export const byPosted = (a: RecordingDetail, b: RecordingDetail): number => posted(a).localeCompare(posted(b)) || a.o - b.o;
/**
 * The order he taught in: the day posted, then the part, then the playlist. Not `series_pos` first: from 2024 his playlists
 * run newest first, or mixed, while he posts each class the day he gives it.
 */
const byDay = (a: RecordingDetail, b: RecordingDetail): number => posted(a).localeCompare(posted(b)) || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o;

/** A series in the order he taught it: by its own numbers where nearly every class has one and none repeats, else `byDay`. */
function inOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const nos = rows.map((r) => r.part_no).filter((n): n is number => n !== null);
  const numbered = nos.length >= rows.length * 0.9 && new Set(nos).size === nos.length;
  return [...rows].sort((a, b) => (numbered ? (a.part_no ?? 1e9) - (b.part_no ?? 1e9) : 0) || byDay(a, b));
}

/** The extra label of a row on a page that is not in date order by itself: the day it was posted. */
export function postedX(r: RecordingDetail): [string, string] | null {
  if (!posted(r)) return null;
  const l = dateLabel(posted(r), 'day');
  return [l.en, l.he];
}

export function list(ctx: SiteCtx, rows: RecordingDetail[], o: { x?: (r: RecordingDetail) => [string, string] | null; toolbar?: boolean } = {}): string {
  return ctx.list(rows, { x: o.x ?? postedX, toolbar: o.toolbar ?? false, oneSpeaker: true });
}

export function groupBy<K>(rows: RecordingDetail[], key: (r: RecordingDetail) => K): Map<K, RecordingDetail[]> {
  const m = new Map<K, RecordingDetail[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
}

// --- the daily class ---------------------------------------------------------------------------------------

export interface Course { id: string; s: Series | undefined; rows: RecordingDetail[]; from: string; author: string | null; piece: string | null }

function most(xs: (string | undefined)[]): string | null {
  const n = new Map<string, number>();
  for (const x of xs) if (x) n.set(x, (n.get(x) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] * 2 > xs.length ? top[0] : null;
}

/** His courses in the order they began. */
export function courses(ctx: SiteCtx): Course[] {
  return ctx.cache('df:courses', () => {
    const m = groupBy(ctx.rows.filter((r) => r.src === 'dalfin' && r.series_id !== null && !isNiggun(r)), (r) => r.series_id as string);
    return [...m]
      .filter(([, rs]) => rs.filter((r) => r.topics.length).length * 2 <= rs.length)
      .map(([id, rs]): Course => {
        const rows = inOrder(rs);
        const piece = rows[0]?.piece_sid ?? null;
        return { id, s: ctx.model.series.get(id), rows, from: rows.map(posted).filter((d) => d).sort()[0] ?? '', author: most(rows.map((r) => r.rebbe[0])), piece: piece && rows.every((r) => r.piece_sid === piece) ? piece : null };
      })
      .sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id));
  });
}

export const isFarbrengen = (r: RecordingDetail): boolean => r.genre.includes('genre:farbrengen');

export const isNiggun = (r: RecordingDetail): boolean => r.genre.includes('genre:niggun');

/** Classes of the daily class that the data puts in no course. */
export function loose(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('df:loose', () => {
    const on = new Set(courses(ctx).flatMap((c) => c.rows));
    return ctx.rows.filter((r) => r.src === 'dalfin' && !on.has(r) && !isFarbrengen(r) && !r.topics.length && (r.work.length > 0 || r.genre.includes('genre:maamar'))).sort(byPosted);
  });
}

export function daily(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('df:daily', () => [...courses(ctx).flatMap((c) => c.rows), ...loose(ctx)]);
}

export const courseHref = (ctx: SiteCtx, c: Course): string => ctx.href('site:course', () => true, { course: c.id }) as string;
/** The course's name as the data has it (`Series.name`). */
export const courseText = (c: Course): string => c.s?.name || c.s?.label || c.id;
export const courseName = (c: Course): string => `<span dir="auto">${esc(courseText(c))}</span>`;

/** An hours bar fed by the listener's own marks (kept on the device). */
export function progress(ctx: SiteCtx, key: string, rows: RecordingDetail[]): string {
  const total = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  const ids = ctx.shard(key, { ids: rows.map((r) => r.id), d: rows.map((r) => r.duration_s ?? 0) });
  return `<div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(ctx.stats(rows).h)} ${ctx.t('hoursHeard')}</span></div>`;
}

export function classes(ctx: SiteCtx, n: number): string {
  return `${num(n)} ${ctx.b(n === 1 ? { en: 'class', he: 'שיעור' } : { en: 'classes', he: 'שיעורים' })}`;
}

/** The maamarim collection's key of a piece (`/maamarim/m/<key>/`). */
export function maamarKey(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

// --- farbrengens -------------------------------------------------------------------------------------------

/** His farbrengens; a class of a course is not one, whatever its genre. */
export function farbrengenRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('df:farb', () => {
    const on = new Set(daily(ctx));
    return ctx.rows.filter((r) => isFarbrengen(r) && !on.has(r));
  });
}

/** The day a row is for: its first `cal` in the order of the year, a month dropped when one of its days is there. */
export function dayOf(ctx: SiteCtx, r: RecordingDetail): string | null {
  const parents = new Set(r.cal.map((c) => ctx.subject(c)?.parent));
  return r.cal.filter((c) => !parents.has(ctx.subject(c)?.i)).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))[0] ?? null;
}

/** The month key (`03`) of a day or month sid, null for a season. */
export function monthOf(ctx: SiteCtx, sid: string): string | null {
  const s = ctx.subject(sid);
  if (!s) return null;
  if (s.cal_kind === 'month') return ctx.sectionKey(sid);
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p?.cal_kind === 'month' ? ctx.sectionKey(p.sid) : null;
}

export function calRank(ctx: SiteCtx, sid: string): number {
  const mk = monthOf(ctx, sid);
  const s = ctx.subject(sid);
  if (!s || mk === null) return 1e6 + (s?.ord ?? 0);
  return MONTH_ORDER.indexOf(mk) * 1000 + (s.cal_kind === 'month' ? 0 : 1 + s.ord);
}

export function yearHtml(y: number): string {
  return `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

// --- history and people ------------------------------------------------------------------------------------

export interface Room { key: string; label: Bilingual; playlists?: number[]; source?: string; rest?: boolean; first?: boolean; order?: 'series' }

/** The nigunim he sings and explains, newest first: a page of their own, not among the talks. */
export function nigunim(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('df:nigunim', () => {
    const on = new Set(daily(ctx));
    return ctx.rows.filter((r) => isNiggun(r) && !on.has(r)).sort((a, b) => byPosted(b, a));
  });
}

/** A list by the year posted, newest first. */
export function byYear(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ys = [...groupBy(rows, postedYear)].sort((a, b) => b[0].localeCompare(a[0]));
  const secs = ys.map(([y, r]) => ({ id: `y-${y}`, label: ctx.b({ en: `Posted in ${y}`, he: `פורסם ב־${y}` }), count: r.length, hours: ctx.stats(r).h, body: list(ctx, r) }));
  return `<div data-ms-queue>${sections(ctx, secs)}</div>`;
}

/** Every row that is not the daily class, a nigun or a farbrengen, and the farbrengens that are also talks on people. */
export function talkRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('df:talks', () => {
    const on = new Set(daily(ctx));
    return ctx.rows.filter((r) => !on.has(r) && !isNiggun(r) && (r.topics.length > 0 || !isFarbrengen(r)));
  });
}

/** The rooms of `/history/`; a talk in two of his playlists is in the first room listed that has one of them. */
export function rooms(ctx: SiteCtx): { room: Room; rows: RecordingDetail[] }[] {
  return ctx.cache('df:rooms', () => {
    const route = ctx.routes.find((r) => r.module === 'site:history' && !r.path.includes(':'));
    const defs = (route ? params(route)['rooms'] : []) as Room[];
    const left = new Set(talkRows(ctx));
    const out = [...defs].sort((a, b) => Number(!!a.rest) - Number(!!b.rest)).map((room) => {
      const rows = [...left].filter((r) => room.rest || (room.source !== undefined && r.src === room.source) || (r.drive?.playlists ?? []).some((p) => room.playlists?.includes(p.pn)));
      for (const r of rows) left.delete(r);
      return { room, rows: room.order === 'series' ? inOrder(rows) : rows.sort((a, b) => byPosted(b, a)) };
    });
    if (left.size) throw new Error(`dalfin: ${left.size} talks in no room`);
    return out.filter((x) => x.rows.length > 0);
  });
}

// --- the whole site ----------------------------------------------------------------------------------------

/** The rows of the page a home door opens. */
export function pageRows(ctx: SiteCtx, path: string): RecordingDetail[] {
  if (path === '/class/') return daily(ctx);
  if (path === '/farbrengens/') return farbrengenRows(ctx);
  if (path === '/history/') return talkRows(ctx);
  if (path === '/nigunim/') return nigunim(ctx);
  throw new Error(`dalfin: no count for door ${path}`);
}

/** Every recording is on a page: the build fails otherwise. */
export function checkReach(ctx: SiteCtx): void {
  ctx.cache('df:reach', () => {
    const on = new Set([...daily(ctx), ...farbrengenRows(ctx), ...talkRows(ctx), ...nigunim(ctx)]);
    const lost = ctx.rows.filter((r) => !on.has(r));
    if (lost.length) throw new Error(`dalfin: ${lost.length} recordings on no page (${lost.slice(0, 5).map((r) => r.id).join(', ')})`);
    return true;
  });
}
