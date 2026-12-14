/**
 * reb-shlomo-kaplan's helpers (not a module: no route names it). The site's unit is the course:
 * one maamar, mitzva, kuntres or sicha he taught, its sessions in order. A course is a join over
 * fields of the data layer; nothing here reads a title or a label to find structure
 * (docs/minisites/reb-shlomo-kaplan.md "Courses").
 *
 * Course key of a row, the first rule that applies:
 *   1. `piece_sid`                                  → the maamar (every language and run of it)
 *   2. a series whose `section_scope` is one section → that section (a Derech Mitzvosecha mitzva)
 *   3. a work and (a `year`, or a series with no section scope)
 *                                                    → that work in that year (a kuntres, a hadran)
 *   4. a series                                      → the series
 *   5. a unit of his (`units`, units.json `speaker_id` 59): the largest, then the lowest `uid`
 *   6. `title_part.stem` (the data layer's own field)
 * Rows with no key (the `genre:ideas` talks) are not in a course; /year/ lists them by day.
 * Inside a course the tracks are its series (`series_id`), else its languages (`l`).
 */
import type { Bilingual, LangCode, RecordingDetail, Sid, Unit } from '@tlt/data/types';
import { COMPACT_ROWS, esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { hebYear, yearNum } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join as pjoin } from 'node:path';

export type Row = RecordingDetail;
export type Params = Record<string, unknown>;

export const SPEAKER = 59;
/** The Rebbe as a speaker (his own recordings of a maamar), as the `maamarim` collection counts him. */
export const REBBE = 87;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

/** Bilingual chrome. */
export const t2 = (en: string, he: string): string => `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
/** Data text in its own isolate. */
export const dt = (s: string | null | undefined): string => (s ? `<span dir="auto">${esc(s)}</span>` : '');

export const LANG_T: Record<string, Bilingual> = {
  yi: { en: 'Yiddish', he: 'אידיש' },
  en: { en: 'English', he: 'אנגלית' },
  he: { en: 'Hebrew', he: 'עברית' },
};
export const LANG_ORDER: Record<string, number> = { yi: 0, en: 1, he: 2 };

// --- configuration (site.json, the home route's params) ----------------------------------

export interface WorkConf {
  work: Sid;
  key: string;
  /** Headings inside the sefer's page: a section of the work (volume), the parsha, or none. */
  group?: 'section' | 'parsha' | 'none';
  intro?: Bilingual;
}

/** The `works` list of the `/sefarim/` route: which sefarim, in which order, grouped how. */
export function works(ctx: SiteCtx): WorkConf[] {
  return ctx.cache('k:works', () => {
    const r = ctx.routes.find((x) => x.module === 'site:sefarim' && Array.isArray(x.params?.['works']));
    if (!r) throw new Error('reb-shlomo-kaplan: no site:sefarim route with params.works');
    return r.params?.['works'] as WorkConf[];
  });
}

// --- courses --------------------------------------------------------------------------

export interface Track {
  /** `s<series id>` or `l<lang>`: the anchor `#t-<key>` on the course page. */
  key: string;
  l: LangCode | null;
  series: string | null;
  label: Bilingual;
  rows: Row[];
}

export interface Course {
  id: string;
  /** URL segment under /courses/. */
  key: string;
  rule: 'piece' | 'section' | 'work_year' | 'series' | 'unit' | 'stem';
  rows: Row[];
  tracks: Track[];
  label: Bilingual;
  /** The sefer the course sits under (a top-level work), null for farbrengens. */
  work: Sid | null;
  farbrengen: boolean;
  /** Heading inside the sefer page, and its order. */
  group: { key: string; label: Bilingual; ord: number } | null;
  ord: number[];
}

