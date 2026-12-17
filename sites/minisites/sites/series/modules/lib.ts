/**
 * Helpers shared by the series site's modules (not a module: no route names it).
 *
 * A *course* is one unified series (`series.json`, kind "series", src hm/otzer) with its
 * canonical rows. Courses of 20 h or more are the catalogue; 10–20 h are "shorter courses".
 * Hours, counts, gaps and orders are all computed here from dist/data/v1 at build time.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Bilingual, LangCode, RecordingDetail, Series, SeriesSegment } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { DEFAULT_OUT } from '../../../build/paths';
import { select, type TopSelect } from '../../../build/select';
import { hebNum, hours, num } from '../../../framework/shared/format';
import { PAGE_BYTES, PAGE_SIZE, rowBytes } from '../../../framework/modules/util';
import { GROUP_MIN } from '../../../framework/modules/outline';

export type Params = Record<string, unknown>;
export const params = (route: RouteConfig): Params => (route.params ?? {}) as Params;
export const numP = (p: Params, k: string, d: number): number => (typeof p[k] === 'number' ? (p[k] as number) : d);

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE_DIR = resolve(HERE, '..');

/** Thresholds in seconds: the catalogue (20 h) and the shorter courses (10 h). */
export const LONG_S = 20 * 3600;
export const SHORT_S = 10 * 3600;
/** An otzer group with more classes than this is shown as a library of sub-courses. */
export const LIBRARY_CLASSES = 40;

// --- stations and classes ------------------------------------------------------

export type Station =
  | { kind: 'row'; r: RecordingDetail; part: number | null }
  /** A series member that is a tier-A copy; its canonical row is listed elsewhere. */
  | { kind: 'copy'; r: RecordingDetail; canon: RecordingDetail | null; part: number | null }
  /** A part number missing from the recording set. */
  | { kind: 'gap'; part: number };

export interface ClassGroup {
  key: string;
  /** Class title as the source gives it (a data string), or null. */
  title: string | null;
  stations: Station[];
  /** Canonical rows in station order. */
  rows: RecordingDetail[];
  gaps: number;
}

export interface Course {
  id: string;
  s: Series;
  /** Canonical rows in course order (the listed classes). */
  rows: RecordingDetail[];
  classes: ClassGroup[];
  seconds: number;
  gaps: number;
  copies: number;
  /** Share of canonical rows with a part number. */
  numbered: number;
  library: boolean;
  l: LangCode | null;
  speaker: number | null;
  work: string | null;
  /** Rail colour 1–6: hash(ser_id) mod 6. */
  line: number;
  long: boolean;
}

/** FNV-1a of the series id → line 1–6. */
export function lineOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 6) + 1;
}

function classKey(r: RecordingDetail): string {
  if (r.src === 'otzer' && r.ids.otzer_shiur_id !== null) return `o${r.ids.otzer_shiur_id}`;
  const u = r.units[0];
  return u ? `u${u.uid}` : `r${r.id}`;
}

function classTitle(ctx: SiteCtx, key: string, members: RecordingDetail[]): string | null {
  const first = members[0];
  if (!first) return null;
  let t: string | null = null;
  if (key.startsWith('u') || key.startsWith('o')) {
    const uid = first.units.find((u) => `u${u.uid}` === key || first.src === 'otzer')?.uid;
    t = uid !== undefined ? (ctx.model.units.get(uid)?.title ?? null) : null;
  }
  // A class's title is `units.json` `title`: the data drops otzer's part-1 marker (`title_method`).
  t ??= first.title;
  return t.trim() || null;
}

function ordIn(r: RecordingDetail, key: string): number | null {
  for (const u of r.units) if (`u${u.uid}` === key || (key.startsWith('o') && r.src === 'otzer')) return u.ord;
  return null;
}

function langOf(rows: RecordingDetail[]): LangCode | null {
  const c = new Map<LangCode, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  let best: LangCode | null = null;
  for (const [l, n] of c) if (best === null || n > (c.get(best) ?? 0)) best = l;
  return best;
}

