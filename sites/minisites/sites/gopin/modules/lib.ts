/**
 * Helpers shared by gopin's site modules (not a module: no route names it).
 *
 * The site's unit is the class (`Unit`: one chapter or maamar in parts) and the course (a series,
 * with its mirror on the other source folded in). Everything here reads fields of the data; nothing
 * reads a title or a label for structure (AGENTS.md "Sites never parse text"):
 *
 * - A row's class: its primary class (`UnitRef.primary`, unified `placements.class_uid`), named by
 *   `Unit.title` (a class HM names after him carries its parent's name, `title_method` `speaker_parent`).
 *   Rows with no class and no series (the @chassidus channel's, outside its playlists) that the data's
 *   course puts on one maamar (`RecordingDetail.course` `method` `piece`) are a class, one per language, named by `courses.json`.
 * - A course: one of the sources' own series (`series_method` `hm_series_label`, `hm_speaker_work`,
 *   `otzer_group`); its rows are the selection's rows that list it in `series_ids` (its own members,
 *   and the canonical rows of a course mirrored on the other site, method `cluster`).
 * - Series with the same rows are one course (the HM category and its otzer mirror); the one first
 *   in `series_ord` names it. Rows play in that series' order (`Series.r`), a mirrored row at the place
 *   of its copy in the series (`cluster.canonical`).
 * - A chasidut.net pass (`RecordingDetail.pass`, its course `RecordingDetail.course` method `pass`) is a
 *   course too (replan 2026-12, decision 2); a chasidut subcategory is never a course by itself. His rows
 *   carry no pass yet (chasidut/TODO.md item 2), so today every course is a source series.
 * - A run (`runs`): the course a row is in, else its chasidut.net series (a series with a `shape`, which
 *   only chasidut series carry), else none. Lists that mix runs get a subheading per run.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Bilingual, type Course as DataCourse, type RecordingDetail, type Series, type Src, type Unit } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { orderIn } from '../../../build/derive';
import { group, hebYear, INDEX_MIN, sectionIndex, type Sec } from '../../../framework/modules/util';
import { hebNum, num } from '../../../framework/shared/format';
import type { StringKey } from '../../../framework/shared/i18n';

export type Params = Record<string, unknown>;
export type Lang = 'yi' | 'he';
export const LANGS: Lang[] = ['yi', 'he'];
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export function hoursOf(rows: RecordingDetail[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10;
}

/** The row's track: its language code when Yiddish or Hebrew, else null. */
export function langOf(r: RecordingDetail): Lang | null {
  return r.l === 'yi' || r.l === 'he' ? r.l : null;
}

/** "Yiddish" / "אידיש" chip in the track's colour. */
export function langChip(ctx: SiteCtx, l: Lang | null): string {
  return l ? `<span class="gp-chip" data-l="${l}">${ctx.t(l)}</span>` : '';
}

/** "12 parts · 8.5 h" (one teacher: no teacher count). */
export function partsHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  return ctx.statsHtml(rows);
}

export function hoursText(ctx: SiteCtx, h: number): string {
  return `${num(h)} ${ctx.t('hours')}`;
}

// ---------------------------------------------------------------------------
// Classes
// ---------------------------------------------------------------------------

export interface Klass {
  /** `u<uid>`; `d<course id>-<l>` for the data's course of rows with no class and no series; `r<id>` for a row in neither. */
  key: string;
  /** The course's name (`courses.json`), for a `d…` class. */
  name?: string;
  unit: Unit | null;
  /** Rows of the selection, in class order. */
  rows: RecordingDetail[];
  /** The class's first row's ordinal (for "as it comes" order). */
  first: number;
}

interface Classes {
  of: Map<string, Klass>;
  byRow: Map<string, Klass>;
}

/** The data's course names (`courses.json` `name`) by id. */
function courseNames(ctx: SiteCtx): Map<number, string | null> {
  return ctx.cache('gp:course-names', () => {
    const f = join(ctx.model.dir, DATA_FILES.courses);
    return new Map(existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as DataCourse[]).map((c) => [c.id, c.name]) : []);
  });
}

