/**
 * Helpers shared by the two teacher-archive sites, gurari and baras (MS12). Not a module:
 * no route names it. Everything comes from the detail rows' `teacher` object and
 * `series.json`'s teacher folders (the contract); nothing reads ../gurari or ../baras.
 * baras's modules import from here, so the two sites stay one code path.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export function bil(v: unknown): Bilingual | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return typeof o['he'] === 'string' && typeof o['en'] === 'string' ? { he: o['he'], en: o['en'] } : null;
}

/** A one-teacher site: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html.split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('');
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** Data text in its own isolate. */
export function dt(s: string | null | undefined): string {
  return s ? `<span dir="auto">${esc(s)}</span>` : '';
}

// --- duplicates --------------------------------------------------------------

/**
 * Files that are the same recording uploaded twice: the data marks the copies
 * (`teacher.duplicate_of`, the kept file's id; flag `teacher_duplicate`), and the lists and
 * feeds show the kept file only. Ids of the copies.
 */
export function copies(ctx: SiteCtx): Set<string> {
  return ctx.cache('t:copies', () => new Set(ctx.rows.filter((r) => r.teacher?.duplicate_of).map((r) => r.id)));
}

/** The selection without the copies. */
export function teacherRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('t:rows', () => {
    const c = copies(ctx);
    return ctx.rows.filter((r) => !c.has(r.id));
  });
}

/** A view of the context whose `rows` leave the copies out (for framework modules). */
export function withoutCopies(ctx: SiteCtx): SiteCtx {
  return ctx.cache('t:ctx', () => {
    const c = Object.create(ctx) as SiteCtx;
    Object.defineProperty(c, 'rows', { value: teacherRows(ctx) });
    return c;
  });
}

// --- dates -------------------------------------------------------------------

const HEB_MONTHS: Record<string, string> = { nissan: 'nisan', 'cheshvan': 'heshvan', tammuz: 'tamuz', teves: 'tevet', 'adar 1': 'adar i', 'adar 2': 'adar ii', iyar: 'iyar', sivan: 'sivan', elul: 'elul', tishrei: 'tishri', kislev: 'kislev', shevat: 'shevat', av: 'av' };
const hebFmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const hebMemo = new Map<string, string | null>();

/** "11 Nissan 5782" → "2022-04-12" (Gregorian, by search over the Hebrew year); null when not a full date. */
export function hebrewToIso(s: string): string | null {
  if (hebMemo.has(s)) return hebMemo.get(s) as string | null;
  let out: string | null = null;
  const m = /^(\d{1,2})\s+(.+?)\s+(5\d{3})$/.exec(s.trim());
  if (m) {
    const month = (m[2] as string).toLowerCase();
    const want = `${Number(m[1])} ${HEB_MONTHS[month] ?? month} ${m[3]}`;
    const y = Number(m[3]) - 3761;
    const d = new Date(Date.UTC(y - 1, 8, 1));
    for (let i = 0; i < 800 && out === null; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      if (hebFmt.format(d).toLowerCase() === want) out = d.toISOString().slice(0, 10);
    }
  }
  hebMemo.set(s, out);
  return out;
}

export interface RecDate { iso: string; time: string | null }

/** When the class was recorded: `recorded_date` (with the hh:mm a dictaphone file name carries), or a full Hebrew date. */
export function recDate(r: RecordingDetail): RecDate | null {
  const t = r.teacher;
  if (!t) return null;
  const tm = /(\d{4}-\d\d-\d\d)[ _T](\d\d)[:.](\d\d)/.exec(`${r.title} ${t.filename}`);
  if (t.recorded_date) return { iso: t.recorded_date, time: tm && tm[1] === t.recorded_date ? `${tm[2]}:${tm[3]}` : null };
  if (t.hebrew_date) {
    const iso = hebrewToIso(t.hebrew_date);
    if (iso) return { iso, time: null };
  }
  return null;
}

