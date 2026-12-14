/**
 * seligson's helpers (not a module: no route names it). Everything here reads fields of the data
 * layer (docs/data-layer.md#zichronos): `RecordingDetail.zichronos` (listing, installments,
 * piece_of, year_place …), the `cal` facet and `sources/zichronos-subjects.json`. Nothing reads a
 * title: a recording's place in the year is its `cal` sids, its kind is `is_full` and `l`.
 *
 * The site's selection holds every zichronos row that is not a copy (`zichronos_copy`): the 493
 * counted recordings and the 404 pieces (a piece is a part of a full recording, posted on its own;
 * `zichronos.piece_of`). Lists show each recording once: a piece is left out wherever its full
 * recording is also listed (`oneEach`), so a day page still lists a piece whose full recording is
 * filed under another day (data-layer.md "Pieces").
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bilingual, RecordingDetail, Sid, ZichronosFields, ZichronosSubject } from '@tlt/data/types';
import { DATA_FILES } from '@tlt/data/types';
import { ROW_LABELS, esc, type SiteCtx } from '../../../build/context';
import { renderRow, type RowData } from '../../../framework/shared/row';
import { toHtml } from '../../../framework/shared/vnode';
import { hebNum, num } from '../../../framework/shared/format';
import { MONTH_ORDER, monthName } from '../../../framework/modules/util';

export type Row = RecordingDetail;

/** The zichronos fields of a row of this site (every row has them). */
export function zf(r: Row): ZichronosFields {
  if (!r.zichronos) throw new Error(`zichronos: row ${r.id} has no zichronos fields`);
  return r.zichronos;
}

