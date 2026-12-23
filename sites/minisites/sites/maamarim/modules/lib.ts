/**
 * maamarim: the per-maamar table every page of this site reads, and the small renderers
 * they share (catalogue entries, year marks, bilingual strings of this site).
 *
 * A "maamar" is a `piece_sid` whose owner part is not `none` (maamarim.md, Data selection):
 * the 1,018 `piece:none:…` sids are HM leaf-category names (ניטל, a niggun album …), not maamarim.
 * `site.json` leaves them out with the select DSL's `like`, so every row here is a maamar.
 * The page key is the first 10 hex digits of sha256(piece_sid): transliteration-free and stable
 * across builds, so other sites can link to `/maamarim/m/<key>/` with the same formula.
 */
import { createHash } from 'node:crypto';
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { bySpeaker } from '../../../framework/modules/util';

/** The Rebbe: his own recording of a maamar is "the source". */
export const REBBE = 87;

/** The seven Rebbeim of the lineage view, in order. */
export const REBBEIM: Sid[] = [
  'rebbe:admur_hazaken',
  'rebbe:admur_haemtzai',
  'rebbe:tzemach_tzedek',
  'rebbe:maharash',
  'rebbe:rashab',
  'rebbe:rayatz',
  'rebbe:rebbe',
];

export interface PieceInfo {
  sid: Sid;
  key: string;
  label: string;
  year: number | null;
  /**
   * The label already spells `year` (pieces.json `label_year`, unified subjects `label_year`).
   * undefined when the data does not say (a piece only a teacher file names, older builds): the
   * label is then shown as it is, with no year mark.
   */
  labelYear: boolean | null | undefined;
  /** `rebbe:…` or `work:…` (the sid's owner part, as pieces.json gives it). */
  owner: Sid | null;
  /** The Rebbe the maamar belongs to: the owner, or the Rebbe above the owner work. */
  rebbe: Sid | null;
  /** Canonical rows of the selection, ordinal order. */
  rows: RecordingDetail[];
  /** Distinct non-null speakers, the Rebbe included. */
  speakers: number[];
  hasRebbe: boolean;
  /** Rows matched on the opening words only (`piece_method` = `dibur_only`). */
  dibur: number;
  seconds: number;
  parsha: Sid[];
  /** `cal` sids any row carries as occasion (or both), whole months left out. */
  occ: Sid[];
  /** Same label, other pieces (other years or owners). */
  siblings: Sid[];
  /** The maamar's text online and its site (pieces.json `ext_url`, `ext_src`; pipeline d1-7), or null. */
  extUrl: string | null;
  extSrc: 'chabadorg' | 'chabadlibrary' | null;
  /** How the owner work was decided (pieces.json `work_method`): `recordings` means inferred from its recordings. */
  workMethod: string | null;
}