const enLong = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const heLong = new Intl.DateTimeFormat('he', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const enShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const heShort = new Intl.DateTimeFormat('he', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const enMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const heMonth = new Intl.DateTimeFormat('he', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** [en, he]: "Thursday, 7 January 2010, 08:29" / "7 Jan 2010". */
export function fmtDate(d: RecDate, style: 'long' | 'short' = 'long'): [string, string] {
  const x = at(d.iso);
  const time = d.time ? `, ${d.time}` : '';
  return style === 'long' ? [enLong.format(x) + time, heLong.format(x) + time] : [enShort.format(x), heShort.format(x)];
}

export function fmtMonth(iso: string): [string, string] {
  return [enMonth.format(at(iso)), heMonth.format(at(iso))];
}

// --- order -------------------------------------------------------------------

const natural = new Intl.Collator('he', { numeric: true, sensitivity: 'base' });
export const natCmp = (a: string, b: string): number => natural.compare(a, b);

/**
 * Course order: part number (natural: 2 before 10), its suffix (`a`, `b`), then the recording
 * date and time, then the title read naturally. Rows with no number follow the numbered ones.
 */
export function courseOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const key = (r: RecordingDetail) => {
    const d = recDate(r);
    return { p: r.teacher?.part_number ?? null, s: r.teacher?.part_suffix ?? '', d: d ? `${d.iso} ${d.time ?? ''}` : '', t: r.title };
  };
  const k = new Map(rows.map((r) => [r.id, key(r)]));
  return [...rows].sort((a, b) => {
    const x = k.get(a.id) as ReturnType<typeof key>;
    const y = k.get(b.id) as ReturnType<typeof key>;
    if (x.p !== y.p) return x.p === null ? 1 : y.p === null ? -1 : x.p - y.p;
    return natCmp(x.s, y.s) || (x.d && y.d ? x.d.localeCompare(y.d) : x.d ? -1 : y.d ? 1 : 0) || natCmp(x.t, y.t) || a.o - b.o;
  });
}

/**
 * When the file was put on Drive: `teacher.drive_modified_at` (the Last-Modified time Drive served
 * at sync; for a file not edited since, its upload time). The 98 gurari files whose catalog date
 * is 2026-03-09/10 were re-uploaded or moved in one sweep (docs/data-layer.md, teacher files), so
 * their Drive time says nothing about when the class was added: they count as undated. Baras files
 * carry no Drive time. Day only (the time is UTC, not the teacher's).
 */
export function addedDate(r: RecordingDetail): (RecDate & { at: string }) | null {
  const t = r.teacher;
  const at = t?.drive_modified_at;
  if (!t || !at || /^2026-03-(09|10)$/.test(t.drive_modified ?? '')) return null;
  return { iso: at.slice(0, 10), time: null, at };
}

/** Rows with a Drive upload time, newest first (the rest left out). */
export function newestAdded(rows: RecordingDetail[]): { r: RecordingDetail; d: RecDate }[] {
  return rows
    .map((r) => ({ r, d: addedDate(r) }))
    .filter((x): x is { r: RecordingDetail; d: RecDate & { at: string } } => x.d !== null)
    .sort((a, b) => b.d.at.localeCompare(a.d.at) || a.r.o - b.r.o);
}

/** Dated rows, newest first (undated left out). */
export function newestFirst(rows: RecordingDetail[]): { r: RecordingDetail; d: RecDate }[] {
  return rows
    .map((r) => ({ r, d: recDate(r) }))
    .filter((x): x is { r: RecordingDetail; d: RecDate } => x.d !== null)
    .sort((a, b) => `${b.d.iso} ${b.d.time ?? ''}`.localeCompare(`${a.d.iso} ${a.d.time ?? ''}`) || a.r.o - b.r.o);
}

// --- rows --------------------------------------------------------------------

/** "Shiur 23" / "שיעור 23" with the class's own reference (pages, chapter): the row's extra label. */
export function partX(r: RecordingDetail, opts: { date?: boolean } = {}): [string, string] | null {
  const t = r.teacher;
  if (!t) return null;
  const en: string[] = [];
  const he: string[] = [];
  if (t.part_ref) {
    en.push(t.part_ref);
    he.push(t.part_ref);
  }
  const d = opts.date !== false ? recDate(r) : null;
  if (d) {
    const [e, h] = fmtDate(d, 'short');
    en.push(e);
    he.push(h);
  }
  return en.length ? [en.join(' · '), he.join(' · ')] : null;
}

/** A row with its shiur number in a circle (the register look); `x` as ctx.row. */
export function numberedRow(ctx: SiteCtx, r: RecordingDetail, x: [string, string] | null, n?: string | null): string {
  const html = ctx.row(r, x);
  const no = n === undefined ? (r.teacher?.part_number !== null && r.teacher?.part_number !== undefined ? `${r.teacher.part_number}${r.teacher.part_suffix ?? ''}` : null) : n;
  if (!no) return html;
  return html.replace('<div class="ms-row-main">', `<div class="ms-row-main"><span class="t-no" aria-hidden="true">${esc(no)}</span>`);
}

/** A playable list of numbered rows (the same wrapper as ctx.list, so Play all and the queue work). */
export function numberedList(ctx: SiteCtx, rows: RecordingDetail[], x: (r: RecordingDetail) => [string, string] | null, opts: { toolbar?: boolean; n?: (r: RecordingDetail) => string | null } = {}): string {
  if (!rows.length) return '';
  const items = rows.map((r) => numberedRow(ctx, r, x(r), opts.n ? opts.n(r) : undefined)).join('');
  const bar = opts.toolbar !== false && rows.length > 1 && rows.some((r) => r.play)
    ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`
    : '';
  return `<div class="ms-listwrap">${bar}<ul class="ms-list t-register" data-ms-list>${items}</ul></div>`;
}

// --- series (teacher folders) -------------------------------------------------

/** The folder's own name with a leading sort number ("5. ביום השמיני תרס"ו") dropped. */
export function seriesName(s: Series): string {
  const raw = s.teacher?.series ?? s.label_parts[s.label_parts.length - 1] ?? s.label;
  return raw.replace(/^\d+\.\s*/, '').trim() || raw;
}

/** The leading sort number of a folder name, for ordering inside a collection. */
export function seriesNo(s: Series): number | null {
  const m = /^(\d+)\.\s/.exec(s.teacher?.series ?? '');
  return m ? Number(m[1]) : null;
}

/** Selection rows per teacher folder, in course order. */
export function seriesRows(ctx: SiteCtx): Map<string, RecordingDetail[]> {
  return ctx.cache('t:seriesRows', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of teacherRows(ctx)) if (r.series_id) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
    for (const [k, v] of m) m.set(k, courseOrder(v));
    return m;
  });
}

export function langOf(rows: RecordingDetail[]): 'he' | 'yi' | 'en' | null {
  const c = new Map<string, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  let best: string | null = null;
  for (const [k, v] of c) if (best === null || v > (c.get(best) ?? 0)) best = k;
  return best as 'he' | 'yi' | 'en' | null;
}

export const TRACKS: Record<string, { key: string; label: Bilingual; long: Bilingual }> = {
  'עיון': { key: 'iyun', label: { en: 'Iyun', he: 'עיון' }, long: { en: 'Iyun: in depth', he: 'עיון: לימוד בעיון' } },
  'גירסא': { key: 'girsa', label: { en: 'Girsa', he: 'גירסא' }, long: { en: 'Girsa: a straight reading', he: 'גירסא: לימוד כסדרו' } },
};

export function trackTag(ctx: SiteCtx, track: string | null | undefined): string {
  if (!track) return '';
  const t = TRACKS[track];
  return t ? `<span class="t-track" data-track="${t.key}">${ctx.b(t.label)}</span>` : `<span class="t-track">${dt(track)}</span>`;
}

/** The folder's track (all its rows share one; null when none). */
export function seriesTrack(rows: RecordingDetail[]): string | null {
  return rows.find((r) => r.teacher?.track)?.teacher?.track ?? null;
}

/** "Missing: 4, 7" from the folder's part range. */
export function gapsHtml(ctx: SiteCtx, s: Series): string {
  const miss = s.teacher?.missing_parts ?? [];
  if (!miss.length) return '';
  return `<p class="ms-missing">${bi('Not in the folder', 'חסרים בתיקייה')}: ${miss.map((n) => num(n)).join(', ')}</p>`;
}

/** Short plain-language notes from the audio sync's warnings, with counts. */
export function warningNotes(rows: RecordingDetail[]): [string, string][] {
  let clipped = 0;
  let up = 0;
  let noisy = 0;
  const rates = new Set<string>();
  for (const r of rows) {
    const w = r.teacher?.warnings ?? [];
    if (w.some((x) => /clipped|true peak/.test(x))) clipped++;
    const u = w.map((x) => /source is (\d+) Hz; upsampled/.exec(x)?.[1]).find(Boolean);
    if (u) {
      up++;
      rates.add(`${Number(u) / 1000} kHz`);
    }
    if (w.some((x) => /noisy source/.test(x))) noisy++;
  }
  const out: [string, string][] = [];
  if (clipped) out.push([`${clipped} clipped at the source (the recorder was overloaded)`, `${clipped} עם עיוות בהקלטה המקורית`]);
  if (up) out.push([`${up} recorded at a low sample rate (${[...rates].sort().join(', ')})`, `${up} הוקלטו באיכות דגימה נמוכה (${[...rates].sort().join(', ')})`]);
  if (noisy) out.push([`${noisy} with background noise`, `${noisy} עם רעשי רקע`]);
  return out;
}

// --- links -------------------------------------------------------------------

export function miniUrl(ctx: SiteCtx, path: string): string {
  return `https://${ctx.model.site.sites.mini.host}${ctx.base}${path}`;
}

export function archiveSpeakerUrl(ctx: SiteCtx, id: number): string | null {
  const s = ctx.model.speakers.get(id);
  return s ? `https://${ctx.model.site.sites.archive.host}${s.path}` : null;
}

/** The site-relative route whose module and params match. */
export function findRoute(ctx: SiteCtx, module: string, pred: (p: Params) => boolean = () => true): RouteConfig | undefined {
  return ctx.routes.find((r) => r.module === module && pred((r.params ?? {}) as Params));
}

// --- podcast feeds -----------------------------------------------------------
//
// Feeds are static files written with the framework's `ctx.file`; the site feed is announced in
// every page's head with `ctx.alternate` (home's pages()).

export function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Feed artwork: `<site>/assets/podcast.png`, written once as `/<slug>/podcast.png`. */
function artwork(ctx: SiteCtx): string | null {
  return ctx.cache('t:artwork', () => {
    const src = join(dirname(ctx.contentDir), 'assets', 'podcast.png');
    if (!existsSync(src)) return null;
    ctx.file('/podcast.png', readFileSync(src));
    return miniUrl(ctx, '/podcast.png');
  });
}

export interface FeedSpec {
  /** Site-relative path of the feed file: `/s/g-123/feed.xml`. */
  path: string;
  /** Site-relative path of the page it belongs to. */
  page: string;
  title: string;
  description: string;
  rows: RecordingDetail[];
  /** Serial (a course in order, episode numbers) or episodic (newest first). */
  serial: boolean;
  episode?: (r: RecordingDetail, i: number) => number | null;
}

/**
 * Writes an RSS 2.0 feed with iTunes tags. Enclosures are the R2 files only
 * (`chassidus.torahlearningtools.com`); a row without an R2 play source is left out.
 * The enclosure length is estimated from the bitrate and duration (the catalog has no byte sizes).
 * Returns the feed's absolute href on the site, or null when no feed was written.
 */
export function writeFeed(ctx: SiteCtx, f: FeedSpec): string | null {
  const audioHost = ctx.model.site.audio_host;
  const items = f.rows.filter((r) => r.play && r.play.src === 'r2' && new URL(r.play.url).host === audioHost);
  if (!items.length) return null;
  const sp = items[0]?.speaker_id !== null && items[0]?.speaker_id !== undefined ? ctx.model.speakers.get(items[0].speaker_id) : undefined;
  const author = sp?.name_en ?? sp?.name_he ?? ctx.site.name.en;
  const lang = langOf(items) ?? 'en';
  const img = artwork(ctx);
  const link = miniUrl(ctx, f.page);
  const self = miniUrl(ctx, f.path);
  const it = items.map((r, i) => {
    const p = r.play as NonNullable<RecordingDetail['play']>;
    // pubDate: when the file went up on Drive, else when it was recorded.
    const d = addedDate(r) ?? recDate(r);
    const bytes = r.duration_s && p.kbps ? Math.round((r.duration_s * p.kbps * 1000) / 8) : 0;
    const ep = f.episode ? f.episode(r, i) : null;
    const desc = [r.teacher?.part_ref, r.teacher?.series ?? null, r.teacher?.collection ?? null].filter(Boolean).join(' · ') || r.title;
    return [
      '<item>',
      `<title>${xml(r.title.trim() || r.id)}</title>`,
      `<description>${xml(desc)}</description>`,
      `<link>${xml(ctx.archiveUrl(r.id))}</link>`,
      `<guid isPermaLink="false">${xml(`tlt:${r.id}`)}</guid>`,
      `<enclosure url="${xml(p.url)}" length="${bytes}" type="${xml(p.mime)}"/>`,
      d ? `<pubDate>${new Date(`${d.iso}T${d.time ?? '12:00'}:00Z`).toUTCString()}</pubDate>` : '',
      r.duration_s ? `<itunes:duration>${r.duration_s}</itunes:duration>` : '',
      ep !== null && ep > 0 ? `<itunes:episode>${ep}</itunes:episode>` : '',
      '<itunes:episodeType>full</itunes:episodeType>',
      '<itunes:explicit>false</itunes:explicit>',
      '</item>',
    ].filter(Boolean).join('\n');
  });
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${xml(f.title)}</title>`,
    `<link>${xml(link)}</link>`,
    `<atom:link href="${xml(self)}" rel="self" type="application/rss+xml"/>`,
    `<description>${xml(f.description)}</description>`,
    `<language>${lang}</language>`,
    '<generator>chassidus-archive mini-sites</generator>',
    img ? `<image><url>${xml(img)}</url><title>${xml(f.title)}</title><link>${xml(link)}</link></image>` : '',
    `<itunes:author>${xml(author)}</itunes:author>`,
    `<itunes:summary>${xml(f.description)}</itunes:summary>`,
    img ? `<itunes:image href="${xml(img)}"/>` : '',
    '<itunes:category text="Religion &amp; Spirituality"><itunes:category text="Judaism"/></itunes:category>',
    '<itunes:explicit>false</itunes:explicit>',
    `<itunes:type>${f.serial ? 'serial' : 'episodic'}</itunes:type>`,
    ...it,
    '</channel>',
    '</rss>',
    '',
  ].filter(Boolean).join('\n');
  return ctx.file(f.path, body);
}

/** The feed and download line under a course heading. */
export function feedLine(ctx: SiteCtx, href: string | null, extra = ''): string {
  const feed = href
    ? `<a class="t-feed" href="${esc(href)}" type="application/rss+xml"><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3a16 16 0 0 1 16 16h-3A13 13 0 0 0 5 6zm0 6a10 10 0 0 1 10 10h-3a7 7 0 0 0-7-7zm2 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg> ${bi('Podcast feed', 'פיד פודקאסט')}</a>`
    : '';
  if (!feed && !extra) return '';
  return `<p class="t-tools">${feed}${extra}</p>`;
}
