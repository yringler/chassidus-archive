/**
 * Helpers shared by gopin's site modules (not a module: no route names it).
 *
 * The site's unit is the class (`Unit`: one chapter or maamar in parts) and the course (a series,
 * with its mirror on the other source folded in). Everything here reads fields of the data; nothing
 * reads a title or a label for structure (AGENTS.md "Sites never parse text"):
 *
 * - A row's class: its primary class (`UnitRef.primary`, unified `placements.class_uid`), named by
 *   `Unit.title` (a class HM names after him carries its parent's name, `title_method` `speaker_parent`).
 * - A course: one of the sources' own series (`series_method` `hm_series_label`, `hm_speaker_work`,
 *   `otzer_group`); its rows are the selection's rows that list it in `series_ids` (its own members,
 *   and the canonical rows of a course mirrored on the other site, method `cluster`).
 * - Series with the same rows are one course (the HM category and its otzer mirror); the one first
 *   in `series_ord` names it. Rows play in that series' order (`Series.r`), a mirrored row at the place
 *   of its copy in the series (`cluster.canonical`).
 */
import type { Bilingual, RecordingDetail, Series, Unit } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { orderIn } from '../../../build/derive';
import { group, hebYear, INDEX_MIN, sectionIndex, type Sec } from '../../../framework/modules/util';
import { hebNum, num } from '../../../framework/shared/format';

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
  /** `u<uid>`, or `r<id>` for a row in no class. */
  key: string;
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

export function classes(ctx: SiteCtx): Classes {
  return ctx.cache('gp:classes', () => {
    const primary = (r: RecordingDetail) => (r.units.find((u) => u.primary) ?? r.units[0])?.uid ?? null;
    const members = new Map<number, number>();
    for (const r of ctx.rows) {
      const u = primary(r);
      if (u !== null) members.set(u, (members.get(u) ?? 0) + 1);
    }
    const of = new Map<string, Klass>();
    const byRow = new Map<string, Klass>();
    for (const r of ctx.rows) {
      const best = primary(r);
      const key = best !== null && (members.get(best) ?? 0) > 1 ? `u${best}` : `r${r.id}`;
      let k = of.get(key);
      if (!k) {
        const uid = key.startsWith('u') ? Number(key.slice(1)) : null;
        k = { key, unit: uid !== null ? (ctx.model.units.get(uid) ?? null) : null, rows: [], first: r.o };
        of.set(key, k);
      }
      k.rows.push(r);
      k.first = Math.min(k.first, r.o);
      byRow.set(r.id, k);
    }
    for (const k of of.values()) {
      const uid = k.unit?.uid ?? null;
      k.rows.sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || a.o - b.o);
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

/** A class's heading: `Unit.title`, or for a lone row the row's title. */
export function classTitle(ctx: SiteCtx, k: Klass): string {
  void ctx;
  const t = k.unit && k.unit.title.trim() ? k.unit.title : (k.rows[0]?.title ?? k.key);
  return `<span dir="auto">${esc(t.trim())}</span>`;
}

/** "Part 3" on a row of a class of two or more. */
export function partX(k: Klass, r: RecordingDetail): [string, string] | null {
  if (k.rows.length < 2) return null;
  const i = k.rows.indexOf(r) + 1;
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
  /** The id of the series that names it (first in `series_ord`). */
  id: string;
  /** Every series folded into it (the HM category and its otzer mirror). */
  ids: string[];
  series: Series;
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
      out.push({ id: s.id, ids: ids.map((x) => x.id), series: s, lang, work: s.work, rows });
    }
    return out.sort((a, b) => ord(a.series) - ord(b.series) || a.id.localeCompare(b.id));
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

/** The course's name: its work and what it covers, from the subjects (no series label parsing). */
export function courseName(ctx: SiteCtx, c: Course): string {
  return c.work ? ctx.subjectHtml(c.work) : `<span dir="auto">${esc(c.series.name ?? c.series.label)}</span>`;
}

export function courseNamePlain(ctx: SiteCtx, c: Course): Bilingual {
  const s = c.work ? ctx.subject(c.work) : undefined;
  const he = s?.label_he ?? c.series.name ?? c.series.label;
  return { he, en: s?.label_en ?? he };
}

/** A section's display: its short label where the data gives one, else its label. */
export function sectionHtml(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  if (s?.short) return bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) || ctx.subjectHtml(sid);
  if (s && typeof s.n === 'number') return bi(String(s.n), hebNum(s.n));
  return ctx.subjectHtml(sid);
}

/** "ch. 18–53" from the series' span fields. */
export function spanHtml(ctx: SiteCtx, s: Series): string {
  if (!s.start_section || !s.end_section) return '';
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

/** Class groups rendered in place (no index), each closed by the build's rule. */
export function classList(ctx: SiteCtx, rows: RecordingDetail[], level?: 2 | 3, o: { flat?: boolean } = {}): string {
  const cls = byClass(ctx, courseOrder(ctx, rows));
  // `flat`: one class under a heading that already names it (a maamar, a section) is its parts alone.
  const only = cls[0];
  if (o.flat && cls.length === 1 && only) return ctx.list(only.rows, { x: (r) => partX(only.k, r), cls: 'ms-list-c' });
  // Open or closed by the build's rule (closed when the page triggers).
  return cls.map(({ k, rows: rs }) => classGroup(ctx, k, rs, level ? { level } : {})).join('');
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

/**
 * The Yiddish and the Hebrew classes of some rows in two columns (an empty track says so when
 * `gaps`). Over INDEX_MIN classes, an index of all of them (each with its track) comes first, so the
 * page's "On this page" covers both columns.
 */
export function columnsHtml(ctx: SiteCtx, rows: RecordingDetail[], o: { gaps?: boolean } = {}): string {
  const per = LANGS.map((l) => ({ l, rows: rows.filter((r) => r.l === l) }));
  const secs: Sec[] = [];
  for (const p of per) for (const { k, rows: rs } of byClass(ctx, courseOrder(ctx, p.rows))) secs.push({ id: `c-${k.key}`, label: `${langChip(ctx, p.l)} ${classTitle(ctx, k)}`, count: rs.length });
  const index = secs.length > INDEX_MIN ? sectionIndex(ctx, secs) : '';
  const cols = per.map(({ l, rows: rs }) => {
    if (!rs.length && !o.gaps) return '';
    const body = rs.length ? classList(ctx, rs, 3) : `<p class="gp-gap">${bi('Not taught in this language.', 'לא נלמד בשפה זו.')}</p>`;
    return `<section class="gp-col" data-l="${l}"><h2>${langChip(ctx, l)} <span class="ms-n">${rs.length ? ctx.statsHtml(rs) : ''}</span></h2>${body}</section>`;
  }).join('');
  return `${index}<div class="gp-cols">${cols}</div>`;
}
