/**
 * Tanya Yomi portions in the explorer's terms (data-layer.md, "Tanya Yomi portions"). Pure
 * helpers over `calendar/tanya-yomi.json` and the luach's `learning.tanya.portion`: they read
 * `tyid`, `cycle`, `ord`, `cal`, `chapters[].sid` / `part` and `r`, never a label, `unit`,
 * `from` or `until` (those are display strings, shown as they are). The cycle always comes from
 * the portion (`cycle`), never from the date's own year.
 *
 * Wording is shared with the archive, landing page and mini-sites: "Middle of {chapter}" /
 * "אמצע {chapter}", "Regular year" / "שנה פשוטה", "Leap year" / "שנה מעוברת".
 */
import type { Subject, TanyaPart, TanyaYomi, TanyaYomiPortion } from '@tlt/data/types';

type Lang = 'he' | 'en';
type Cycle = TanyaYomiPortion['cycle'];

/** The word before the chapter for each `part`: "Middle of <chapter>" / "אמצע <chapter>". */
export const PART: Record<TanyaPart, { en: string; he: string }> = {
  whole: { en: 'The whole of', he: 'כל' },
  start: { en: 'Start of', he: 'תחילת' },
  middle: { en: 'Middle of', he: 'אמצע' },
  end: { en: 'End of', he: 'סוף' },
};

export const CYCLE: Record<Cycle, { en: string; he: string }> = {
  regular: { en: 'Regular year', he: 'שנה פשוטה' },
  leap: { en: 'Leap year', he: 'שנה מעוברת' },
};

/** Cycles in display order. */
export const CYCLES: readonly Cycle[] = ['regular', 'leap'];

export const partPrefix = (part: TanyaPart, lang: Lang): string => PART[part][lang];
export const partText = (part: TanyaPart, chapter: string, lang: Lang): string => `${PART[part][lang]} ${chapter}`;
export const cycleText = (cycle: Cycle, lang: Lang): string => CYCLE[cycle][lang];

/** tyid → portion. */
export function portionMap(ty: TanyaYomi): Map<number, TanyaYomiPortion> {
  return new Map(ty.portions.map((p) => [p.tyid, p]));
}

/** The portions that cover a chapter sid (`by_sid`), each once. */
export function portionsOf(ty: TanyaYomi | null, byTyid: ReadonlyMap<number, TanyaYomiPortion>, sid: string): TanyaYomiPortion[] {
  if (!ty) return [];
  const out: TanyaYomiPortion[] = [];
  for (const t of new Set(ty.by_sid[sid] ?? [])) {
    const p = byTyid.get(t);
    if (p) out.push(p);
  }
  return out;
}

export interface CycleGroup {
  cycle: Cycle;
  /** In schedule order (`ord`, then `tyid` for the 29+30 portion). */
  portions: TanyaYomiPortion[];
  /** Recordings over the group's portions. */
  rows: number;
}

/** Portions grouped by cycle (regular, then leap), each in schedule order; empty cycles left out. */
export function byCycle(ps: readonly TanyaYomiPortion[]): CycleGroup[] {
  return CYCLES.map((cycle) => {
    const portions = ps.filter((p) => p.cycle === cycle).sort((a, b) => a.ord - b.ord || a.tyid - b.tyid);
    return { cycle, portions, rows: portions.reduce((n, p) => n + p.r.length, 0) };
  }).filter((g) => g.portions.length > 0);
}

type Labelled = Pick<Subject, 'label_he' | 'label_en'> & { n?: number | null };
const lab = (x: Pick<Subject, 'label_he' | 'label_en'> | undefined, lang: Lang): string =>
  x ? ((lang === 'he' ? x.label_he || x.label_en : x.label_en || x.label_he) ?? '') : '';

/**
 * A chapter's name with its work, from fields: the parent subject's label, then the chapter's
 * own label (`Likkutei Amarim Chapter 12`, `אגרת הקודש פרק כז`). In English, a chapter with no
 * English label shows its number (`Subject.n`) rather than the Hebrew label: `Igeres HaKodesh 27`.
 */
export function chapterName(s: Labelled, parent: Pick<Subject, 'label_he' | 'label_en'> | undefined, lang: Lang): string {
  const own = lang === 'en' && !s.label_en && s.n != null ? String(s.n) : lab(s, lang);
  const p = lab(parent, lang);
  return p ? `${p} ${own}` : own;
}