export function classes(ctx: SiteCtx): Classes {
  return ctx.cache('gp:classes', () => {
    const primary = (r: RecordingDetail) => (r.units.find((u) => u.primary) ?? r.units[0])?.uid ?? null;
    const members = new Map<number, number>();
    for (const r of ctx.rows) {
      const u = primary(r);
      if (u !== null) members.set(u, (members.get(u) ?? 0) + 1);
    }
    // The channel's rows with no class and no playlist: the data's course on one maamar (`method` `piece`), per language,
    // when two or more of them are in it.
    const dkey = (r: RecordingDetail) => (r.units.length || r.series_id || r.course?.method !== 'piece' || !r.l ? null : `d${r.course.id}-${r.l}`);
    const dn = new Map<string, number>();
    for (const r of ctx.rows) {
      const k = dkey(r);
      if (k) dn.set(k, (dn.get(k) ?? 0) + 1);
    }
    const names = courseNames(ctx);
    const of = new Map<string, Klass>();
    const byRow = new Map<string, Klass>();
    for (const r of ctx.rows) {
      const best = primary(r);
      const key = best !== null && (members.get(best) ?? 0) > 1 ? `u${best}` : (dn.get(dkey(r) ?? '') ?? 0) > 1 ? (dkey(r) as string) : `r${r.id}`;
      let k = of.get(key);
      if (!k) {
        const uid = key.startsWith('u') ? Number(key.slice(1)) : null;
        k = { key, unit: uid !== null ? (ctx.model.units.get(uid) ?? null) : null, rows: [], first: r.o };
        const name = key.startsWith('d') && r.course ? names.get(r.course.id) : null;
        if (name) k.name = name;
        of.set(key, k);
      }
      k.rows.push(r);
      k.first = Math.min(k.first, r.o);
      byRow.set(r.id, k);
    }
    for (const k of of.values()) {
      const uid = k.unit?.uid ?? null;
      if (k.key.startsWith('d')) k.rows.sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o);
      else k.rows.sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || a.o - b.o);
    }
    return { of, byRow };
  });
}

/**
 * Rows grouped by class, classes in the order their rows first come in `rows` (so a course's
 * order, or ordinal order, carries through), each class's rows in class order and limited to `rows`.
 */
export function byClass(ctx: SiteCtx, rows: RecordingDetail[]): { k: Klass; rows: RecordingDetail[] }[] {
  const c = classes(ctx);
  const keep = new Set(rows.map((r) => r.id));
  const out: { k: Klass; rows: RecordingDetail[] }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const k = c.byRow.get(r.id);
    if (!k || seen.has(k.key)) continue;
    seen.add(k.key);
    out.push({ k, rows: k.rows.filter((x) => keep.has(x.id)) });
  }
  return out;
}

/** A class's heading: `Unit.title`, the course's name, or for a lone row the row's title. */
export function classTitle(ctx: SiteCtx, k: Klass): string {
  void ctx;
  const t = k.unit && k.unit.title.trim() ? k.unit.title : (k.name ?? k.rows[0]?.title ?? k.key);
  return `<span dir="auto">${esc(t.trim())}</span>`;
}

/** "Part 3" on a row of a class of two or more; in a course of the data, the part its source gives (`part_no`), holes kept. */
export function partX(k: Klass, r: RecordingDetail): [string, string] | null {
  if (k.rows.length < 2) return null;
  const i = k.key.startsWith('d') ? r.part_no ?? 0 : k.rows.indexOf(r) + 1;
  return i > 0 ? [`Part ${i}`, `חלק ${hebNum(i)}`] : null;
}

/** One class as a closed group of its parts (a lone row: the row itself, in a plain list). */
export function classGroup(ctx: SiteCtx, k: Klass, rows: RecordingDetail[], o: { lead?: string; level?: 2 | 3; open?: boolean } = {}): string {
  const list = ctx.list(rows, { x: (r) => partX(k, r), cls: 'ms-list-c' });
  const lead = o.lead ? `${o.lead} ` : '';
  return groupHtml(`${lead}${classTitle(ctx, k)}`, list, { count: rows.length, hours: hoursOf(rows), id: `c-${k.key}`, ...(o.level ? { level: o.level } : {}), ...(o.open !== undefined ? { open: o.open } : {}) });
}