export const t2 = (en: string, he: string): string => `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** The teller, as the site credits him (zichronos.app's own wording). */
export const TELLER: Bilingual = { en: 'Rabbi Michoel A. Seligson', he: 'הרב מיכאל א. זליגסון' };
export const SOURCE_URL = 'https://zichronos.app/';

// --- rows ------------------------------------------------------------------------------

export const isPiece = (r: Row): boolean => r.zichronos?.piece_of != null;

/**
 * The two parts of the site: `z` the zichronos.app stories (src `zichronos`), `c` his classes in the
 * archive (HM and otzer rows of speaker 98).
 */
export type Part = 'z' | 'c';
export function pool(ctx: SiteCtx, w: Part): Row[] {
  return ctx.cache(`z:pool:${w}`, () => ctx.rows.filter((r) => (r.src === 'zichronos') === (w === 'z')));
}
export const PART_T: Record<Part, Bilingual> = {
  z: { en: 'Stories: Zichronos of the Rebbe', he: 'סיפורים: זכרונות פון רבי׳ן' },
  c: { en: 'His classes', he: 'שיעוריו' },
};

/** The counted stories: zichronos rows without pieces (493; data-layer.md#totals). */
export function counted(ctx: SiteCtx): Row[] {
  return ctx.cache('z:counted', () => pool(ctx, 'z').filter((r) => !isPiece(r)));
}

/** Any zichronos row by id, the selection's or not (an index reference can name a copy). */
export function rowById(ctx: SiteCtx, id: string): Row | undefined {
  return ctx.model.byId.get(id);
}

/** Each recording once: a piece goes when its full recording is in the same list. */
export function oneEach(rows: Row[]): Row[] {
  const ids = new Set(rows.map((r) => r.id));
  return rows.filter((r) => {
    const p = r.zichronos?.piece_of;
    return !p || !ids.has(p.id);
  });
}

/** Full (15 minutes and up, or in parts), short, or in Hebrew: the site's three shelves (`is_full`, `l`). */
export type Kind = 'full' | 'short' | 'hebrew';
export const KINDS: Kind[] = ['full', 'short', 'hebrew'];
export function kindOf(r: Row): Kind {
  if (r.l === 'he') return 'hebrew';
  return zf(r).is_full ? 'full' : 'short';
}
export const KIND_T: Record<Kind, Bilingual> = {
  full: { en: 'Full recordings', he: 'הקלטות מלאות' },
  short: { en: 'Short clips', he: 'קטעים קצרים' },
  hebrew: { en: 'In Hebrew', he: 'בעברית' },
};
export const KIND_SUB: Record<Kind, Bilingual> = {
  full: { en: '15 minutes and up, or told in parts', he: 'רבע שעה ומעלה, או בכמה חלקים' },
  short: { en: 'A few minutes each', he: 'דקות ספורות כל אחד' },
  hebrew: { en: 'Zichronos in Hebrew', he: 'זכרונות בעברית' },
};

/**
 * Order inside a group: stories full recordings first, then by title (a sort, not a reading of
 * it); classes in their HM class order (`units[].ord`), then by ordinal.
 */
export function order(rows: Row[]): Row[] {
  const full = (r: Row) => Number(r.zichronos?.is_full ?? false);
  const uid = (r: Row) => r.units[0]?.uid ?? -1;
  const ord = (r: Row) => r.units[0]?.ord ?? 1e6;
  return [...rows].sort((a, b) => {
    const za = a.zichronos ? 0 : 1;
    const zb = b.zichronos ? 0 : 1;
    if (za !== zb) return za - zb;
    if (!za) return full(b) - full(a) || a.title.localeCompare(b.title, 'en') || a.o - b.o;
    return uid(a) - uid(b) || ord(a) - ord(b) || a.o - b.o;
  });
}

// --- places in the year ------------------------------------------------------------------

const DAY_RE = /^cal:(\d\d)-(\d\d)$/;
const MONTH_RE = /^cal:(\d\d)$/;
export const isDay = (s: string): boolean => DAY_RE.test(s);

/** Months a named period falls in, from the luach (`DayCopy.named`): `cal:bein_hametzarim` → Tammuz, Av. */
export function namedMonths(ctx: SiteCtx): Map<Sid, string[]> {
  return ctx.cache('z:namedMonths', () => {
    const m = new Map<Sid, Set<string>>();
    for (const d of ctx.days) for (const s of d.named) {
      const mm = d.cal.slice(4, 6);
      const set = m.get(s) ?? new Set<string>();
      set.add(mm);
      m.set(s, set);
    }
    return new Map([...m].map(([s, set]) => [s, MONTH_ORDER.filter((mm) => set.has(mm))]));
  });
}

/** The month (`MM`) of a cal sid: itself, its parent in the subjects' tree, or a named period's months. */
export function monthsOfSid(ctx: SiteCtx, sid: Sid): string[] {
  const m = MONTH_RE.exec(sid);
  if (m) return [m[1] as string];
  const s = ctx.subject(sid);
  const parent = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  const pm = parent ? MONTH_RE.exec(parent.sid) : null;
  if (pm) return [pm[1] as string];
  return namedMonths(ctx).get(sid) ?? [];
}

/** Months of a row, in year order. */
export function monthsOf(ctx: SiteCtx, r: Row): string[] {
  const set = new Set(r.cal.flatMap((s) => monthsOfSid(ctx, s)));
  return MONTH_ORDER.filter((mm) => set.has(mm));
}

/** Rows filed under a month: the month itself, a day of it, or a named period in it (each recording once). */
export function monthRows(ctx: SiteCtx, mm: string, w: Part = 'z'): Row[] {
  return ctx.cache(`z:month:${w}:${mm}`, () => oneEach(pool(ctx, w).filter((r) => monthsOf(ctx, r).includes(mm))));
}

/** Rows filed under one cal sid (a day, a month as a whole, a named period), each recording once. */
export function sidRows(ctx: SiteCtx, sid: Sid, w: Part = 'z'): Row[] {
  return ctx.cache(`z:sid:${w}:${sid}`, () => oneEach(pool(ctx, w).filter((r) => r.cal.includes(sid))));
}

/** Months that have rows of part `w`, in year order. */
export function monthsWithRows(ctx: SiteCtx, w: Part = 'z'): string[] {
  return MONTH_ORDER.filter((mm) => monthRows(ctx, mm, w).length > 0);
}

/** Every day sid with rows of part `w`, in year order. */
export function daysWithRows(ctx: SiteCtx, w: Part = 'z'): Sid[] {
  return ctx.cache(`z:days:${w}`, () => {
    const s = new Set<Sid>();
    for (const r of pool(ctx, w)) for (const c of r.cal) if (isDay(c)) s.add(c);
    return [...s].filter((d) => sidRows(ctx, d, w).length > 0).sort((a, b) => dayOrder(a) - dayOrder(b));
  });
}

export function dayOrder(sid: Sid): number {
  const m = DAY_RE.exec(sid);
  return m ? MONTH_ORDER.indexOf(m[1] as string) * 100 + Number(m[2]) : 1e6;
}

/** "15 Nisan" / "ט״ו ניסן" (the date) and the day's name when the data names it ("Pesach"). */
export function dayParts(ctx: SiteCtx, sid: Sid): { date: Bilingual; name: Bilingual | null } {
  const m = DAY_RE.exec(sid);
  const mm = m ? (m[1] as string) : '';
  const d = m ? Number(m[2]) : 0;
  const mn = monthName(ctx, mm);
  const s = ctx.subject(sid);
  const named = s?.cal_kind === 'named_date' && (s.label_en || s.label_he);
  return {
    date: { en: `${d} ${mn.en}`, he: `${hebNum(d)} ${mn.he}` },
    name: named ? { en: s.label_en ?? s.label_he ?? '', he: s.label_he ?? s.label_en ?? '' } : null,
  };
}

/** "15 Nisan · Pesach" as HTML. */
export function dayLabel(ctx: SiteCtx, sid: Sid): string {
  const p = dayParts(ctx, sid);
  return ctx.b(p.date) + (p.name ? `${SEP}${ctx.b(p.name)}` : '');
}

/** A cal sid's label: a day as dayLabel, else the subject's label (a month, a named period). */
export function calLabel(ctx: SiteCtx, sid: Sid): string {
  return isDay(sid) ? dayLabel(ctx, sid) : ctx.subjectHtml(sid);
}

// --- paths -------------------------------------------------------------------------------

export const dayPath = (ctx: SiteCtx, sid: Sid): string => `${ctx.base}/day/${sid.slice(4)}/`;
export const monthPath = (ctx: SiteCtx, mm: string): string => `${ctx.base}/year/${mm}/`;
/** A recording's page on the seligson site (also from another site of the collection, e.g. sippurim). */
export const recPathOf = (ctx: SiteCtx, siteId: string): string => `${ctx.site.slug === 'seligson' ? ctx.base : '/seligson'}/r/${siteId}/`;

/** Where a cal sid is shown on this site: a day page, a month page, or the month page of a named period. */
export function calHref(ctx: SiteCtx, sid: Sid): string | null {
  if (isDay(sid)) return dayPath(ctx, sid);
  const m = MONTH_RE.exec(sid);
  if (m) return monthPath(ctx, m[1] as string);
  const mm = monthsOfSid(ctx, sid)[0];
  return mm ? `${monthPath(ctx, mm)}#${periodId(sid)}` : null;
}
export const periodId = (sid: Sid): string => `n-${sid.slice(4).replace(/_/g, '-')}`;

