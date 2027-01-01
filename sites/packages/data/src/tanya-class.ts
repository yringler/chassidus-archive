/**
 * A Hebrew class for each Tanya Yomi portion. The daily series are in Yiddish and English only, so this joins two fields of the
 * data: the paragraphs a portion runs over (`from`, `until` of ../unified/data/tanya_yomi, in Sefaria's numbering) and the
 * paragraphs each class is heard reading, second by second (../texts/data/follow, in the same numbering).
 *
 * One teacher the whole cycle, as in the daily series: the one whose Hebrew classes read the most of the portions. Of that
 * teacher's classes on a portion (`ENOUGH` of its paragraphs or more): the one that reads the most paragraphs; then not one
 * that only passes through (`BRIEF` seconds); then the one with the least in it besides the portion. Only canonical classes whose
 * playing file is the one that was timed are in `follow`. A portion whose text is not in the data (the title page, the
 * Approbation, the Foreword) has none.
 */
import type { FollowChapter, RecordingDetail, TanyaYomiPortion, TanyaYomiClass } from './types';

/** The share of a portion's paragraphs a class reads to count as a class on it. */
const ENOUGH = 0.5;
/** Less than this many seconds on the portion is passing through it. */
const BRIEF = 120;
/** A portion that begins this early is heard from the start of the class, with its introduction. */
const OPENING = 120;

/** The paragraph number a reference ends with: `LA 33:6` is 6. */
const para = (ref: string): number => Number(/(\d+)$/.exec(ref)?.[1]);

interface Span { chapter: FollowChapter; a: number; b: number }

/** The portion's paragraphs, chapter by chapter; null when a chapter of it has no text. */
function spansOf(p: Pick<TanyaYomiPortion, 'from' | 'until' | 'chapters'>, bySid: ReadonlyMap<string, FollowChapter>): Span[] | null {
  const out: Span[] = [];
  for (const c of p.chapters) {
    const chapter = c.sid === null ? undefined : bySid.get(c.sid);
    if (!chapter) return null;
    out.push({
      chapter,
      a: c.part === 'middle' || c.part === 'end' ? para(p.from) : 1,
      b: (c.part === 'middle' || c.part === 'start') && p.until !== null ? para(p.until) - 1 : chapter.paras,
    });
  }
  return out;
}

interface Candidate extends TanyaYomiClass { speaker: number; share: number; besides: number }

function candidates(spans: readonly Span[], rows: ReadonlyMap<number, RecordingDetail>): Candidate[] {
  const total = spans.reduce((n, x) => n + x.b - x.a + 1, 0);
  const read = new Map<number, { at: number; s: number; e: number }[]>();
  let before = 0;
  for (const { chapter, a, b } of spans) {
    for (const c of chapter.classes) {
      if (c.role !== 'main') continue;
      const mine = c.visits.filter((v) => v.p >= a && v.p <= b).map((v) => ({ at: before + v.p - a, s: v.s, e: v.e }));
      if (mine.length) read.set(c.o, [...(read.get(c.o) ?? []), ...mine]);
    }
    before += b - a + 1;
  }
  return [...read].flatMap(([o, l]): Candidate[] => {
    const r = rows.get(o);
    if (!r || r.l !== 'he' || r.speaker_id === null || r.rebbe_speaks) return [];
    // It begins where the first of its paragraphs is first read; what was read before that is a look ahead.
    const first = Math.min(...l.map((v) => v.at));
    const s = Math.min(...l.filter((v) => v.at === first).map((v) => v.s));
    const on = l.filter((v) => v.s >= s);
    const e = Math.max(...on.map((v) => v.e));
    return [{ o, s, e, speaker: r.speaker_id, share: new Set(on.map((v) => v.at)).size / total, besides: r.duration_s === null ? Infinity : r.duration_s - (e - s) }];
  });
}

/** `tyid` → its Hebrew class. */
export function hebrewClasses(portions: readonly Omit<TanyaYomiPortion, 'r'>[], follow: readonly FollowChapter[], details: readonly RecordingDetail[]): Map<number, TanyaYomiClass> {
  const bySid = new Map(follow.filter((c) => c.book === 'tanya').flatMap((c) => c.sids.map((s): [string, FollowChapter] => [s, c])));
  const rows = new Map(details.map((d) => [d.o, d]));
  const all = portions.map((p) => ({ p, l: candidates(spansOf(p, bySid) ?? [], rows).filter((c) => c.share >= ENOUGH) }));
  const on = new Map<number, number>();
  for (const { l } of all) for (const sp of new Set(l.map((c) => c.speaker))) on.set(sp, (on.get(sp) ?? 0) + Math.max(...l.filter((c) => c.speaker === sp).map((c) => c.share)));
  const teacher = [...on].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const out = new Map<number, TanyaYomiClass>();
  for (const { p, l } of all) {
    const best = l.sort((a, b) => Number(b.speaker === teacher) - Number(a.speaker === teacher)
      || b.share - a.share
      || Number(b.e - b.s >= BRIEF) - Number(a.e - a.s >= BRIEF)
      || a.besides - b.besides || a.o - b.o)[0];
    if (best) out.set(p.tyid, { o: best.o, s: best.s < OPENING ? 0 : Math.floor(best.s), e: Math.ceil(best.e) });
  }
  return out;
}