/** util.group(), re-exported here so modules import one place. */
export function groupHtml(title: string, body: string, o: { count?: number; hours?: number; id?: string; level?: 2 | 3; open?: boolean; cls?: string }): string {
  return group(title, body, o);
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

export interface Course {
  /** The id of the series that names it (first in `series_ord`); for a pass, `p<RecordingDetail.course.id>`. */
  id: string;
  /** Every series folded into it (the HM category and its otzer mirror); empty for a pass. */
  ids: string[];
  /** The series that names it; null for a pass. */
  series: Series | null;
  /** A chasidut.net pass: its key and year (`PassFields`), compared whole, never split. */
  pass: { key: string; year: number } | null;
  lang: Lang | null;
  work: string | null;
  rows: RecordingDetail[];
}

/** The sources' own series (`Series.series_method`); a class made a series (`hm_class`) is a class here, a subject grouping (`otzer_subject`) a topic. */
const COURSE_METHODS = new Set(['hm_series_label', 'hm_speaker_work', 'otzer_group']);

export function courses(ctx: SiteCtx): Course[] {
  return ctx.cache('gp:courses', () => {
    // Each course series with rows of the selection: the rows that list it in `series_ids`.
    const cand = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) {
      for (const x of r.series_ids ?? []) {
        const s = ctx.model.series.get(x.id);
        if (!s || s.kind !== 'series' || !COURSE_METHODS.has(s.series_method ?? '')) continue;
        cand.set(x.id, [...(cand.get(x.id) ?? []), r]);
      }
    }
    // Fold series with the same rows (an HM category and its otzer mirror).
    const ord = (s: Series) => s.series_ord ?? 1e9;
    const groups = new Map<string, Series[]>();
    for (const [id, rows] of cand) {
      const key = rows.map((r) => r.id).sort().join(',');
      groups.set(key, [...(groups.get(key) ?? []), ctx.model.series.get(id) as Series]);
    }
    const out: Course[] = [];
    for (const [, ids] of groups) {
      ids.sort((a, b) => ord(a) - ord(b) || a.id.localeCompare(b.id));
      const s = ids[0] as Series;
      // Play order: the series' own order, a mirrored row at its copy's place (`cluster.canonical`).
      const at = new Map<string, number>();
      s.r.forEach((o, i) => {
        const m = ctx.model.rows[o];
        if (!m) return;
        for (const id of [m.id, m.cluster?.canonical]) if (id && !at.has(id)) at.set(id, i);
      });
      const rows = [...(cand.get(s.id) as RecordingDetail[])].sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9) || a.o - b.o);
      const lang = s.lang === 'yi' || s.lang === 'he' ? s.lang : langOf(rows[0] as RecordingDetail);
      out.push({ id: s.id, ids: ids.map((x) => x.id), series: s, pass: null, lang, work: s.work, rows });
    }
    out.sort((a, b) => ord(a.series as Series) - ord(b.series as Series) || a.id.localeCompare(b.id));
    // chasidut.net passes (`pass.key`), for rows in no series course: one course each, in pass order
    // (`pass.pos`), after the series courses, by work (`Subject.ord`) and year.
    const inSeries = new Set(out.flatMap((c) => c.rows.map((r) => r.id)));
    const passes = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.pass?.key && !inSeries.has(r.id)) passes.set(r.pass.key, [...(passes.get(r.pass.key) ?? []), r]);
    const pc: Course[] = [];
    for (const [key, rows] of passes) {
      rows.sort((a, b) => (a.pass?.pos ?? 0) - (b.pass?.pos ?? 0) || a.o - b.o);
      const r0 = rows[0] as RecordingDetail;
      const ls = new Set(rows.map(langOf).filter((l) => l !== null));
      const id = r0.course?.method === 'pass' ? `p${r0.course.id}` : `p-${r0.id}`;
      pc.push({ id, ids: [], series: null, pass: { key, year: r0.pass?.year ?? 0 }, lang: ls.size === 1 ? ([...ls][0] as Lang) : null, work: r0.pass?.work ?? r0.work[0] ?? null, rows });
    }
    const word = (c: Course) => (c.work ? (ctx.subject(c.work)?.ord ?? 1e6) : 1e6);
    pc.sort((a, b) => word(a) - word(b) || (a.pass?.year ?? 0) - (b.pass?.year ?? 0) || a.id.localeCompare(b.id));
    return [...out, ...pc];
  });
}

/** The course of a row (the first in course order), or null. */
export function courseOfRow(ctx: SiteCtx): Map<string, Course> {
  return ctx.cache('gp:courseOf', () => {
    const m = new Map<string, Course>();
    for (const c of courses(ctx)) for (const r of c.rows) if (!m.has(r.id)) m.set(r.id, c);
    return m;
  });
}