/** Session order: `part_no` as the data gives it (holes kept), then the catalog order. */
export function sessionSort(rows: Row[]): Row[] {
  return [...rows].sort((a, b) => (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o);
}

function hisUnit(ctx: SiteCtx, r: Row): Unit | null {
  let best: Unit | null = null;
  for (const u of r.units) {
    const x = ctx.model.units.get(u.uid);
    if (!x || x.speaker_id !== SPEAKER) continue;
    if (!best || x.r.length > best.r.length || (x.r.length === best.r.length && x.uid < best.uid)) best = x;
  }
  return best;
}

/** The deepest of a row's works (a subject whose parent is one of the others). */
function deepestWork(ctx: SiteCtx, r: Row): Sid | null {
  const set = new Set(r.work);
  for (const w of r.work) {
    const hasChild = r.work.some((x) => x !== w && parentSid(ctx, x) === w);
    if (!hasChild) return w;
  }
  return set.size ? (r.work[0] as Sid) : null;
}

export function parentSid(ctx: SiteCtx, sid: Sid): Sid | null {
  const s = ctx.subject(sid);
  if (!s || s.parent === null) return null;
  return ctx.model.subjects[s.parent]?.sid ?? null;
}

/** The top-level work above a work (climbing parents of facet `work`). */
export function topWork(ctx: SiteCtx, sid: Sid): Sid {
  let cur = sid;
  for (;;) {
    const p = parentSid(ctx, cur);
    if (!p || ctx.subject(p)?.facet !== 'work') return cur;
    cur = p;
  }
}

function courseId(ctx: SiteCtx, r: Row): { id: string; rule: Course['rule'] } | null {
  if (r.genre.includes('genre:ideas')) return null;
  if (r.piece_sid) return { id: `p:${r.piece_sid}`, rule: 'piece' };
  const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
  if (s && s.section_scope.length === 1) return { id: `c:${s.section_scope[0]}`, rule: 'section' };
  const w = deepestWork(ctx, r);
  if (w && (r.year.length || (s && !s.section_scope.length))) return { id: `w:${w}:${r.year[0] ?? ''}`, rule: 'work_year' };
  if (s) return { id: `s:${s.id}`, rule: 'series' };
  const u = hisUnit(ctx, r);
  if (u) return { id: `u:${u.uid}`, rule: 'unit' };
  if (r.title_part) return { id: `t:${r.title_part.stem}`, rule: 'stem' };
  return null;
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function urlKey(ctx: SiteCtx, id: string, rule: Course['rule'], rows: Row[]): string {
  const rest = id.slice(2);
  switch (rule) {
    case 'piece':
    case 'section':
      return `${rule === 'piece' ? 'm' : 's'}-${slug(ctx.subject(rest)?.slug ?? createHash('sha256').update(rest).digest('hex').slice(0, 10))}`;
    case 'work_year': {
      const cut = rest.lastIndexOf(':year:');
      const w = cut < 0 ? rest.slice(0, -1) : rest.slice(0, cut);
      const y = cut < 0 ? '' : rest.slice(cut + 6);
      return `w-${slug(ctx.subject(w)?.slug ?? w)}${y ? `-${y}` : ''}`;
    }
    case 'series':
      return `series-${rest}`;
    case 'unit':
      return `u-${rest}`;
    default:
      return `r-${rows[0]?.id}`;
  }
}

function subjBi(ctx: SiteCtx, sid: Sid): Bilingual {
  const s = ctx.subject(sid);
  const he = s?.label_he ?? s?.label_en ?? sid;
  return { he, en: s?.label_en ?? he };
}

function join(a: Bilingual, b: Bilingual): Bilingual {
  return { he: `${a.he} · ${b.he}`, en: `${a.en} · ${b.en}` };
}

/** The volume of Likkutei Sichos a row is in: its `section` whose parent is the work. */
function sectionUnder(ctx: SiteCtx, r: Row, work: Sid): Sid | null {
  return r.section.find((s) => parentSid(ctx, s) === work) ?? null;
}

function courseLabel(ctx: SiteCtx, id: string, rule: Course['rule'], first: Row, work: Sid | null): Bilingual {
  const rest = id.slice(2);
  if (rule === 'piece') {
    const pc = ctx.model.pieces.get(rest);
    const s = ctx.subject(rest);
    const he = pc?.label_he ?? s?.label_he ?? rest;
    return { he, en: s?.label_en ?? he };
  }
  if (rule === 'section') return subjBi(ctx, rest);
  if (rule === 'work_year') {
    const w = deepestWork(ctx, first) as Sid;
    const y = first.year[0] ? yearNum(first.year[0]) : null;
    const base = subjBi(ctx, w);
    return y ? { he: `${base.he} ${hebYear(y)}`, en: `${base.en} ${y}` } : base;
  }
  // Likkutei Sichos without a sicha id (gap 4): the volume and the parsha or day.
  if (work === 'work:likkutei_sichos') {
    const vol = sectionUnder(ctx, first, work);
    const at = first.parsha[0] ?? first.cal.find((c) => /^cal:\d\d-\d\d$/.test(c)) ?? null;
    if (vol && at) return join(subjBi(ctx, at), subjBi(ctx, vol));
  }
  if (rule === 'series') {
    const s = ctx.model.series.get(rest);
    const n = s?.name ?? s?.label ?? rest;
    return { he: n, en: n };
  }
  if (rule === 'unit') {
    const t = ctx.model.units.get(Number(rest))?.title ?? rest;
    return { he: t, en: t };
  }
  const t = first.hm_event?.label ?? first.title_part?.stem ?? first.id;
  return { he: t, en: t };
}

function trackOf(ctx: SiteCtx, r: Row): string {
  return r.series_id ? `s${r.series_id}` : `l${r.l ?? 'x'}`;
}

function trackLabel(ctx: SiteCtx, key: string, rows: Row[], all: Map<string, Row[]>): Bilingual {
  const l = rows[0]?.l ?? null;
  const lang = l ? LANG_T[l] ?? { en: l, he: l } : { en: 'Other', he: 'אחר' };
  const sameLang = [...all.values()].filter((rs) => rs[0]?.l === l).length;
  if (sameLang < 2) return lang;
  const s = key.startsWith('s') ? ctx.model.series.get(key.slice(1)) : undefined;
  if (s?.series_no) return { en: `${lang.en}, series ${s.series_no}`, he: `${lang.he}, סדרה ${s.series_no}` };
  return { en: `${lang.en}, another run`, he: `${lang.he}, סבב נוסף` };
}

/** Parsha sort key: the book's order, then the parsha's (as the `today` module orders them). */
export function parshaOrd(ctx: SiteCtx, sid: Sid): number {
  const s = ctx.subject(sid);
  if (!s) return 1e6;
  const book = s.parent !== null ? ctx.model.subjects[s.parent]?.ord ?? 0 : 0;
  return book * 1000 + s.ord;
}

function hemshechOrd(ctx: SiteCtx, r: Row): number {
  const h = r.hemshech;
  if (!h?.maamar) return 1e6;
  const list = ctx.cache('k:hemshechim', () => {
    const f = pjoin(ctx.model.dir, 'hemshechim.json');
    return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { key: string; maamarim: { key: string }[] }[]) : [];
  });
  const hs = list.find((x) => x.key === h.hemshech);
  const i = hs ? hs.maamarim.findIndex((m) => m.key === h.maamar) : -1;
  return i < 0 ? 1e6 : i;
}

function groupOf(ctx: SiteCtx, conf: WorkConf | undefined, work: Sid, r: Row): Course['group'] {
  const g = conf?.group ?? 'none';
  if (g === 'parsha') {
    const p = r.parsha[0];
    if (p) return { key: ctx.sectionKey(p), label: subjBi(ctx, p), ord: parshaOrd(ctx, p) };
    return { key: 'other', label: { en: 'Festivals and other days', he: 'מועדים ושאר ימים' }, ord: 1e7 };
  }
  if (g === 'section') {
    const s = sectionUnder(ctx, r, work);
    if (s) return { key: ctx.sectionKey(s), label: subjBi(ctx, s), ord: ctx.subject(s)?.ord ?? 0 };
    return { key: 'other', label: { en: 'Other', he: 'שונות' }, ord: 1e7 };
  }
  return null;
}

/** Every course, in a fixed order (by sefer, then the sefer's order). */
export function courses(ctx: SiteCtx): Course[] {
  return ctx.cache('k:courses', () => {
    const by = new Map<string, { rule: Course['rule']; rows: Row[] }>();
    for (const r of ctx.rows) {
      const k = courseId(ctx, r);
      if (!k) continue;
      const e = by.get(k.id) ?? { rule: k.rule, rows: [] };
      e.rows.push(r);
      by.set(k.id, e);
    }
    const conf = new Map(works(ctx).map((w) => [w.work, w]));
    const wOrd = new Map(works(ctx).map((w, i) => [w.work, i]));
    const out: Course[] = [];
    const keys = new Map<string, string>();
    for (const [id, e] of by) {
      const rows = sessionSort(e.rows);
      const first = rows[0] as Row;
      const pc = first.piece_sid ? ctx.model.pieces.get(first.piece_sid) : undefined;
      const own = pc?.owner && first.work.includes(pc.owner) ? pc.owner : deepestWork(ctx, first);
      const work = own ? topWork(ctx, own) : null;
      const farbrengen = rows.every((r) => r.genre.includes('genre:farbrengen'));
      const tm = new Map<string, Row[]>();
      for (const r of rows) tm.set(trackOf(ctx, r), [...(tm.get(trackOf(ctx, r)) ?? []), r]);
      const tracks: Track[] = [...tm.entries()]
        .map(([key, rs]) => ({ key, l: rs[0]?.l ?? null, series: rs[0]?.series_id ?? null, label: trackLabel(ctx, key, rs, tm), rows: rs }))
        .sort((a, b) => (LANG_ORDER[a.l ?? ''] ?? 9) - (LANG_ORDER[b.l ?? ''] ?? 9) || (ctx.model.series.get(a.series ?? '')?.series_no ?? 0) - (ctx.model.series.get(b.series ?? '')?.series_no ?? 0) || a.key.localeCompare(b.key));
      const key = urlKey(ctx, id, e.rule, rows);
      const clash = keys.get(key);
      if (clash) throw new Error(`reb-shlomo-kaplan: course key ${key} is shared by ${clash} and ${id}`);
      keys.set(key, id);
      const group = work ? groupOf(ctx, conf.get(work), work, first) : null;
      const sec = work ? sectionUnder(ctx, first, work) : null;
      const year = pc?.year ?? (first.year[0] ? yearNum(first.year[0]) ?? 0 : 0);
      const firstYear = farbrengen && first.year[0] ? yearNum(first.year[0]) ?? 0 : 0;
      out.push({
        id, key, rule: e.rule, rows, tracks, farbrengen, work, group,
        label: courseLabel(ctx, id, e.rule, first, work),
        ord: [work ? wOrd.get(work) ?? 99 : 100, group?.ord ?? 0, hemshechOrd(ctx, first), sec ? ctx.subject(sec)?.ord ?? 0 : 0, firstYear || year || 0, first.o],
      });
    }
    out.sort((a, b) => {
      for (let i = 0; i < a.ord.length; i++) {
        const d = (a.ord[i] ?? 0) - (b.ord[i] ?? 0);
        if (d) return d;
      }
      return 0;
    });
    return out;
  });
}

export function courseOf(ctx: SiteCtx): Map<string, Course> {
  return ctx.cache('k:courseOf', () => {
    const m = new Map<string, Course>();
    for (const c of courses(ctx)) for (const r of c.rows) m.set(r.id, c);
    return m;
  });
}

export function courseHref(ctx: SiteCtx, c: Course, track?: Track | null): string {
  return `${ctx.base}/courses/${c.key}/${track && c.tracks.length > 1 ? `#t-${track.key}` : ''}`;
}

export function workConf(ctx: SiteCtx, work: Sid): WorkConf | undefined {
  return works(ctx).find((w) => w.work === work);
}

export function workHref(ctx: SiteCtx, work: Sid): string | null {
  const w = workConf(ctx, work);
  return w ? `${ctx.base}/sefarim/${w.key}/` : null;
}

// --- display --------------------------------------------------------------------------

export function hours(rows: Row[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10;
}

/** "12 sessions · 11.3 hours" */
export function sessions(ctx: SiteCtx, rows: Row[]): string {
  const n = rows.length;
  const h = hours(rows);
  const s = n === 1 ? t2('1 session', 'שיעור 1') : t2(`${num(n)} sessions`, `${num(n)} שיעורים`);
  const hs = h === 1 ? t2('1 hour', 'שעה אחת') : `${num(h)} ${ctx.t('hours')}`;
  return `<span class="ms-stats">${s}${h > 0 ? `${SEP}${hs}` : ''}</span>`;
}

export function langTags(ctx: SiteCtx, rows: Row[]): string {
  const ls = [...new Set(rows.map((r) => r.l).filter((l): l is LangCode => !!l))].sort((a, b) => (LANG_ORDER[a] ?? 9) - (LANG_ORDER[b] ?? 9));
  return ls.map((l) => `<span class="kp-lang kp-lang-${l}">${ctx.b(LANG_T[l])}</span>`).join(' ');
}

/** One course as a ruled line in a list: title, sessions and hours, languages. */
export function courseItem(ctx: SiteCtx, c: Course, opts: { rows?: Row[]; track?: Track | null; lang?: boolean; note?: string } = {}): string {
  const rows = opts.rows ?? c.rows;
  const lang = opts.lang !== false ? ` ${langTags(ctx, rows)}` : '';
  return `<li class="kp-course"><a href="${esc(courseHref(ctx, c, opts.track ?? null))}"><span class="kp-course-t">${ctx.b(c.label)}</span><span class="kp-course-m">${sessions(ctx, rows)}${lang}${opts.note ?? ''}</span></a></li>`;
}

/** A row with the session number (`part_no`, as given) in the margin. */
export function sessionRow(ctx: SiteCtx, r: Row): string {
  const html = ctx.row(r);
  const no = r.part_no !== null ? String(r.part_no) : '·';
  return html.replace('<div class="ms-row-main">', `<span class="kp-no" aria-hidden="true">${esc(no)}</span><div class="ms-row-main">`);
}

export function sessionList(ctx: SiteCtx, rows: Row[], opts: { toolbar?: boolean; compact?: boolean } = {}): string {
  if (!rows.length) return '';
  const bar = opts.toolbar !== false && rows.length > 1 && rows.some((r) => r.play)
    ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`
    : '';
  const compact = rows.length > COMPACT_ROWS || opts.compact ? ' ms-list-c' : '';
  return `<div class="ms-listwrap">${bar}<ul class="ms-list kp-sessions${compact}" data-ms-list>${rows.map((r) => sessionRow(ctx, r)).join('')}</ul></div>`;
}

/** The festival talks (`genre:ideas`): in no course, listed by day. */
export function ideas(ctx: SiteCtx): Row[] {
  return ctx.cache('k:ideas', () => ctx.rows.filter((r) => r.genre.includes('genre:ideas')));
}

/** The first `cal:MM-DD` sid of a row. */
export function dayOf(r: Row): Sid | null {
  return r.cal.find((c) => /^cal:\d\d-\d\d$/.test(c)) ?? null;
}

/** The months a row is in (`cal:MM`, or the month of a day sid). */
export function monthsOf(r: Row): string[] {
  const s = new Set<string>();
  for (const c of r.cal) {
    const m = /^cal:(\d\d)(?:-\d\d)?$/.exec(c);
    if (m) s.add(m[1] as string);
  }
  return [...s];
}
