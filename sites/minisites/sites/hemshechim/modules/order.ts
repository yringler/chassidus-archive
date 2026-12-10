/**
 * hemshechim: the hand-made maamar order (data/order.json, draft for owner review) and what
 * the site's modules derive from it: which maamar each recording belongs to, and the
 * teachers' courses (a series, a gurari folder group, or a teacher's HM classes that have no
 * series). Not a route module; the site's modules import it.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { orderIn } from '../../../build/derive';

export interface Maamar {
  key: string;
  he: string;
  en: string;
  year?: number;
  when?: Bilingual;
  pieces?: string[];
  hm?: string[];
  titles?: string[];
  /** Patterns on the opening words of the title (see openingOf); tried before pieces. */
  starts?: string[];
  basis?: string;
  uncertain?: string;
}
export interface Hemshech { key: string; work: string; name: Bilingual; years: Bilingual; maamarim: Maamar[] }
interface OrderFile { hemshechim: Hemshech[] }

/** A course: one teacher's run through one hemshech. */
export interface Course {
  id: string;
  speaker: number | null;
  /** Bilingual HTML of the course's own label (series, folder), without the teacher. */
  label: string;
  rows: RecordingDetail[];
  seconds: number;
  /** Maamar indexes (into Hemshech.maamarim) the course reaches. */
  reach: Set<number>;
}

export interface Placed {
  h: Hemshech;
  /** Rows of each maamar, in course order; index = maamar index. */
  byMaamar: RecordingDetail[][];
  /** Rows no entry claims. */
  other: RecordingDetail[];
  /** Maamar index of a row id (-1 = other). */
  idx: Map<string, number>;
  courses: Course[];
  rows: RecordingDetail[];
}

export const OTHER_KEY = 'other';
/** Courses with fewer rows get no page of their own (the course route's `min`). */
export const MIN_COURSE = 2;
export function hasPage(c: { rows: unknown[] }): boolean {
  return c.rows.length >= MIN_COURSE;
}

function loadOrder(ctx: SiteCtx): OrderFile {
  return ctx.cache('hm:order', () => JSON.parse(readFileSync(join(dirname(ctx.contentDir), 'data', 'order.json'), 'utf8')) as OrderFile);
}

export function hemshech(ctx: SiteCtx, key: string): Hemshech {
  const h = loadOrder(ctx).hemshechim.find((x) => x.key === key);
  if (!h) throw new Error(`hemshechim: no hemshech "${key}" in data/order.json`);
  return h;
}

export function allHemshechim(ctx: SiteCtx): Hemshech[] {
  return loadOrder(ctx).hemshechim;
}

/** The last (deepest) HM category title of each of the row's paths. */
function hmLeaves(ctx: SiteCtx, r: RecordingDetail): string[] {
  return r.hm_paths.map((p) => ctx.model.hmCats.get(p[p.length - 1] as number)?.title.trim() ?? '').filter(Boolean);
}

/** Leading number in a title ("3-HaChodesh", "שיעור 7"), for order inside a maamar. */
function titleNum(t: string): number {
  const m = /^(\d+)\s*[-.]/.exec(t) ?? /שיעור\s+(\d+)/.exec(t) ?? /\b(\d+)\s*$/.exec(t);
  return m ? Number(m[1]) : 1e6;
}

/** Course id of a row: its series, a gurari folder group, or `hm-<speaker>` for loose rows. */
function courseId(ctx: SiteCtx, r: RecordingDetail, gurariGroups: Map<string, string>): string {
  if (r.series_id) {
    const s = ctx.model.series.get(r.series_id);
    if (s?.teacher) return gurariGroups.get(r.series_id) ?? r.series_id;
    return r.series_id;
  }
  return `${r.src === 'otzer' ? 'oz' : 'hm'}-${r.speaker_id ?? 'x'}`;
}