export function courseHref(ctx: SiteCtx, c: Course): string {
  return `${ctx.base}/courses/${encodeURIComponent(c.id)}/`;
}

/** The course's name: its work and what it covers, from the subjects (no series label parsing); a pass adds its year. */
export function courseName(ctx: SiteCtx, c: Course): string {
  const y = c.pass ? ` <span class="gp-span">${yearHtml(c.pass.year)}</span>` : '';
  if (c.work) return `${ctx.subjectHtml(c.work)}${y}`;
  return `<span dir="auto">${esc(c.series?.name ?? c.series?.label ?? '')}</span>${y}`;
}

export function courseNamePlain(ctx: SiteCtx, c: Course): Bilingual {
  const s = c.work ? ctx.subject(c.work) : undefined;
  const he = s?.label_he ?? c.series?.name ?? c.series?.label ?? '';
  const en = s?.label_en ?? he;
  return c.pass ? { he: `${he} ${hebYear(c.pass.year)}`, en: `${en} ${c.pass.year}` } : { he, en };
}

/** A section's display: its short label where the data gives one, else its label. */
export function sectionHtml(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  if (s?.short) return bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid);
  if (s && typeof s.n === 'number') return bi(String(s.n), hebNum(s.n));
  return ctx.subjectHtml(sid);
}

/** "ch. 18–53" from the series' span fields (none for a pass). */
export function spanHtml(ctx: SiteCtx, s: Series | null): string {
  if (!s || !s.start_section || !s.end_section) return '';
  const a = ctx.subject(s.start_section);
  const b = ctx.subject(s.end_section);
  if (typeof a?.n === 'number' && typeof b?.n === 'number') {
    return a.n === b.n ? bi(`ch. ${a.n}`, `פרק ${hebNum(a.n)}`) : bi(`ch. ${a.n}–${b.n}`, `פרקים ${hebNum(a.n)}–${hebNum(b.n)}`);
  }
  if (s.start_section === s.end_section) return sectionHtml(ctx, s.start_section);
  return `${sectionHtml(ctx, s.start_section)}–${sectionHtml(ctx, s.end_section)}`;
}

// ---------------------------------------------------------------------------
// Sections, the hemshech order
// ---------------------------------------------------------------------------

/** Numbered sections under a work, in book order (`Subject.ord`). */
export function sectionsOf(ctx: SiteCtx, work: string): { sid: string; n: number | null; i: number }[] {
  const w = ctx.subject(work);
  if (!w) return [];
  const kids = ctx.model.children.get(w.i) ?? [];
  return kids.filter((s) => s.facet === 'section').map((s) => ({ sid: s.sid, n: typeof s.n === 'number' ? s.n : null, i: s.i }));
}

/** The URL key of a section: its number, else its slug's last part. */
export function sectionKey(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  if (s && typeof s.n === 'number') return String(s.n);
  return ctx.sectionKey(sid);
}

/** "Ch. 18" / "פרק יח" for a numbered section, else its label. */
export function chapterHtml(ctx: SiteCtx, sid: string, word: [string, string] = ['Ch.', 'פרק']): string {
  const s = ctx.subject(sid);
  if (s && typeof s.n === 'number') return bi(`${word[0]} ${s.n}`, `${word[1]} ${hebNum(s.n)}`);
  return sectionHtml(ctx, sid);
}

export function yearHtml(y: number): string {
  return bi(String(y), hebYear(y));
}

/** Tiny shared link-line. */
export function linkLine(items: string[]): string {
  const xs = items.filter(Boolean);
  return xs.length ? `<p class="gp-links">${xs.join(SEP)}</p>` : '';
}

export function link(href: string, label: string, cls = ''): string {
  return `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}">${label}</a>`;
}

/** Rows in course order: by course (reading order), then place in the course; rows in no course last, by ordinal. */
export function courseOrder(ctx: SiteCtx, rows: RecordingDetail[]): RecordingDetail[] {
  const at = ctx.cache('gp:courseAt', () => {
    const m = new Map<string, number>();
    courses(ctx).forEach((c, ci) => c.rows.forEach((r, i) => {
      if (!m.has(r.id)) m.set(r.id, ci * 1e5 + i);
    }));
    return m;
  });
  return [...rows].sort((a, b) => (at.get(a.id) ?? 1e9 + a.o) - (at.get(b.id) ?? 1e9 + b.o));
}

