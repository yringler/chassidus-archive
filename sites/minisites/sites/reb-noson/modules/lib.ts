/**
 * Helpers shared by reb-noson's site modules (not a module: no route names it).
 *
 * Fields read, never a title or a label's text (AGENTS.md "Data first"):
 * - a farbrengen is a row with `genre:farbrengen`; one farbrengen is its occasion (the row's first `cal`
 *   in calendar order) and the year it was held (`class_date.taught_year`);
 * - the year: every `cal` sid of a row (any `cal_role`), a month dropped when one of its days is also there;
 *   a sid's month is itself (`cal_kind` month) or its parent (`Subject.parent`); seasons with no parent
 *   (Bein HaMetzarim, Sefiras HaOmer) have none;
 * - a row's shelf: farbrengen (`genre`), else a sefer (`work`), else the year (`cal`), else a subject;
 * - the year he taught is `class_date.taught_year` (a year a source states, never the upload ceiling).
 */
import type { Bilingual, RecordingDetail, Subject } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { hebYear, MONTH_ORDER, sortInClass } from '../../../framework/modules/util';

export type Params = Record<string, unknown>;
export type Row = RecordingDetail;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

export function t2(en: string, he: string): string {
  return `<span class="ui-en">${en}</span><span class="ui-he" lang="he" dir="rtl">${he}</span>`;
}

/** Where a row lives in this site: its farbrengen, sefer, day of the year, or subject. */
export type Shelf = 'farb' | 'sefer' | 'year' | 'subject';

export function isFarb(r: Row): boolean {
  return r.genre.includes('genre:farbrengen');
}

export function shelfOf(r: Row): Shelf {
  if (isFarb(r)) return 'farb';
  if (r.work.length) return 'sefer';
  if (r.cal.length) return 'year';
  return 'subject';
}

/** The Hebrew year the class was given (`class_date.taught_year`), or null. */
export function taught(r: Row): number | null {
  return r.class_date?.taught_year ?? null;
}

/** "5776 / תשע״ו" for a row's extra label. */
export function yearX(r: Row): [string, string] | null {
  const y = taught(r);
  return y ? [String(y), hebYear(y)] : null;
}

export function yearHtml(y: number): string {
  return `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

function monthSubject(ctx: SiteCtx, s: Subject | undefined): Subject | null {
  if (!s) return null;
  if (s.cal_kind === 'month') return s;
  const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p && p.cal_kind === 'month' ? p : null;
}

/** A cal sid's month, `MM` (`cal:03-19` → `03`), or null for a season with no month. */
export function monthOf(ctx: SiteCtx, sid: string): string | null {
  const m = monthSubject(ctx, ctx.subject(sid));
  return m ? m.sid.slice(4) : null;
}

/** Calendar order of a cal sid: month (Tishrei first), then the subject's place in it; a month before its days; seasons last. */
export function calRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  const mm = monthOf(ctx, sid);
  if (!s) return 1e9;
  if (mm === null) return 1e6 + s.ord;
  const base = MONTH_ORDER.indexOf(mm) * 1000;
  return s.cal_kind === 'month' ? base : base + 1 + s.ord;
}

/** A row's cal sids, a month dropped when one of its days (or named days) is there, in calendar order. */
export function calsOf(ctx: SiteCtx, r: Row): string[] {
  const inner = new Set(r.cal.map((c) => (ctx.subject(c)?.cal_kind === 'month' ? null : monthOf(ctx, c))).filter((m): m is string => m !== null));
  return r.cal.filter((c) => !(ctx.subject(c)?.cal_kind === 'month' && inner.has(c.slice(4)))).sort((a, b) => calRank(ctx, a) - calRank(ctx, b));
}

/** The months a row is on (`MM`), in year order. */
export function monthsOf(ctx: SiteCtx, r: Row): string[] {
  const ms = new Set(r.cal.map((c) => monthOf(ctx, c)).filter((m): m is string => m !== null));
  return MONTH_ORDER.filter((m) => ms.has(m));
}

/**
 * The heading a row goes under on a month's page: its first day or named day in that month; else a season
 * the row also carries (a season has no month: Bein HaMetzarim on a Tammuz row); else the month itself.
 */
export function headIn(ctx: SiteCtx, r: Row, mm: string): string {
  const cs = calsOf(ctx, r);
  const inMonth = cs.find((c) => monthOf(ctx, c) === mm && ctx.subject(c)?.cal_kind !== 'month');
  if (inMonth) return inMonth;
  const season = cs.find((c) => monthOf(ctx, c) === null);
  return season ?? `cal:${mm}`;
}

/** A section id on a month page: `d-03-19`, `d-bein-hametzarim`, `d-month`. */
export function headId(sid: string, mm: string): string {
  if (sid === `cal:${mm}`) return 'd-month';
  return `d-${sid.slice(4).replace(/_/g, '-')}`;
}

/** A farbrengen's occasion: the row's first cal sid in calendar order, or null. */
export function farbOcc(ctx: SiteCtx, r: Row): string | null {
  return calsOf(ctx, r)[0] ?? null;
}

export interface Farb { occ: string | null; year: number | null; rows: Row[] }

/** The farbrengens, by occasion (calendar order, none last), then year (oldest first, none last). */
export function farbrengens(ctx: SiteCtx): Farb[] {
  return ctx.cache('rn:farb', () => {
    const m = new Map<string, Farb>();
    for (const r of ctx.rows.filter(isFarb)) {
      const occ = farbOcc(ctx, r);
      const year = taught(r);
      const k = `${occ ?? ''}|${year ?? ''}`;
      let f = m.get(k);
      if (!f) m.set(k, (f = { occ, year, rows: [] }));
      f.rows.push(r);
    }
    const out = [...m.values()];
    for (const f of out) f.rows = sortInClass(f.rows);
    const occR = (f: Farb) => (f.occ ? calRank(ctx, f.occ) : 1e10);
    return out.sort((a, b) => occR(a) - occR(b) || (a.year ?? 1e5) - (b.year ?? 1e5));
  });
}

/** Rows on a sefer page, a subject page …: the selection's rows of one shelf. */
export function shelfRows(ctx: SiteCtx, s: Shelf): Row[] {
  return ctx.cache(`rn:shelf:${s}`, () => ctx.rows.filter((r) => shelfOf(r) === s));
}

/** Rows with any `cal`: the year's pages. */
export function yearRows(ctx: SiteCtx): Row[] {
  return ctx.cache('rn:year', () => ctx.rows.filter((r) => r.cal.length > 0));
}

/** Rows with a stated year, by year. */
export function byTaught(ctx: SiteCtx): Map<number, Row[]> {
  return ctx.cache('rn:taught', () => {
    const m = new Map<number, Row[]>();
    for (const r of ctx.rows) {
      const y = taught(r);
      if (y) m.set(y, [...(m.get(y) ?? []), r]);
    }
    return new Map([...m].sort((a, b) => a[0] - b[0]));
  });
}

export function bi(b: Bilingual | undefined): string {
  return b ? t2(esc(b.en), esc(b.he)) : '';
}

/** A site with one teacher: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html.split(` <span class="ms-sep" aria-hidden="true">·</span> 1 ${ctx.t('speakers')}`).join('');
}

/** Insert `extra` after the page head. */
export function afterHead(html: string, extra: string): string {
  const at = html.indexOf('</header>');
  return at < 0 ? extra + html : html.slice(0, at + 9) + extra + html.slice(at + 9);
}