/**
 * A recording's page on this site: its own for a counted recording; a piece's is its full
 * recording's page at the part it is (`#i<n>`).
 */
export function recHref(ctx: SiteCtx, r: Row): string {
  if (!r.zichronos) return ctx.archiveUrl(r.id);
  const z = zf(r);
  if (z.piece_of) {
    const full = rowById(ctx, z.piece_of.id);
    if (full?.zichronos && !full.zichronos.piece_of) return `${recPathOf(ctx, full.zichronos.site_id)}${z.piece_of.installment ? `#i${z.piece_of.installment}` : ''}`;
    return ctx.archiveUrl(r.id);
  }
  return recPathOf(ctx, z.site_id);
}

// --- rows as HTML -------------------------------------------------------------------------

/** "No. 1214 · 7 parts", or for a piece "Part 3 of No. 795". */
export function rowX(ctx: SiteCtx, r: Row): [string, string] | null {
  if (!r.zichronos) return null;
  const z = zf(r);
  if (z.piece_of) {
    const full = rowById(ctx, z.piece_of.id)?.zichronos;
    const no = full?.n ?? null;
    const i = z.piece_of.installment;
    if (i && no) return [`Part ${i} of No. ${no}`, `חלק ${i} של מס׳ ${no}`];
    if (no) return [`From No. ${no}`, `מתוך מס׳ ${no}`];
    return null;
  }
  const en: string[] = [];
  const he: string[] = [];
  if (z.n) {
    en.push(`No. ${z.n}`);
    he.push(`מס׳ ${z.n}`);
  }
  if (z.installments.length > 1) {
    en.push(`${z.installments.length} parts`);
    he.push(`${z.installments.length} חלקים`);
  }
  return en.length ? [en.join(' · '), he.join(' · ')] : null;
}