/** Class groups for rows (course order), as `Sec`s for util.sections(). */
export function classSecs(ctx: SiteCtx, rows: RecordingDetail[], o: { lead?: (rs: RecordingDetail[]) => string; level?: 2 | 3; prefix?: string } = {}): Sec[] {
  return byClass(ctx, courseOrder(ctx, rows)).map(({ k, rows: rs }) => ({
    id: `${o.prefix ?? 'c-'}${k.key}`,
    label: `${o.lead ? o.lead(rs) : ''}${classTitle(ctx, k)}`,
    count: rs.length,
    hours: hoursOf(rs),
    body: ctx.list(rs, { x: (r) => partX(k, r), cls: 'ms-list-c' }),
    ...(o.level ? { level: o.level } : {}),
  }));
}

/** From this many classes of one recording each, they are one plain list: a heading over every single row says nothing the row does not. */
const SINGLES_MIN = 4;
/** Classes split into those that keep a heading of their own and the single recordings that share a list. */
export function splitSingles<T extends { rows: RecordingDetail[] }>(cls: T[]): { groups: T[]; singles: T[] } {
  const singles = cls.filter((c) => c.rows.length === 1);
  return singles.length >= SINGLES_MIN ? { groups: cls.filter((c) => c.rows.length > 1), singles } : { groups: cls, singles: [] };
}
export const singlesLabel = (): string => bi('Classes of one recording', 'שיעורים בני הקלטה אחת');

/** Class groups rendered in place (no index), each closed by the build's rule. */
export function classList(ctx: SiteCtx, rows: RecordingDetail[], level?: 2 | 3, o: { flat?: boolean; id?: string } = {}): string {
  const cls = byClass(ctx, courseOrder(ctx, rows));
  // `flat`: one class under a heading that already names it (a maamar, a section) is its parts alone.
  const only = cls[0];
  if (o.flat && cls.length === 1 && only) return ctx.list(only.rows, { x: (r) => partX(only.k, r), cls: 'ms-list-c' });
  // Open or closed by the build's rule (closed when the page triggers).
  const { groups, singles } = splitSingles(cls);
  const one = singles.flatMap((c) => c.rows);
  const tail = one.length ? groupHtml(singlesLabel(), ctx.list(one, { cls: 'ms-list-c' }), { count: one.length, hours: hoursOf(one), ...(o.id ? { id: `one-${o.id}` } : {}), ...(level ? { level } : {}) }) : '';
  return groups.map(({ k, rows: rs }) => classGroup(ctx, k, rs, level ? { level } : {})).join('') + tail;
}

/** Groups that start closed (an index page: the reader opens the one they want), laid out two to a line from four. */
export function closedGroups(secs: Sec[]): string {
  const body = secs.map((s) => groupHtml(s.label, s.body ?? '', { id: s.id, count: s.count, ...(s.hours !== undefined ? { hours: s.hours } : {}), level: s.level ?? 3, open: false })).join('');
  return secs.length >= 4 ? `<div class="ms-secs-grid">${body}</div>` : body;
}

/** The tracks of some rows as chips; with both tracks present, each chip with its count. */
export function langsLine(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const per = LANGS.map((l) => [l, rows.filter((r) => r.l === l).length] as const).filter(([, n]) => n > 0);
  return per.map(([l, n]) => `${langChip(ctx, l)}${per.length > 1 ? ` ${num(n)}` : ''}`).join(' ');
}

// ---------------------------------------------------------------------------
// Runs: the course or chasidut.net series a row is in
// ---------------------------------------------------------------------------

export interface Run {
  /** `c<course id>`, `s<series id>`, or `-` (no run). */
  key: string;
  course: Course | null;
  /** A chasidut.net series or @chassidus channel playlist (they carry a `shape`) the row is in, when it is in no course. */
  series: Series | null;
  rows: RecordingDetail[];
}

/** A row's run: its course, else its series when the series has a `shape` (chasidut.net series and channel playlists only), else none. */
export function runOfRow(ctx: SiteCtx, r: RecordingDetail): { key: string; course: Course | null; series: Series | null } {
  const c = courseOfRow(ctx).get(r.id);
  if (c) return { key: `c${c.id}`, course: c, series: null };
  const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
  if (s && s.shape) return { key: `s${s.id}`, course: null, series: s };
  return { key: '-', course: null, series: null };
}

