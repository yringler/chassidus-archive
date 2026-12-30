/**
 * Voices (concept-interactive.md §4): the canonical recordings of one section or piece (or
 * anything below it), grouped by speaker, then by class or series, parts in `part_no` order.
 */
import type { LangCode, Ordinal, RecordingIndex, SeriesId, SpeakerId, Src, SubjectIndex, UnitId } from '@tlt/data/types';

export interface Set_ {
  /** The class, else the series, of the rows; both null for a single recording. */
  unit: UnitId | null;
  series: SeriesId | null;
  rows: Ordinal[];
}

export interface Voice {
  sp: SpeakerId | null;
  /** Every row, in play order (sets, then parts). */
  rows: Ordinal[];
  sets: Set_[];
  seconds: number;
  langs: LangCode[];
  srcs: Src[];
  /** Sources of tier-A copies of these rows on another site. */
  also: Src[];
}

export function voicesOf(index: RecordingIndex, keys: Set<SubjectIndex>): Voice[] {
  const rows: Ordinal[] = [];
  const mine = new Set<Ordinal>();
  for (let o = 0; o < index.n; o++) {
    if (index.c[o] != null || index.dup?.[o]) continue; // copies and teacher-file duplicates
    const f = index.f[o];
    if (f && f.some((i) => keys.has(i))) {
      rows.push(o);
      mine.add(o);
    }
  }
  // A zichronos piece whose full recording is here too is reached from it (index `pc`).
  const pc = index.pc;
  if (pc) for (let k = rows.length - 1; k >= 0; k--) if (pc[rows[k]!] != null && mine.has(pc[rows[k]!]!)) mine.delete(rows.splice(k, 1)[0]!);
  // Copies folded into these rows, by source.
  const copySrc = new Map<Ordinal, Set<Src>>();
  for (let o = 0; o < index.n; o++) {
    const c = index.c[o];
    if (c == null || !mine.has(c)) continue;
    let s = copySrc.get(c);
    if (!s) copySrc.set(c, (s = new Set()));
    s.add(index.src[o]!);
  }
  const bySp = new Map<SpeakerId | null, Ordinal[]>();
  for (const o of rows) {
    const sp = index.sp[o] ?? null;
    const l = bySp.get(sp);
    if (l) l.push(o);
    else bySp.set(sp, [o]);
  }
  const out: Voice[] = [];
  for (const [sp, os] of bySp) {
    const sets = new Map<string, Set_>();
    for (const o of os) {
      const u = index.u[o];
      const se = index.se[o];
      const key = u != null ? `u:${u}` : se != null ? `s:${se}` : `o:${o}`;
      let g = sets.get(key);
      if (!g) sets.set(key, (g = { unit: u ?? null, series: u == null ? (se ?? null) : null, rows: [] }));
      g.rows.push(o);
    }
    const part = (o: Ordinal) => index.p[o] ?? Number.MAX_SAFE_INTEGER;
    for (const g of sets.values()) g.rows.sort((a, b) => part(a) - part(b) || a - b);
    // Larger sets first; singles after, each in ordinal order.
    const size = (g: Set_) => (g.unit == null && g.series == null ? 0 : g.rows.length);
    const list = [...sets.values()].sort((a, b) => size(b) - size(a) || a.rows[0]! - b.rows[0]!);
    const all = list.flatMap((g) => g.rows);
    const langs = new Set<LangCode>();
    const srcs = new Set<Src>();
    const also = new Set<Src>();
    let seconds = 0;
    for (const o of all) {
      seconds += index.d[o] ?? 0;
      const l = index.l[o];
      if (l) langs.add(l);
      srcs.add(index.src[o]!);
      for (const s of copySrc.get(o) ?? []) also.add(s);
    }
    for (const s of srcs) also.delete(s);
    out.push({ sp, rows: all, sets: list, seconds, langs: [...langs].sort(), srcs: [...srcs].sort(), also: [...also].sort() });
  }
  return out.sort((a, b) => (a.sp == null ? 1 : 0) - (b.sp == null ? 1 : 0) || b.seconds - a.seconds || b.rows.length - a.rows.length);
}

export const LANG: Record<LangCode, { en: string; he: string }> = {
  he: { en: 'Hebrew', he: 'עברית' },
  yi: { en: 'Yiddish', he: 'אידיש' },
  en: { en: 'English', he: 'אנגלית' },
};

export const SRC: Record<Src, { en: string; he: string }> = {
  hm: { en: 'Heichal Menachem', he: 'היכל מנחם' },
  otzer: { en: 'Otzer HaChassidus', he: 'אוצר החסידות' },
  gurari: { en: 'Rabbi Gurary', he: 'הרב גורארי' },
  baras: { en: 'Rabbi Baras', he: 'הרב בארס' },
  zichronos: { en: 'Zichronos of the Rebbe', he: 'זכרונות פון רבי׳ן' },
  mgourarie: { en: 'Rabbi Gurary’s Telegram channel', he: 'ערוץ הטלגרם של הרב גורארי' },
  chasidut: { en: 'chasidut.net', he: 'חסידות.נט' },
  ytchassidus: { en: 'YouTube @chassidus', he: 'יוטיוב \u200e@chassidus' },
  yoelchazara: { en: 'Reb Yoel Kahn’s chazaras', he: 'החזרות של ר׳ יואל כהן' },
  mayonei: { en: 'Mayonei Yisroel', he: 'מעייני ישראל' },
  heichalmonsey: { en: 'Heichal Menachem of Monsey', he: 'היכל מנחם במאנסי' },
  alperowitz: { en: 'Reb Zushe Alperowitz’s Drive', he: 'הדרייב של ר׳ זושא אלפרוביץ' },
  klyne: { en: 'Reb Yosef Klyne’s Drive', he: 'הדרייב של ר׳ יוסף קליין' },
  greenwald: { en: 'Reb Nochum Greenwald’s Drive', he: 'הדרייב של ר׳ נחום גרינוואלד' },
  kaplan: { en: 'Reb Shlomo Kaplan’s Drive', he: 'הדרייב של ר׳ שלמה קפלן' },
  dalfin: { en: 'Rabbi Chaim Dalfin’s YouTube channel', he: 'ערוץ היוטיוב של הרב חיים דלפין' },
  emunas: { en: 'Emunas', he: 'אתר Emunas' },
  shaarhayichud: { en: 'Shaar HaYichud Resources', he: 'Shaar HaYichud Resources' },
};