export function pieceKey(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

/** The Rebbe above a subject (itself when it is one). */
export function rebbeOf(ctx: SiteCtx, sid: Sid | null): Sid | null {
  let s = sid ? ctx.subject(sid) : undefined;
  while (s) {
    if (s.sid.startsWith('rebbe:')) return s.sid;
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return null;
}

/** Every maamar of the selection, keyed by sid (memoised). Throws on a key collision. */
export function pieces(ctx: SiteCtx): Map<Sid, PieceInfo> {
  return ctx.cache('maamarim:pieces', () => {
    const by = new Map<Sid, RecordingDetail[]>();
    for (const r of ctx.rows) {
      if (!r.piece_sid) continue;
      // Pieces that are not maamarim (data `kind` label / category / sicha; rows flagged
      // `piece_not_maamar`) get no maamar page: e.g. d91b762aec, a 204-class course filed under one
      // label. Their recordings stay on their sefer's section pages.
      if (r.flags.includes('piece_not_maamar')) continue;
      const kind = ctx.model.pieces.get(r.piece_sid)?.kind;
      if (kind && kind !== 'maamar') continue;
      const l = by.get(r.piece_sid) ?? [];
      l.push(r);
      by.set(r.piece_sid, l);
    }
    const out = new Map<Sid, PieceInfo>();
    const keys = new Map<string, Sid>();
    for (const [sid, rows] of by) {
      const pc = ctx.model.pieces.get(sid);
      const s = ctx.subject(sid);
      const key = pieceKey(sid);
      const clash = keys.get(key);
      if (clash) throw new Error(`maamarim: page key ${key} is shared by ${clash} and ${sid}`);
      keys.set(key, sid);
      const owner = pc?.owner ?? null;
      const sp = [...new Set(rows.map((r) => r.speaker_id).filter((x): x is number => x !== null))].sort((a, b) => a - b);
      const parsha = [...new Set(rows.flatMap((r) => r.parsha))];
      const occ = [...new Set(rows.flatMap((r) => r.cal.filter((c) => !/^cal:\d\d$/.test(c) && (r.cal_role[c] === 'occasion' || r.cal_role[c] === 'both'))))];
      out.set(sid, {
        sid,
        key,
        label: (pc?.label_he ?? s?.label_he ?? sid).trim(),
        year: pc?.year ?? null,
        labelYear: pc?.label_year,
        owner,
        rebbe: rebbeOf(ctx, owner),
        rows,
        speakers: sp,
        hasRebbe: sp.includes(REBBE),
        dibur: rows.filter((r) => r.piece_method === 'dibur_only').length,
        seconds: rows.reduce((a, r) => a + (r.duration_s ?? 0), 0),
        parsha,
        occ,
        siblings: [],
        extUrl: pc?.ext_url ?? null,
        extSrc: pc?.ext_src ?? null,
        workMethod: pc?.work_method ?? null,
      });
    }
    const byLabel = new Map<string, Sid[]>();
    for (const p of out.values()) byLabel.set(norm(p.label), [...(byLabel.get(norm(p.label)) ?? []), p.sid]);
    for (const p of out.values()) p.siblings = (byLabel.get(norm(p.label)) ?? []).filter((x) => x !== p.sid);
    return out;
  });
}

/** Label for comparing and sorting: no quotes, geresh or niqqud, single spaces. */
export function norm(s: string): string {
  return s.replace(/[֑-ׇ]/g, '').replace(/["'״׳`’]/g, '').replace(/\s+/g, ' ').trim();
}

/** Escape for text content only (quotes stay as they are; never use in an attribute). */
export function escText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** True when the piece's year belongs beside its label: it has one and the data says the label does not spell it. */
export function showsYear(p: Pick<PieceInfo, 'year' | 'labelYear'>): boolean {
  return !!p.year && p.labelYear === false;
}

/** Hebrew collation of two labels (sofit letters sort with their base letter). */
const SOFIT: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
export function sortKey(s: string): string {
  const k = norm(s).replace(/[ךםןףץ]/g, (c) => SOFIT[c] ?? c);
  // Leading numbering or brackets (`(2) כי תצא`) do not count.
  const i = k.search(/[\u05D0-\u05EA]/);
  return i > 0 ? k.slice(i) : k;
}

export function pieceHref(ctx: SiteCtx, p: PieceInfo): string {
  return `${ctx.base}/m/${p.key}/`;
}

/**
 * Year mark of a piece: Hebrew letters in both interfaces (it sits beside a Hebrew title), digits
 * in a title attribute. Left out unless the data says the label does not spell the year (`showsYear`).
 */
export function yearMark(p: Pick<PieceInfo, 'year' | 'labelYear'>, cls = 'cat-y'): string {
  const y = p.year;
  if (!y || !showsYear(p)) return '';
  return `<span class="${cls}" lang="he" dir="rtl" title="${y}">${hebYear(y)}</span>`;
}

/** Year as a heading: digits in English, letters in Hebrew. */
export function yearHtml(y: number): string {
  return `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

/** Short Hebrew name of the owner (rebbe or work), for disambiguating same-label entries. */
export function ownerShort(ctx: SiteCtx, sid: Sid | null): string {
  if (!sid) return '';
  const s = ctx.subject(sid);
  return s?.label_he ?? s?.label_en ?? sid;
}

/** URL segment of a rebbe or work sid: `rebbe:admur_hazaken` → `admur-hazaken`, `work:tanya/kuntres_acharon` → `tanya-kuntres-acharon`. */
export function sidKey(sid: Sid): string {
  return sid.slice(sid.indexOf(':') + 1).replace(/[/_]+/g, '-').toLowerCase();
}

export function hrs(seconds: number): number {
  return hours(seconds);
}

/**
 * A catalogue entry: the ד"ה large, the year small beside it, and the counts.
 * `owner` adds the owner's name (on lists that mix owners).
 */
export function entry(ctx: SiteCtx, p: PieceInfo, opts: { owner?: boolean } = {}): string {
  const own = opts.owner && p.owner ? ` <span class="cat-o" dir="auto">${esc(ownerShort(ctx, p.owner))}</span>` : '';
  const src = p.hasRebbe ? ' <span class="cat-src" aria-hidden="true">◉</span>' : '';
  return `<li class="cat"><a href="${esc(pieceHref(ctx, p))}"><span class="cat-dh" dir="auto">${esc(p.label)}</span>${yearMark(p, 'cat-y')}</a>${own}${src} <span class="cat-n"><span class="ms-n">${num(p.rows.length)}</span><span class="cat-sp">${num(p.speakers.length)}</span></span></li>`;
}

/** Legend for the two numbers after every entry. */
export function legend(ctx: SiteCtx): string {
  return `<p class="cat-legend"><span class="cat-n"><span class="ms-n">n</span></span> ${ctx.t('recordings')} <span class="cat-n"><span class="cat-sp">n</span></span> ${ctx.t('speakers')} <span class="cat-src">◉</span> ${bi(S.rebbeRec[0], S.rebbeRec[1])}</p>`;
}

/**
 * A "maamar" that is really one teacher's whole course filed under one name (the source's
 * category label, e.g. "ר' יואל כהן - Series #1" on Derech Mitzvosecha). The data says so: the
 * piece's `kind` is `label` (pieces.json; DESIGN §5). `pieces()` already leaves such pieces out,
 * so this is a guard: a course that reaches a page lists its classes by section, not as parts.
 */
export function courseLike(ctx: SiteCtx, p: PieceInfo): boolean {
  return ctx.model.pieces.get(p.sid)?.kind === 'label';
}

/** Strings of this site, [en, he]. */
export const S = {
  maamarim: ['maamarim', 'מאמרים'],
  maamar: ['maamar', 'מאמר'],
  rebbeRec: ["the Rebbe's own recording", 'הקלטת הרבי'],
  source: ["The Rebbe's recording", 'הקלטת הרבי'],
  said: ['Said on', 'נאמר ב'],
  inKol: ['In Kol Rabbeinu', 'בקול רבינו'],
  thatFarbrengen: ['the farbrengen', 'ההתוועדות'],
  thatDay: ['that date, every year', 'התאריך בכל השנים'],
  thatYear: ['that year', 'השנה ההיא'],
  kolMaamarim: ["the Rebbe's maamarim", 'מאמרי הרבי'],
  teachersCols: ['Classes, by teacher', 'שיעורים, לפי מגיד שיעור'],
  parts: ['parts', 'חלקים'],
  part1: ['part', 'חלק'],
  notConfirmed: ['Year not confirmed', 'השנה לא אומתה'],
  diburNote: [
    'matched by the opening words only, not the year: they may be on another maamar that begins with the same words.',
    'זוהו לפי הדיבור המתחיל בלבד, בלי השנה: ייתכן שהם על מאמר אחר הפותח באותן מילים.',
  ],
  ofThese: ['of these classes were', 'מהשיעורים כאן'],
  whose: ['Whose', 'של'],
  parsha: ['Parsha', 'פרשה'],
  occasion: ['Occasion', 'זמן'],
  text: ['Text', 'נוסח'],
  readAt: ['Read the maamar on', 'לקריאת המאמר ב'],
  workInferred: ['sefer inferred from its recordings', 'הספר נקבע לפי ההקלטות'],
  sameDh: ['Other maamarim with this ד"ה', 'מאמרים נוספים בד״ה זה'],
  find: ['Find a maamar by its opening words', 'חיפוש מאמר לפי הדיבור המתחיל'],
  findPh: ['Type a few letters of the ד"ה', 'הקלידו כמה אותיות מהד״ה'],
  findHint: ['The list narrows as you type; nothing is sent anywhere.', 'הרשימה מצטמצמת תוך כדי הקלדה.'],
  basi: ['Basi LeGani', 'באתי לגני'],
  basiSub: ['The maamar of 10 Shevat: chapter by chapter, year by year', "המאמר של י' שבט: פרק אחר פרק, שנה אחר שנה"],
  passages: ['Passage by passage: the teachers side by side', 'קטע אחר קטע: מגידי השיעור זה לצד זה'],
  basiAll: ['All the years of Basi LeGani, by chapter', 'כל שנות באתי לגני, לפי פרקים'],
  mostTaught: ['Most taught', 'הנלמדים ביותר'],
  mostTaughtSub: ['Maamarim with three or more voices: the Rebbe and teachers', 'מאמרים עם שלושה קולות ומעלה: הרבי ומגידי השיעור'],
  thisWeek: ["This week's maamarim", 'מאמרי השבוע'],
  onParsha: ['On the parsha', 'על הפרשה'],
  coming: ['The coming occasion', 'הזמן הקרוב'],
  lineage: ['The Rebbeim', 'רבותינו נשיאינו'],
  lineageSub: ['Seven Rebbeim in order, with the maamarim of each', 'שבעת הנשיאים לפי הסדר, ומאמרי כל אחד'],
  sefarim: ['Sefarim', 'ספרים'],
  sefarimSub: ['Torah Or, Likkutei Torah, the hemshechim and more, by section', 'תורה אור, לקוטי תורה, ההמשכים ועוד, לפי הסדר'],
  alefBeis: ['Alef-beis', 'א-ב'],
  alefBeisSub: ['Every ד"ה in alphabetical order', 'כל הדיבורים המתחילים לפי סדר א-ב'],
  noYear: ['Year not given', 'ללא שנה'],
  noSection: ['Not placed in a section', 'ללא סימן'],
  allMaamarim: ['All maamarim', 'כל המאמרים'],
  noClasses: ['No class on this maamar yet: only the Rebbe’s recording.', 'אין עדיין שיעור על מאמר זה: רק הקלטת הרבי.'],
  noneWeek: ['No maamar in the archive is tied to this yet.', 'אין עדיין מאמר בארכיון הקשור לזה.'],
  tabsLabel: ['Teacher', 'מגיד שיעור'],
  partsRun: ['Parts', 'חלקים'],
  classes: ['Classes', 'שיעורים'],
  teacher1: ['teacher', 'מגיד שיעור'],
  bySection: ['Classes, by section', 'שיעורים, לפי סימן'],
  courseNote: [
    'Not one maamar: the source files a whole course by {a} under this name. Its {n} classes are listed by the section they are on ({m}).',
    'אינו מאמר אחד: המקור מתייק קורס שלם של {a} תחת שם זה. {n} השיעורים מסודרים לפי הסימן שהם עוסקים בו ({m}).',
  ],
  rebbePaged: [
    'The years are split over pages to keep each page light; the year axis above links every year on either page.',
    'השנים מחולקות לעמודים כדי שכל עמוד יהיה קל; ציר השנים שלמעלה מקשר לכל שנה בשני העמודים.',
  ],
  pagedWhy: [
    'The {n} classes are on {m} pages, split between groups; the index lists every group on both.',
    '{n} השיעורים מחולקים ל־{m} עמודים בין הקבוצות; המפתח מראה את כל הקבוצות בשניהם.',
  ],
} as const satisfies Record<string, readonly [string, string]>;

export function s(k: keyof typeof S): string {
  return bi(S[k][0], S[k][1]);
}

/** Teachers of a piece in column order (most rows first, the Rebbe left out, no-speaker last). */
export function teacherGroups(p: PieceInfo): [number | null, RecordingDetail[]][] {
  return bySpeaker(p.rows.filter((r) => r.speaker_id !== REBBE));
}