/** Rows split by run: courses in course order, then series by their first row, then rows in none. */
export function runs(ctx: SiteCtx, rows: RecordingDetail[]): Run[] {
  const by = new Map<string, Run>();
  for (const r of courseOrder(ctx, rows)) {
    const x = runOfRow(ctx, r);
    let run = by.get(x.key);
    if (!run) by.set(x.key, (run = { ...x, rows: [] }));
    run.rows.push(r);
  }
  const all = [...by.values()];
  const rank = (x: Run) => (x.course ? 0 : x.series ? 1 : 2);
  return all.sort((a, b) => rank(a) - rank(b));
}

/** The years a set of rows states (`class_date.taught_year`): "5773–5780", or '' with none. */
export function yearsSpan(rows: RecordingDetail[]): string {
  const ys = rows.map((r) => r.class_date?.taught_year).filter((y): y is number => typeof y === 'number');
  if (!ys.length) return '';
  const a = Math.min(...ys);
  const b = Math.max(...ys);
  return a === b ? yearHtml(a) : bi(`${a}–${b}`, `${hebYear(a)}–${hebYear(b)}`);
}

const SRC_LABEL: Partial<Record<Src, StringKey>> = { ytchassidus: 'srcYtchassidus', chasidut: 'srcChasidut', mayonei: 'srcMayonei', heichalmonsey: 'srcHeichalmonsey' };
/** A run's heading: the course (linked), the name of the chasidut.net series or channel playlist with its source and years, or "other classes". */
export function runLabel(ctx: SiteCtx, run: Run): string {
  if (run.course) return `<a href="${esc(courseHref(ctx, run.course))}">${courseName(ctx, run.course)}</a>`;
  if (run.series) {
    const y = yearsSpan(run.rows);
    return `<span dir="auto">${esc(run.series.name ?? run.series.label)}</span> <span class="gp-src">${ctx.t(SRC_LABEL[run.series.src] ?? 'srcChasidut')}${y ? `, ${y}` : ''}</span>`;
  }
  return bi('Other classes', 'שיעורים נוספים');
}