function buildCourse(ctx: SiteCtx, s: Series, canon: RecordingDetail[]): Course {
  const pos = new Map(s.r.map((o, i) => [o, i]));
  const canonIds = new Set(canon.map((r) => r.id));
  // Every member of the series (copies too), so a part filed elsewhere is not called a gap.
  const members = s.r.map((o) => ctx.model.rows[o]).filter((r): r is RecordingDetail => r !== undefined);
  for (const r of canon) if (!pos.has(r.o)) members.push(r);
  const groups = new Map<string, RecordingDetail[]>();
  for (const r of members) {
    if (!canonIds.has(r.id) && r.canonical) continue; // a canonical row of another series: not ours
    const k = classKey(r);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const first = (l: RecordingDetail[]) => Math.min(...l.map((r) => pos.get(r.o) ?? 1e9));
  const ordered = [...groups].sort((a, b) => first(a[1]) - first(b[1]));
  const classes: ClassGroup[] = [];
  let gaps = 0;
  let copies = 0;
  for (const [key, ms] of ordered) {
    const st = (r: RecordingDetail): Station => {
      if (canonIds.has(r.id)) return { kind: 'row', r, part: r.part_no };
      copies++;
      const c = r.cluster ? (ctx.model.byId.get(r.cluster.canonical) ?? null) : null;
      return { kind: 'copy', r, canon: c, part: r.part_no };
    };
    const allNumbered = ms.every((r) => r.part_no !== null && r.part_no > 0);
    const maxPart = allNumbered ? Math.max(...ms.map((r) => r.part_no as number)) : 0;
    const missing: number[] = [];
    if (allNumbered) {
      const have = new Set(ms.map((r) => r.part_no as number));
      for (let p = 1; p <= maxPart; p++) if (!have.has(p)) missing.push(p);
    }
    // Numbering that is mostly holes is not a numbering (e.g. parts 25 and 53 of an unnumbered set).
    const trust = allNumbered && missing.length <= ms.length * 2 + 2;
    let stations: Station[];
    if (trust) {
      const byPart = [...ms].sort((a, b) => (a.part_no as number) - (b.part_no as number) || (ordIn(a, key) ?? 0) - (ordIn(b, key) ?? 0) || (pos.get(a.o) ?? 0) - (pos.get(b.o) ?? 0));
      stations = [];
      let i = 0;
      for (let p = 1; p <= maxPart; p++) {
        let any = false;
        while (i < byPart.length && byPart[i]?.part_no === p) {
          stations.push(st(byPart[i] as RecordingDetail));
          i++;
          any = true;
        }
        if (!any) stations.push({ kind: 'gap', part: p });
      }
      gaps += missing.length;
    } else {
      const byOrd = [...ms].sort((a, b) => (ordIn(a, key) ?? 1e6) - (ordIn(b, key) ?? 1e6) || (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || (pos.get(a.o) ?? 0) - (pos.get(b.o) ?? 0));
      stations = byOrd.map(st);
    }
    const rows = stations.flatMap((x) => (x.kind === 'row' ? [x.r] : []));
    if (!rows.length && !stations.some((x) => x.kind === 'copy')) continue;
    classes.push({ key, title: classTitle(ctx, key, ms), stations, rows, gaps: trust ? missing.length : 0 });
  }
  const rows = classes.flatMap((c) => c.rows);
  const seconds = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  const sp = new Map<number, number>();
  for (const r of rows) if (r.speaker_id !== null) sp.set(r.speaker_id, (sp.get(r.speaker_id) ?? 0) + 1);
  const speaker = s.speaker_id ?? ([...sp].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
  return {
    id: s.id,
    s,
    rows,
    classes,
    seconds,
    gaps,
    copies,
    numbered: rows.length ? rows.filter((r) => r.part_no !== null).length / rows.length : 0,
    library: s.src === 'otzer' && (s.units ?? 0) > LIBRARY_CLASSES,
    l: langOf(rows),
    speaker,
    work: s.work,
    line: lineOf(s.id),
    long: seconds >= LONG_S,
  };
}

/** Every course of 10 h or more (canonical rows of the site's `select.sources`: hm + otzer), longest first. */
export function allCourses(ctx: SiteCtx): Course[] {
  return ctx.cache('sr:courses', () => {
    // The sources the site pins (site.json `sources_note`), not the default: chasidut.net's courses wait for a replan.
    const canon = select(ctx.model.rows, { sources: (ctx.site.select as TopSelect).sources }, ctx.env);
    const by = new Map<string, RecordingDetail[]>();
    for (const r of canon) if (r.series_id) by.set(r.series_id, [...(by.get(r.series_id) ?? []), r]);
    const out: Course[] = [];
    for (const [id, rs] of by) {
      const s = ctx.model.series.get(id);
      if (!s || s.kind !== 'series') continue;
      if (rs.reduce((a, r) => a + (r.duration_s ?? 0), 0) < SHORT_S) continue;
      out.push(buildCourse(ctx, s, rs));
    }
    out.sort((a, b) => b.seconds - a.seconds || a.id.localeCompare(b.id));
    // The site's `select` names the 20 h series so the registry counts them; say when it drifts.
    const sel = new Set(ctx.rows.map((r) => r.series_id));
    const long = out.filter((c) => c.long);
    const drift = long.filter((c) => !sel.has(c.id)).map((c) => c.id);
    const extra = [...sel].filter((id) => id && !long.some((c) => c.id === id));
    if (ctx.base === '/series' && (drift.length || extra.length)) {
      console.warn(`series: site.json select is out of date with the 20 h rule (missing ${drift.join(',') || '–'}; extra ${extra.join(',') || '–'}). The pages follow the rule; update select for the registry count.`);
    }
    return out;
  });
}

export const longCourses = (ctx: SiteCtx): Course[] => allCourses(ctx).filter((c) => c.long);
export const shortCourses = (ctx: SiteCtx): Course[] => allCourses(ctx).filter((c) => !c.long);
export function courseById(ctx: SiteCtx, id: string): Course | undefined {
  return ctx.cache('sr:byId', () => new Map(allCourses(ctx).map((c) => [c.id, c]))).get(id);
}

// --- labels --------------------------------------------------------------------

export interface Label { html: string; plain: Bilingual; qual: string }

/**
 * A course's display label: the sefer, then what tells it apart from the teacher's other
 * courses on it (HM: the path after the teacher's name, e.g. "Series 2"). The teacher and the
 * language are shown beside it, not in it. Otzer labels are `work | language | N classes`.
 */
export function courseLabel(ctx: SiteCtx, c: Course): Label {
  return ctx.cache(`sr:label:${c.id}`, () => {
    const s = c.s;
    const sub = c.work ? ctx.subject(c.work) : undefined;
    const workHe = sub?.label_he ?? null;
    const workEn = sub?.label_en ?? workHe;
    // HM: the categories under the teacher's (the series' own path, typed in the data); with no
    // work, the category above the teacher too. The root is the library, shown as the language.
    let rest: SeriesSegment[] = [];
    const segs = s.src === 'hm' ? (s.segments ?? []) : [];
    const at = segs.findIndex((x) => x.seg === 'speaker');
    if (at >= 0) {
      rest = segs.slice(at + 1);
      if (!c.work && at > 1) rest = [segs[at - 1] as SeriesSegment, ...rest];
    }
    const html: string[] = [];
    const he: string[] = [];
    const en: string[] = [];
    if (c.work) {
      html.push(ctx.subjectHtml(c.work));
      he.push(workHe ?? c.work);
      en.push(workEn ?? c.work);
    }
    const qual: string[] = [];
    for (const x of rest) {
      if (x.seg === 'series' && s.series_no != null) {
        const n = s.series_no;
        const tail = s.series_note ?? '';
        const q = `${bi(`Series ${n}`, `סדרה ${n}`)}${tail ? ` <span dir="auto">${esc(tail)}</span>` : ''}`;
        html.push(q);
        qual.push(q);
        he.push(`סדרה ${n}${tail ? ` ${tail}` : ''}`);
        en.push(`Series ${n}${tail ? ` ${tail}` : ''}`);
      } else {
        const q = `<span dir="auto">${esc(x.label)}</span>`;
        html.push(q);
        qual.push(q);
        he.push(x.label);
        en.push(x.label);
      }
    }
    if (!html.length) {
      html.push(`<span dir="auto">${esc(s.label)}</span>`);
      he.push(s.label);
      en.push(s.label);
    }
    const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
    return { html: html.join(sep), plain: { he: he.join(' · '), en: en.join(' · ') }, qual: qual.join(sep) };
  });
}

/** URL segment of a work sid: `work:tanya/likkutei_amarim` → `tanya-likkutei-amarim`. */
export function workKey(sid: string): string {
  return sid.replace(/^work:/, '').replace(/[/_]+/g, '-').toLowerCase();
}

export function courseHref(ctx: SiteCtx, id: string): string | null {
  return ctx.href('site:course', () => true, { series: id });
}
export function seferHref(ctx: SiteCtx, work: string | null): string | null {
  return work ? ctx.href('site:shelf', (p) => p['by'] === 'work', { work: workKey(work) }) : null;
}
export function teacherHref(ctx: SiteCtx, sp: number | null): string | null {
  return sp !== null ? ctx.href('site:shelf', (p) => p['by'] === 'speaker', { speaker: String(sp) }) : null;
}

export function link(href: string | null, inner: string, cls = ''): string {
  return href ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}">${inner}</a>` : inner;
}

export const T = {
  classes: ['classes', 'שיעורים'] as [string, string],
  class1: ['class', 'שיעור'] as [string, string],
  courses: ['courses', 'קורסים'] as [string, string],
  hoursShort: ['h', "ש'"] as [string, string],
  minShort: ['min', "דק'"] as [string, string],
  avg: ['avg. class', 'שיעור ממוצע'] as [string, string],
  avgH: ['Avg. class', 'שיעור ממוצע'] as [string, string],
  gaps: ['missing parts', 'חלקים חסרים'] as [string, string],
  noGaps: ['no missing parts', 'אין חלקים חסרים'] as [string, string],
  unnumbered: ['not numbered', 'ללא מספור'] as [string, string],
  course: ['Course', 'קורס'] as [string, string],
  teacher: ['Teacher', 'מגיד שיעור'] as [string, string],
  sefer: ['Sefer', 'ספר'] as [string, string],
  language: ['Language', 'שפה'] as [string, string],
  length: ['Length', 'אורך'] as [string, string],
  hoursH: ['Hours', 'שעות'] as [string, string],
  classesH: ['Classes', 'שיעורים'] as [string, string],
  gapsH: ['Missing parts', 'חלקים חסרים'] as [string, string],
  yours: ['You', 'אתם'] as [string, string],
  library: ['Library', 'ספרייה'] as [string, string],
};
export const t2 = (x: [string, string]): string => bi(x[0], x[1]);

/** "12.5 h" for the hours of a course (tabular numerals). */
export function hoursHtml(seconds: number): string {
  return `<span class="num">${num(hours(seconds))}</span>`;
}
/** Average class length in minutes. */
export function avgMin(c: Course): number {
  return c.rows.length ? Math.round(c.seconds / c.rows.length / 60) : 0;
}

export function langHtml(ctx: SiteCtx, l: LangCode | null): string {
  return l ? ctx.t(l) : '';
}

export function speakerLink(ctx: SiteCtx, sp: number | null): string {
  return sp === null ? ctx.t('noSpeaker') : link(teacherHref(ctx, sp), ctx.speakerHtml(sp));
}

/** "Part 3" with Hebrew letters in Hebrew chrome. */
export function partHtml(n: number): string {
  return `<span class="ui-en">Part ${n}</span><span class="ui-he" lang="he" dir="rtl">חלק ${hebNum(n)}</span>`;
}

// --- pace ------------------------------------------------------------------------

export const PACES = [15, 30, 45, 60, 90];

/** How long `seconds` of listening takes at `min` minutes a day, as [en, he]. */
export function paceText(seconds: number, min: number): [string, string] {
  const days = Math.ceil(seconds / (min * 60));
  if (days <= 0) return ['done', 'הושלם'];
  if (days < 60) return [`${days} days`, `${days} ימים`];
  const months = days / 30.44;
  if (months < 24) return [`${Math.round(months)} months`, `${Math.round(months)} חודשים`];
  const y = Math.round((days / 365.25) * 10) / 10;
  return [`${y} years`, `${y} שנים`];
}

// --- client --------------------------------------------------------------------

/**
 * The site's small browser script: the pace presets from what is left, and the home's
 * "continue" row with the tables' "You" column. Next-up, "mark heard", sorting and the progress
 * file are the framework's hooks. It reads the framework's own progress store (localStorage
 * `tlt:ms:series:done:<id>`), so the framework's counters and these views always agree. Written once per build next to the theme, as `/series/_/series.<hash>.js`
 * (same origin, so the CSP's script-src 'self' allows it). Null in story builds.
 */
export function clientScript(ctx: SiteCtx): string | null {
  return ctx.cache('sr:client', () => {
    if (ctx.base !== `/${ctx.site.slug}`) return null;
    const src = readFileSync(join(SITE_DIR, 'client', 'series.js'), 'utf8');
    const name = `series.${createHash('sha256').update(src).digest('hex').slice(0, 10)}.js`;
    const i = process.argv.indexOf('--out');
    const out = resolve(i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : DEFAULT_OUT);
    const file = join(out, ctx.site.slug, '_', name);
    if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, src);
    return `${ctx.base}/_/${name}`;
  });
}

export function scriptTag(ctx: SiteCtx): string {
  const u = clientScript(ctx);
  return u ? `<script type="module" src="${esc(u)}"></script>` : '';
}

/**
 * Shards for progress: `ids-<id>` (flat ids, for the framework's [data-ms-ids] counter) and
 * `c-<id>` ({p: ids per page, u: URL of each page, d: seconds per id in order}) for next-up (series.js)
 * and the pace line.
 */
export function courseShards(ctx: SiteCtx, c: Course, pages: string[][], urls: string[]): { ids: string; c: string } {
  return ctx.cache(`sr:shards:${c.id}`, () => ({
    ids: ctx.shard(`ids-${c.id}`, c.rows.map((r) => r.id)),
    c: ctx.shard(`c-${c.id}`, { p: pages, u: urls, d: pages.flat().map((id) => ctx.model.byId.get(id)?.duration_s ?? 0) }),
  }));
}

// --- paging ----------------------------------------------------------------------

export interface PageChunk { ci: number; stations: Station[]; cont: boolean; start: number }

/**
 * Listed classes per page at most (the framework's 200: a course of up to 400 classes is one or
 * two pages, AGENTS.md "Pagination and counts"). Gap and copy stations do not count as rows.
 */
export const PAGE_STATIONS = PAGE_SIZE;

/**
 * Pages of classes `from`..`to` (inclusive): classes in order, a class longer than a page split
 * ("continued"). A class moves to a fresh page when it would start in the last quarter of one,
 * but only when that does not add a page (the framework's chunkGroups rule).
 */
function fillPages(ctx: SiteCtx, c: Course, from: number, to: number): PageChunk[][] {
  const w = rowBytes(ctx);
  // Bytes of a station as course.ts renders it: a row is its list row (rowBytes already allows
  // for the part label); a gap or copy is one short line; a class heading (with a library's
  // own counter) about 700.
  const sb = (x: Station) => (x.kind === 'row' ? w(x.r) : 400);
  const isRow = (x: Station) => (x.kind === 'row' ? 1 : 0);
  const classes = c.classes.slice(from, to + 1);
  const fill = (budget: number | null): PageChunk[][] => {
    const pages: PageChunk[][] = [];
    let cur: PageChunk[] = [];
    let n = 0;
    let bytes = 0;
    let left = classes.reduce((a, cl) => a + cl.rows.length, 0);
    const flush = () => {
      if (cur.length) pages.push(cur);
      cur = [];
      n = 0;
      bytes = 0;
    };
    classes.forEach((cl, k) => {
      const ci = from + k;
      const size = cl.stations.length;
      const rows = cl.rows.length;
      if (budget !== null && n > 0 && n + rows > PAGE_STATIONS && PAGE_STATIONS - n < PAGE_STATIONS / 4 && left <= (budget - pages.length - 1) * PAGE_STATIONS) flush();
      let i = 0;
      while (i < size) {
        const start = i;
        bytes += 700;
        while (i < size && (n < PAGE_STATIONS || !isRow(cl.stations[i] as Station)) && (n === 0 || bytes + sb(cl.stations[i] as Station) <= PAGE_BYTES)) {
          bytes += sb(cl.stations[i] as Station);
          n += isRow(cl.stations[i] as Station);
          i++;
        }
        if (i > start) cur.push({ ci, stations: cl.stations.slice(start, i), cont: start > 0, start });
        if (i < size) flush();
      }
      left -= rows;
    });
    flush();
    return pages;
  };
  const tight = fill(null);
  if (!tight.length) return [[]];
  const moved = fill(tight.length);
  return moved.length <= tight.length ? moved : tight;
}

/**
 * One URL of a course. A course with volume headings (courseVolumes) is an overview page that
 * lists its volumes, then one page per volume (`v<k>/`, split at `v<k>/page/2/` past 200
 * classes); any other course is one page, or two (`page/2/`) past 200 classes (DESIGN §3,
 * collections #4: one page per volume over 200 rows).
 */
export interface CoursePage {
  /** Path after the course's base: '' | 'page/2/' | 'v3/' | 'v3/page/2/'. */
  sub: string;
  /** Index in courseVolumes, or null. */
  vol: number | null;
  /** Page within the volume (or the course), 1-based, and how many. */
  page: number;
  pages: number;
  chunks: PageChunk[];
  overview: boolean;
}

export function coursePages(ctx: SiteCtx, c: Course): CoursePage[] {
  return ctx.cache(`sr:cpages:${c.id}`, () => {
    const runs = courseVolumes(ctx, c);
    if (!runs) {
      const ps = fillPages(ctx, c, 0, c.classes.length - 1);
      return ps.map((chunks, i) => ({ sub: i === 0 ? '' : `page/${i + 1}/`, vol: null, page: i + 1, pages: ps.length, chunks, overview: false }));
    }
    const out: CoursePage[] = [{ sub: '', vol: null, page: 1, pages: 1, chunks: [], overview: true }];
    runs.forEach((v, k) => {
      const ps = fillPages(ctx, c, v.first, v.last);
      ps.forEach((chunks, i) => out.push({ sub: `v${k + 1}/${i === 0 ? '' : `page/${i + 1}/`}`, vol: k, page: i + 1, pages: ps.length, chunks, overview: false }));
    });
    return out;
  });
}

export function pageIds(ctx: SiteCtx, c: Course): string[][] {
  return pagesOf(ctx, c).map((pg) => pg.flatMap((ch) => ch.stations.flatMap((x) => (x.kind === 'row' ? [x.r.id] : []))));
}

/** Chunks per URL page (the overview has none). */
export function pagesOf(ctx: SiteCtx, c: Course): PageChunk[][] {
  return coursePages(ctx, c).map((p) => p.chunks);
}

/**
 * Every course for the home's "continue" row and the progress column of the tables:
 * `[[href, title en, title he, classes, [url of page 1, url of page 2 …], [ids of page 1], [ids of page 2] …], …]`.
 */
export function indexShard(ctx: SiteCtx): string {
  return ctx.cache('sr:index', () =>
    ctx.shard(
      'index',
      allCourses(ctx).map((c) => {
        const l = courseLabel(ctx, c);
        const sp = c.speaker !== null ? ctx.model.speakers.get(c.speaker) : undefined;
        const en = `${l.plain.en}${sp?.name_en ? ` · ${sp.name_en}` : ''}`;
        const he = `${l.plain.he}${sp?.name_he ? ` · ${sp.name_he}` : ''}`;
        const href = courseHref(ctx, c.id) ?? '';
        return [href, en, he, c.rows.length, coursePages(ctx, c).map((p) => href + p.sub), ...pageIds(ctx, c)];
      }),
    ),
  );
}

// --- volumes ---------------------------------------------------------------------

function depth(ctx: SiteCtx, sid: string): number {
  let d = 0;
  let s = ctx.subject(sid);
  while (s && s.parent !== null) {
    d++;
    s = ctx.model.subjects[s.parent];
  }
  return d;
}

/** The deepest section of a row, else its deepest work (the archive's series "volume"). */
function volumeOfRow(ctx: SiteCtx, r: RecordingDetail): string | null {
  for (const facet of [r.section, r.work]) {
    let best: string | null = null;
    let bd = -1;
    for (const sid of facet) {
      const d = depth(ctx, sid);
      if (d > bd) { best = sid; bd = d; }
    }
    if (best) return best;
  }
  return null;
}

/** Per class, the volume its first listed row is on (null: none). */
export function classVolumes(ctx: SiteCtx, c: Course): (string | null)[] {
  return ctx.cache(`sr:vols:${c.id}`, () => c.classes.map((cl) => {
    const r = cl.rows[0] ?? cl.stations.find((x): x is Extract<Station, { r: RecordingDetail }> => x.kind !== 'gap')?.r;
    return r ? volumeOfRow(ctx, r) : null;
  }));
}

/** A run of consecutive classes on one volume. */
export interface VolumeRun { vol: string | null; first: number; last: number; rows: number }

/**
 * Volume headings for a long course (the archive's rule for long series): a course over one page
 * (PAGE_SIZE classes) whose classes fall in consecutive runs of two or more volumes, each run of
 * at least GROUP_MIN classes, keeps its order and gets a heading per run. Null otherwise (runs
 * of a chapter or two would only clutter the rail).
 */
export function courseVolumes(ctx: SiteCtx, c: Course): VolumeRun[] | null {
  return ctx.cache(`sr:volruns:${c.id}`, () => {
    if (c.rows.length <= PAGE_SIZE) return null;
    // The deepest sections first; when their runs are too short (a Sefer HaMaamarim year, pipeline d1-8),
    // the section above them (that Rebbe's series), as long as it is still a section.
    let v = classVolumes(ctx, c);
    for (let lift = 0; lift < 4; lift++) {
      const runs: VolumeRun[] = [];
      v.forEach((x, i) => {
        const n = (c.classes[i] as ClassGroup).rows.length;
        const l = runs[runs.length - 1];
        if (l && l.vol === x) {
          l.last = i;
          l.rows += n;
        } else runs.push({ vol: x, first: i, last: i, rows: n });
      });
      if (runs.length >= 2 && runs.every((r) => r.rows >= GROUP_MIN)) return runs;
      const up = v.map((x) => {
        const s = x ? ctx.subject(x) : undefined;
        const p = s && s.facet === 'section' && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
        return p && p.facet === 'section' ? p.sid : x;
      });
      if (up.every((x, i) => x === v[i])) break;
      v = up;
    }
    return null;
  });
}