/** gurari folders: group by the first three levels of the folder path (one run of classes). */
/** A title's opening words: no class number, no 'המשך תרס"ו/תער"ב', no 'ד"ה'. */
export function openingOf(title: string): string {
  return title
    .replace(/^\s*\d+\s*[-.]\s*/, '')
    .replace(/^המשך\s+(תרס"ו|תער"ב)\s*/, '')
    .replace(/^ד"ה\s*/, '')
    .trim();
}

function gurariGroupOf(parts: string[]): string {
  return parts.slice(0, Math.min(3, parts.length)).join('/');
}

export function placed(ctx: SiteCtx, key: string): Placed {
  return ctx.cache(`hm:placed:${key}`, () => {
    const h = hemshech(ctx, key);
    const rows = ctx.rows.filter((r) => r.work.includes(h.work));
    const byPiece = new Map<string, number>();
    const byHm = new Map<string, number>();
    const pats: [RegExp, number][] = [];
    const starts: [RegExp, number][] = [];
    h.maamarim.forEach((m, i) => {
      for (const t of m.starts ?? []) starts.push([new RegExp(t), i]);
      for (const p of m.pieces ?? []) byPiece.set(p, i);
      for (const c of m.hm ?? []) byHm.set(c, i);
      for (const t of m.titles ?? []) pats.push([new RegExp(t, 'i'), i]);
    });
    const idx = new Map<string, number>();
    for (const r of rows) {
      // Opening words first (HM often files a whole course under its first maamar); an entry
      // whose year the recording contradicts loses to a later one that fits.
      const open = openingOf(r.title);
      let i: number | undefined;
      let loose: number | undefined;
      for (const [re, j] of starts) {
        if (!re.test(open)) continue;
        const y = h.maamarim[j]?.year;
        if (y === undefined || r.year.length === 0 || r.year.includes(`year:${y}`)) { i = j; break; }
        loose ??= j;
      }
      i ??= loose;
      if (i === undefined && r.piece_sid !== null) i = byPiece.get(r.piece_sid);
      if (i === undefined) for (const c of hmLeaves(ctx, r)) if ((i = byHm.get(c)) !== undefined) break;
      if (i === undefined) for (const [re, j] of pats) if (re.test(r.title)) { i = j; break; }
      idx.set(r.id, i ?? -1);
    }
    // gurari folder groups → the smallest series id in the group names the course.
    const groups = new Map<string, string[]>();
    for (const r of rows) {
      const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
      if (!s?.teacher) continue;
      const g = gurariGroupOf(s.label_parts);
      const l = groups.get(g) ?? [];
      if (!l.includes(s.id)) l.push(s.id);
      groups.set(g, l);
    }
    const gurariGroups = new Map<string, string>();
    for (const ids of groups.values()) {
      const name = [...ids].sort()[0] as string;
      for (const id of ids) gurariGroups.set(id, name);
    }
    // Course order: maamar, then the class (unit) as it comes, its order, part number,
    // a number in the title, ordinal.
    const sortRows = (a: RecordingDetail, b: RecordingDetail) => {
      const ia = idx.get(a.id) ?? -1;
      const ib = idx.get(b.id) ?? -1;
      if (ia !== ib) return (ia < 0 ? 1e6 : ia) - (ib < 0 ? 1e6 : ib);
      const ua = a.units[0]?.uid ?? null;
      const ub = b.units[0]?.uid ?? null;
      if (ua !== null && ua === ub) return orderIn(a, ua) - orderIn(b, ub);
      return (a.series_id ?? '').localeCompare(b.series_id ?? '') || (ua ?? 0) - (ub ?? 0) || (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || titleNum(a.title) - titleNum(b.title) || a.o - b.o;
    };
    const byMaamar: RecordingDetail[][] = h.maamarim.map(() => []);
    const other: RecordingDetail[] = [];
    for (const r of [...rows].sort(sortRows)) {
      const i = idx.get(r.id) ?? -1;
      if (i < 0) other.push(r);
      else (byMaamar[i] as RecordingDetail[]).push(r);
    }
    const cm = new Map<string, Course>();
    for (const r of [...rows].sort(sortRows)) {
      const id = courseId(ctx, r, gurariGroups);
      let c = cm.get(id);
      if (!c) {
        c = { id, speaker: r.speaker_id, label: courseLabel(ctx, id, r), rows: [], seconds: 0, reach: new Set() };
        cm.set(id, c);
      }
      c.rows.push(r);
      c.seconds += r.duration_s ?? 0;
      const i = idx.get(r.id) ?? -1;
      if (i >= 0) c.reach.add(i);
    }
    // Courses: most hours first.
    const courses = [...cm.values()].sort((a, b) => b.seconds - a.seconds);
    return { h, byMaamar, other, idx, courses, rows };
  });
}

const SRC_LABEL: Record<string, Bilingual> = {
  hm: { en: 'Heichal Menachem classes', he: 'שיעורים מהיכל מנחם' },
  oz: { en: 'Otzer HaChassidus classes', he: 'שיעורים מאוצר החסידות' },
};

function courseLabel(ctx: SiteCtx, id: string, r: RecordingDetail): string {
  const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
  if (s?.teacher) {
    const g = gurariGroupOf(s.label_parts).split('/');
    return `<span dir="auto">${esc(g[g.length - 1] ?? s.label)}</span>`;
  }
  // otzer's series label: language only (its class count is the series', not this site's).
  if (s?.src === 'otzer') return `<span dir="auto">${esc(s.label_parts[1] ?? s.label)}</span>`;
  if (s) return `<span dir="auto">${esc(s.label_parts[s.label_parts.length - 1] ?? s.label)}</span>`;
  const k = id.slice(0, 2);
  return ctx.b(SRC_LABEL[k] ?? SRC_LABEL['hm']);
}

/** Course title: the teacher, then the course label. */
export function courseTitle(ctx: SiteCtx, c: Course): string {
  return `${ctx.speakerHtml(c.speaker)} <span class="hm-course-sub">${c.label}</span>`;
}

export function hoursOf(seconds: number): number {
  return seconds >= 36000 ? Math.round(seconds / 3600) : Math.round(seconds / 360) / 10;
}

/** "117 h" / "117 שעות" with a big number. */
export function hoursHtml(seconds: number): string {
  const h = hoursOf(seconds).toLocaleString('en-US');
  return `<span class="hm-hours"><b>${h}</b> <span class="ui-en">h</span><span class="ui-he" lang="he" dir="rtl">שעות</span></span>`;
}

export function hebYearOf(y: number | undefined): string {
  if (!y) return '';
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];
  const n = y % 1000;
  let s = (hundreds[Math.floor(n / 100)] ?? '') + (tens[Math.floor((n % 100) / 10)] ?? '') + (ones[n % 10] ?? '');
  s = s.replace('יה', 'טו').replace('יו', 'טז');
  return s.length > 1 ? `${s.slice(0, -1)}״${s.slice(-1)}` : `${s}׳`;
}

/** The maamar's when-line: occasion and year, bilingual. */
export function whenHtml(m: Maamar): string {
  const parts: string[] = [];
  const y = m.year ? `<span class="ui-en">${m.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYearOf(m.year)}</span>` : '';
  if (m.when) parts.push(`<span class="ui-en">${esc(m.when.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(m.when.he)}</span>`);
  if (y) parts.push(y);
  return parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ');
}

/** Hidden heard/current markers: the framework marks `.ms-row[data-id]` elements heard and current. */
export function markers(rows: RecordingDetail[]): string {
  return rows.map((r) => `<i class="ms-row" data-id="${esc(r.id)}" hidden></i>`).join('');
}
