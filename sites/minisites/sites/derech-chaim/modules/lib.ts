/**
 * Helpers of the derech-chaim site (docs/minisites/derech-chaim.md). Not a module: no route names it.
 *
 * Everything here is a field, never a title: a class's chapter is its `section`, its year `pass.year` (the pass through the
 * sefer), else `class_date.taught_year`; the order inside a year is the order of the source's series (`series_pos`), which is
 * the order the classes were given in.
 */
import type { Bilingual, FollowChapter, RecordingDetail, Subject } from '@tlt/data/types';
import { bi, type SiteCtx } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { hebYear, rowsUnder, secId, sections, sortInClass } from '../../../framework/modules/util';

export const WORK = 'work:derech_chaim';
export const BOOK = 'derech_chaim';

/** A chapter's place in the addresses: its number, or `hakdamah`, as the text's own pages have it. */
export const keyOf = (s: Subject): string => (s.n === null ? 'hakdamah' : String(s.n));

/** The introduction and the chapters that have classes, in the order of the sefer. */
export function chapters(ctx: SiteCtx): Subject[] {
  return ctx.cache('dc:chapters', () => {
    const work = ctx.subject(WORK);
    if (!work) throw new Error(`derech-chaim: ${WORK} is not in subjects.json`);
    return [...(ctx.model.children.get(work.i) ?? [])].filter((s) => rowsUnder(ctx, ctx.rows, s.sid).length > 0).sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0));
  });
}

export const chapterHref = (ctx: SiteCtx, s: Subject): string => ctx.href('site:section', () => true, { n: keyOf(s) }) as string;

/** A chapter's text page, when a class reads from it. */
export const textOf = (ctx: SiteCtx, sid: string): (FollowChapter & { page: string }) | undefined => openTexts(ctx, BOOK).find((c) => c.sids.includes(sid));

/** The classes of one year, or of a source's set that states none. */
export interface Course { key: string; year: number | null; name: Bilingual; html: string; rows: RecordingDetail[] }

const yearOf = (r: RecordingDetail): number | null => r.pass?.year ?? r.class_date?.taught_year ?? null;
/** Otzer HaChassidus has a whole set with no year; the few others with none stand together. */
const OTZER: Bilingual = { en: 'The Otzer HaChassidus set', he: 'הסדרה שבאוצר החסידות' };
const NONE: Bilingual = { en: 'No year given', he: 'ללא שנה' };

/** `rows` by year, the earliest first, and those with no year last; each in the order they were given. */
export function byYear(rows: readonly RecordingDetail[]): Course[] {
  const at = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const k = String(yearOf(r) ?? (r.src === 'otzer' ? 'otzer' : 'no-year'));
    at.set(k, [...(at.get(k) ?? []), r]);
  }
  const rank = (k: string): number => (k === 'otzer' ? 1e5 : k === 'no-year' ? 1e6 : Number(k));
  return [...at].sort((a, b) => rank(a[0]) - rank(b[0])).map(([key, rs]) => {
    const year = key === 'otzer' || key === 'no-year' ? null : Number(key);
    const name: Bilingual = year !== null ? { en: String(year), he: hebYear(year) } : key === 'otzer' ? OTZER : NONE;
    return { key, year, name, html: bi(name.en, name.he), rows: sortInClass(rs) };
  });
}

/** `rows` as a page's groups, one for each year. */
export const yearSections = (ctx: SiteCtx, rows: readonly RecordingDetail[]): string =>
  sections(ctx, byYear(rows).map((c) => ({ id: secId('y-', c.key), label: c.html, count: c.rows.length, hours: ctx.stats(c.rows).hours, body: ctx.list(c.rows, { toolbar: false }) })));

export const courses = (ctx: SiteCtx): Course[] => ctx.cache('dc:courses', () => byYear(ctx.rows));
export const courseHref = (ctx: SiteCtx, c: Course): string => ctx.href('site:year', () => true, { year: c.key }) as string;

/** The chapters `rows` are on, in the order of the sefer. */
export const reached = (ctx: SiteCtx, rows: readonly RecordingDetail[]): Subject[] => chapters(ctx).filter((s) => rows.some((r) => r.section.includes(s.sid)));