/** A row whose "details" link opens its page on this site (the archive link is on that page). */
export function rowData(ctx: SiteCtx, r: Row, x?: [string, string] | null): RowData {
  const d = ctx.rowData(r, x === undefined ? rowX(ctx, r) : x);
  d.r = recHref(ctx, r);
  return d;
}

export function rowHtml(ctx: SiteCtx, r: Row, x?: [string, string] | null): string {
  return toHtml(renderRow(rowData(ctx, r, x), ROW_LABELS));
}

/** A playable list (the framework's markup) of this site's rows. */
export function listHtml(ctx: SiteCtx, rows: Row[], x?: (r: Row) => [string, string] | null): string {
  if (!rows.length) return '';
  return `<ul class="ms-list${rows.length > 12 ? ' ms-list-c' : ''}" data-ms-list>${rows.map((r) => rowHtml(ctx, r, x ? x(r) : undefined)).join('')}</ul>`;
}

export function playAll(ctx: SiteCtx, rows: Row[]): string {
  return rows.some((r) => r.play) && rows.length > 1 ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
}

/** "12 recordings · 3.5 hours" (the framework's words). */
export function stats(ctx: SiteCtx, rows: Row[]): string {
  return ctx.statsHtml(rows, false);
}

export function hoursOf(rows: Row[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10;
}

export function countN(n: number): string {
  return `<span class="ms-n">${num(n)}</span>`;
}

// --- Rabbi Seligson's index ----------------------------------------------------------------

export type IKind = ZichronosSubject['kind'];
export const IKINDS: IKind[] = ['date', 'occasion', 'month', 'year', 'topic'];
export const IKIND_SLUG: Record<IKind, string> = { date: 'dates', occasion: 'occasions', month: 'months', year: 'years', topic: 'topics' };
export const IKIND_T: Record<IKind, Bilingual> = {
  date: { en: 'Dates', he: 'תאריכים' },
  occasion: { en: 'Occasions', he: 'מועדים' },
  month: { en: 'Months', he: 'חודשים' },
  year: { en: 'Years', he: 'שנים' },
  topic: { en: 'Topics', he: 'נושאים' },
};
export const IKIND_SUB: Record<IKind, Bilingual> = {
  date: { en: 'A day of the year: 19 Kislev, Yud Shevat …', he: 'יום בשנה: י״ט כסלו, י׳ שבט …' },
  occasion: { en: 'Yomim tovim and seasons: Chanukah, Purim, Shavuos …', he: 'ימים טובים ותקופות: חנוכה, פורים, שבועות …' },
  month: { en: 'A month as a whole: Tishrei, Nissan, Sivan …', he: 'חודש שלם: תשרי, ניסן, סיון …' },
  year: { en: 'A year of the Rebbe’s leadership: 5712, 5741 …', he: 'שנה בנשיאות הרבי: תשי״ב, תשמ״א …' },
  topic: { en: 'People, places, books and themes, A to Z', he: 'אנשים, מקומות, ספרים ונושאים, לפי א״ב' },
};

/** `sources/zichronos-subjects.json` (237 subjects in index order); [] in builds without it. */
export function subjects(ctx: SiteCtx): ZichronosSubject[] {
  return ctx.cache('z:subjects', () => {
    if (!ctx.model.manifest.files.some((f) => f.path === DATA_FILES.zichronosSubjects)) return [];
    return JSON.parse(readFileSync(join(ctx.model.dir, DATA_FILES.zichronosSubjects), 'utf8')) as ZichronosSubject[];
  });
}

export function subjectByKey(ctx: SiteCtx): Map<number, ZichronosSubject> {
  return ctx.cache('z:subjByKey', () => new Map(subjects(ctx).map((s) => [s.key, s])));
}

export const subjectPath = (ctx: SiteCtx, s: ZichronosSubject): string => `${ctx.base}/index/${IKIND_SLUG[s.kind]}/${s.no}/`;

/** A kind's subjects in the order its page lists them: by place in the year, by year, else the index's order. */
export function kindSubjects(ctx: SiteCtx, k: IKind): ZichronosSubject[] {
  const list = subjects(ctx).filter((s) => s.kind === k);
  const calKey = (s: ZichronosSubject) => {
    const c = s.cal[0];
    if (!c) return 1e7;
    if (isDay(c)) return dayOrder(c);
    const m = MONTH_RE.exec(c);
    if (m) return MONTH_ORDER.indexOf(m[1] as string) * 100;
    const mm = monthsOfSid(ctx, c)[0];
    return mm ? MONTH_ORDER.indexOf(mm) * 100 + 50 : 1e6;
  };
  if (k === 'year') return [...list].sort((a, b) => (a.heb_year ?? 1e5) - (b.heb_year ?? 1e5) || a.no - b.no);
  if (k === 'topic') return list;
  return [...list].sort((a, b) => calKey(a) - calKey(b) || a.no - b.no);
}

/** The index's references of a subject as rows (each reference once), with the index's own note. */
export function refRows(ctx: SiteCtx, s: ZichronosSubject): { r: Row; label: string; n: string }[] {
  const out: { r: Row; label: string; n: string }[] = [];
  for (const ref of s.refs) {
    const r = rowById(ctx, ref.id);
    if (r) out.push({ r, label: ref.label, n: ref.n });
  }
  return out;
}

// --- his classes ------------------------------------------------------------------------------

/**
 * His classes in groups by their own fields: the work they are on (`work`: Hayom Yom, Likkutei
 * Torah …), else their genre (`genre:farbrengen`), else "Other classes". Largest first.
 */
export function classGroups(ctx: SiteCtx, rows: Row[]): { key: string; label: string; rows: Row[] }[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const k = r.work[0] ?? r.genre.find((g) => g !== 'genre:daily') ?? '';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m]
    .sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([k, rs]) => ({ key: k ? ctx.sectionKey(k) : 'other', label: k ? ctx.subjectHtml(k) : t2('Other classes', 'שיעורים נוספים'), rows: order(rs) }));
}

/** A heading that names the part of the site a block of rows comes from. */
export function partHead(ctx: SiteCtx, w: Part, n: number, id: string, extra = ''): string {
  return `<h2 class="zk-part zk-part-${w}" id="${esc(id)}">${ctx.b(PART_T[w])} ${countN(n)}${extra}</h2>`;
}