/** A chasidut.net series' rows in its order (`series_pos`, then `part_no`). */
export function seriesOrder(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

/** A run's rows: a course's or other classes as class groups; a chasidut.net series as one list in its order (its rows have no classes). */
export function runBody(ctx: SiteCtx, run: Run, level: 2 | 3 = 3, o: { flat?: boolean; id?: string } = {}): string {
  if (run.series) return ctx.list(seriesOrder(run.rows), { cls: 'ms-list-c' });
  if (o.flat && !run.course) return ctx.list(run.rows, { cls: 'ms-list-c' });
  return classList(ctx, run.rows, level, { ...(o.flat ? { flat: true } : {}), ...(o.id ? { id: o.id } : {}) });
}

/** Rows by run: one run is its body alone; two or more get a subheading each (AGENTS.md: series subheadings). */
export function runsHtml(ctx: SiteCtx, rows: RecordingDetail[], o: { flat?: boolean; idp?: string } = {}): string {
  const rs = runs(ctx, rows);
  if (rs.length < 2) return rs[0] ? (o.idp ? `<div id="${esc(`${o.idp}${rs[0].key}`)}">${runBody(ctx, rs[0], 3, { ...o, id: `${o.idp}${rs[0].key}` })}</div>` : runBody(ctx, rs[0], 3, o)) : '';
  return rs.map((run) => {
    const id = o.idp ? `${o.idp}${run.key}` : undefined;
    // A chasidut.net series is one group (closed by the build's rule on a heavy page); a course's or other classes, a heading over their class groups.
    if (run.series) return groupHtml(runLabel(ctx, run), runBody(ctx, run, 3, o), { level: 3, count: run.rows.length, hours: hoursOf(run.rows), ...(id ? { id } : {}) });
    // Under an index: a group for the other classes, and for a course that is one class here (its heading and the class's would say the same).
    if (id && (!run.course || byClass(ctx, run.rows).length === 1)) return groupHtml(runLabel(ctx, run), runBody(ctx, run, 3, run.course ? { flat: true } : o), { level: 3, count: run.rows.length, hours: hoursOf(run.rows), id });
    return `<h3 class="gp-run"${id ? ` id="${esc(id)}"` : ''}>${runLabel(ctx, run)} <span class="ms-n">${ctx.statsHtml(run.rows)}</span></h3>${runBody(ctx, run, 3, { ...o, ...(id ? { id } : {}) })}`;
  }).join('');
}

/** Class groups as before (one class under a heading that names it: its parts alone), or, when chasidut.net series are among the rows, by run. */
export function classesOrRuns(ctx: SiteCtx, rows: RecordingDetail[]): string {
  return runs(ctx, rows).some((x) => x.series) ? runsHtml(ctx, rows) : classList(ctx, rows, 3, { flat: true });
}

export function isFarbrengen(r: RecordingDetail): boolean {
  return r.genre.includes('genre:farbrengen');
}

/** "Language not yet in the data" heading chip, for rows with no `l`. */
export function noLangChip(): string {
  return `<span class="gp-chip gp-chip-none">${bi('Language not yet known', 'השפה עוד לא ידועה')}</span>`;
}

/**
 * The Yiddish and the Hebrew classes of some rows in two columns (an empty track says so when
 * `gaps`), and below them the rows whose language the data does not give yet (shown, not guessed).
 * In a column, rows of two or more runs (course, chasidut.net series) get a subheading per run; with
 * `farbrengens`, the farbrengens come last under their own subheading, each linking to its place on
 * `/farbrengens/`. Over INDEX_MIN class groups, an index of them comes first.
 */
export function columnsHtml(ctx: SiteCtx, rows: RecordingDetail[], o: { gaps?: boolean; farbrengens?: boolean } = {}): string {
  const per: { l: Lang | null; rows: RecordingDetail[] }[] = [...LANGS.map((l) => ({ l: l as Lang | null, rows: rows.filter((r) => r.l === l) })), { l: null, rows: rows.filter((r) => langOf(r) === null) }];
  const secs: Sec[] = [];
  for (const p of per) {
    const rest = o.farbrengens ? p.rows.filter((r) => !isFarbrengen(r)) : p.rows;
    const rs = runs(ctx, rest);
    const chip = p.l ? langChip(ctx, p.l) : noLangChip();
    for (const run of rs) {
      // The groups runsHtml makes: a series' own group when the column has two runs or more (a lone series is a plain list), else class groups.
      if (run.series) {
        if (rs.length > 1) secs.push({ id: `r-${p.l ?? 'x'}-${run.key}`, label: `${chip} ${runLabel(ctx, run)}`, count: run.rows.length });
        continue;
      }
      const id = `r-${p.l ?? 'x'}-${run.key}`;
      const cls = byClass(ctx, courseOrder(ctx, run.rows));
      // runsHtml's own group, when the column has two runs or more: the other classes, and a course that is one class here.
      if (rs.length > 1 && (!run.course || cls.length === 1)) {
        secs.push({ id, label: `${chip} ${runLabel(ctx, run)}`, count: run.rows.length });
        continue;
      }
      const { groups, singles } = splitSingles(cls);
      for (const { k, rows: x } of groups) secs.push({ id: `c-${k.key}`, label: `${chip} ${classTitle(ctx, k)}`, count: x.length });
      if (singles.length) secs.push({ id: `one-${id}`, label: `${chip} ${singlesLabel()}`, count: singles.length });
    }
  }
  const index = secs.length > INDEX_MIN ? sectionIndex(ctx, secs) : '';
  const body = (rs: RecordingDetail[], l: Lang | null) => {
    const farb = o.farbrengens ? rs.filter(isFarbrengen) : [];
    const rest = o.farbrengens ? rs.filter((r) => !isFarbrengen(r)) : rs;
    const f = farb.length
      ? `<h3 class="gp-run">${bi('Farbrengens', 'התוועדויות')} <span class="ms-n">${ctx.statsHtml(farb)}</span></h3>${farbLinks(ctx, farb)}`
      : '';
    return `${runsHtml(ctx, rest, { idp: `r-${l ?? 'x'}-` })}${f}`;
  };
  const cols = per.filter((p) => p.l !== null).map(({ l, rows: rs }) => {
    if (!rs.length && !o.gaps) return '';
    const b = rs.length ? body(rs, l) : `<p class="gp-gap">${bi('Not taught in this language.', 'לא נלמד בשפה זו.')}</p>`;
    return `<section class="gp-col" data-l="${l}"><h2>${langChip(ctx, l)} <span class="ms-n">${rs.length ? ctx.statsHtml(rs) : ''}</span></h2>${b}</section>`;
  }).join('');
  const none = per.find((p) => p.l === null)?.rows ?? [];
  const noneBlock = none.length ? `<section class="gp-col gp-col-none"><h2>${noLangChip()} <span class="ms-n">${ctx.statsHtml(none)}</span></h2><p class="gp-note">${bi('The source does not state the language of these, and the audio check left them for review; they are shown here rather than guessed.', 'במקור לא צוינה שפתם, ובדיקת השמע השאירה אותם לבדיקה; הם מוצגים כאן ולא לפי ניחוש.')}</p>${body(none, null)}</section>` : '';
  return `${index}<div class="gp-cols">${cols}</div>${noneBlock}`;
}

/** Farbrengens, each under a line that links to it on its year's page, its parts below in order. */
export function farbLinks(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const by = new Map<string, RecordingDetail[]>();
  for (const r of rows) by.set(farbAnchor(r), [...(by.get(farbAnchor(r)) ?? []), r]);
  return [...by.entries()].map(([a, parts]) => {
    const y = parts[0]?.class_date?.taught_year;
    const sorted = [...parts].sort((x, z) => (x.part_no ?? 1e9) - (z.part_no ?? 1e9) || (x.series_pos ?? 1e9) - (z.series_pos ?? 1e9) || x.o - z.o);
    return `<p class="gp-farb-h"><a href="${esc(farbHref(ctx, y, a))}">${ctx.b({ en: 'Farbrengen', he: 'התוועדות' })}${y ? ` ${yearHtml(y)}` : ''} →</a> <span class="ms-n">${ctx.statsHtml(parts)}</span></p>${ctx.list(sorted, { cls: 'ms-list-c' })}`;
  }).join('');
}

/** A farbrengen's name: its occasions (the `cal` subjects its rows carry), else its first part's title as given; rows with no `event` are "other farbrengens". */
export function farbTitle(ctx: SiteCtx, rows: RecordingDetail[]): string {
  if (!rows[0]?.event?.key) return bi('Other farbrengens', 'התוועדויות נוספות');
  const cals = [...new Set(rows.flatMap((r) => r.cal))];
  return cals.length ? cals.map((c) => ctx.subjectHtml(c)).join(' · ') : `<span dir="auto">${esc(rows[0].title)}</span>`;
}

/** Farbrengens as one line each, by year, linking to their place on `/farbrengens/<year>/` (the rows themselves are there). */
export function farbIndex(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const by = new Map<string, RecordingDetail[]>();
  for (const r of rows) by.set(farbAnchor(r), [...(by.get(farbAnchor(r)) ?? []), r]);
  const year = (rs: RecordingDetail[]) => rs[0]?.class_date?.taught_year ?? null;
  return `<ul class="gp-farb-ix">${[...by].sort((a, b) => (year(b[1]) ?? 0) - (year(a[1]) ?? 0)).map(([a, rs]) => {
    const y = year(rs);
    return `<li><a href="${esc(farbHref(ctx, y, a))}">${farbTitle(ctx, rs)}${y ? ` ${yearHtml(y)}` : ''}</a> <span class="ms-n">${ctx.statsHtml(rs)}</span></li>`;
  }).join('')}</ul>`;
}

/** A farbrengen's place: on the page of its year. */
export function farbHref(ctx: SiteCtx, year: number | null | undefined, anchor?: string): string {
  return `${ctx.base}/farbrengens/${year ?? 'undated'}/${anchor ? `#${anchor}` : ''}`;
}

/** The anchor of a farbrengen on `/farbrengens/<year>/` (`farbKeyOf`, made safe for an id). */
export function farbAnchor(r: RecordingDetail): string {
  return `f-${farbKeyOf(r).replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

/** The farbrengen a row is part of: its `event.key` (an opaque key, never split), else "other farbrengens" of its year (`class_date.taught_year`). */
export function farbKeyOf(r: RecordingDetail): string {
  if (r.event?.key) return `e${r.event.key}`;
  return `o${r.class_date?.taught_year ?? 'x'}`;
}
