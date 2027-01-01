/**
 * Each teacher's class on each Tanya Yomi portion, and the seconds to hear it from and to. It joins two fields of the data: the
 * paragraphs a portion runs over (`from`, `until` of ../unified/data/tanya_yomi, in Sefaria's numbering) and the paragraphs each
 * class is heard reading, second by second (../texts/data/follow, in the same numbering).
 *
 * `classes`: one for each teacher and language, except the day's own (`r`). Of a teacher's classes on a portion (`ENOUGH` of its
 * paragraphs or more): the one that reads the most paragraphs; then not one that only passes through (`BRIEF` seconds); then the one with
 * the least in it besides the portion. `he`: the Hebrew one for the portion's few lines, since the daily series are in Yiddish and
 * English only, of one teacher the whole cycle, as in the daily series: the one whose Hebrew classes read the most of the portions.
 *
 * Only canonical classes whose playing file is the one that was timed are in `follow`. A class with no named teacher is left out of
 * `classes`. A portion whose text is not in the data (the title page, the Approbation, the Foreword) has none.
 */
import type { FollowChapter, RecordingDetail, TanyaYomiPortion, TanyaYomiClass } from './types';

/** The share of a portion's paragraphs a class reads to count as a class on it. */
const ENOUGH = 0.5;
/** Less than this many seconds on the portion is passing through it. */
const BRIEF = 120;
/** A portion that begins this early is heard from the start of the class, with its introduction; one that ends this near the end, to its end. */
const MARGIN = 120;
/** Less than this share of the reading of the portion is a look ahead, or back, from another place. */
const ASIDE = 0.2;

/** The paragraph number a reference ends with: `LA 33:6` is 6. */
const para = (ref: string): number => Number(/(\d+)$/.exec(ref)?.[1]);

/** A paragraph's place in the whole book. */
const place = (chapter: number, p: number): number => chapter * 1000 + p;

interface Visit { at: number; s: number; e: number }
interface Portion { from: number; to: number; paras: number; chapters: FollowChapter[] }

/** The portion's first and last paragraph; null when a chapter of it has no text. */
function portionOf(p: Pick<TanyaYomiPortion, 'from' | 'until' | 'chapters'>, bySid: ReadonlyMap<string, FollowChapter>): Portion | null {
  const out: Portion = { from: Infinity, to: -1, paras: 0, chapters: [] };
  for (const c of p.chapters) {
    const chapter = c.sid === null ? undefined : bySid.get(c.sid);
    if (!chapter) return null;
    const a = c.part === 'middle' || c.part === 'end' ? para(p.from) : 1;
    const b = (c.part === 'middle' || c.part === 'start') && p.until !== null ? para(p.until) - 1 : chapter.paras;
    out.from = Math.min(out.from, place(chapter.n, a));
    out.to = Math.max(out.to, place(chapter.n, b));
    out.paras += b - a + 1;
    out.chapters.push(chapter);
  }
  return out.chapters.length ? out : null;
}

/**
 * From where to where a class is on the portion. It begins where the portion's first paragraph is read, after the class has left what
 * comes before it, and ends where the class goes on to what comes after it, since the teacher explains past the last words
 * read; with nothing after it, at the end of the class. What is read before or after that is a look ahead, or back. `visits` by time.
 */
function spanOf(visits: readonly Visit[], p: Portion, length: number | null): { s: number; e: number; read: number; reading: number } | null {
  const on = visits.filter((v) => v.at >= p.from && v.at <= p.to);
  const total = on.reduce((n, v) => n + v.e - v.s, 0);
  const share = (l: readonly Visit[]): number => (total ? l.reduce((n, v) => n + v.e - v.s, 0) / total : 0);
  const left = visits.findLast((v) => v.at < p.from && share(on.filter((x) => x.s < v.s)) < ASIDE)?.s ?? -1;
  const inside = on.filter((v) => v.s > left);
  if (!inside.length) return null;
  const first = Math.min(...inside.map((v) => v.at));
  const s = inside.find((v) => v.at === first)!.s;
  const here = inside.filter((v) => v.s >= s);
  const went = visits.find((v) => v.at > p.to && v.s > s && share(here.filter((x) => x.s > v.s)) < ASIDE && share(here.filter((x) => x.s < v.s)) >= ASIDE)?.s;
  const heard = here.filter((v) => went === undefined || v.s < went);
  if (!heard.length) return null;
  const e = went ?? length ?? heard.at(-1)!.e;
  return { s: s < MARGIN ? 0 : Math.floor(s), e: length !== null && length - e < MARGIN ? Math.floor(length) : Math.ceil(e), read: new Set(heard.map((v) => v.at)).size, reading: heard.at(-1)!.e - s };
}

interface Candidate extends TanyaYomiClass { speaker: number | null; l: string; share: number; besides: number }

/** The classes on a portion, the best of each teacher first. */
function candidates(p: Portion, visits: ReadonlyMap<number, readonly Visit[]>, rows: ReadonlyMap<number, RecordingDetail>): Candidate[] {
  const main = new Set(p.chapters.flatMap((c) => c.classes.filter((x) => x.role === 'main').map((x) => x.o)));
  return [...main].flatMap((o): Candidate[] => {
    const r = rows.get(o);
    if (!r?.l || r.rebbe_speaks) return [];
    const on = spanOf(visits.get(o) ?? [], p, r.duration_s);
    if (!on || on.read / p.paras < ENOUGH) return [];
    return [{ o, s: on.s, e: on.e, speaker: r.speaker_id, l: r.l, share: on.read / p.paras, besides: r.duration_s === null ? Infinity : r.duration_s - on.reading }];
  }).sort((a, b) => b.share - a.share || Number(b.e - b.s >= BRIEF) - Number(a.e - a.s >= BRIEF) || a.besides - b.besides || a.o - b.o);
}

const LANGS = ['yi', 'he', 'en'];
const bare = ({ o, s, e }: Candidate): TanyaYomiClass => ({ o, s, e });

/** `tyid` → its classes, Yiddish, Hebrew, then English, and in each the teachers who are on the most portions first. */
export function portionClasses(portions: readonly TanyaYomiPortion[], follow: readonly FollowChapter[], details: readonly RecordingDetail[]): Map<number, { he?: TanyaYomiClass; classes: TanyaYomiClass[] }> {
  const tanya = follow.filter((c) => c.book === 'tanya');
  const bySid = new Map(tanya.flatMap((c) => c.sids.map((s): [string, FollowChapter] => [s, c])));
  const rows = new Map(details.map((d) => [d.o, d]));
  const visits = new Map<number, Visit[]>();
  for (const c of tanya) for (const k of c.classes) visits.set(k.o, [...(visits.get(k.o) ?? []), ...k.visits.map((v) => ({ at: place(c.n, v.p), s: v.s, e: v.e }))]);
  for (const l of visits.values()) l.sort((a, b) => a.s - b.s);

  const key = (c: Pick<Candidate, 'speaker' | 'l'>): string => `${c.speaker}|${c.l}`;
  const all = portions.map((p) => {
    const portion = portionOf(p, bySid);
    const best = new Map<string, Candidate>();
    for (const c of portion ? candidates(portion, visits, rows) : []) if (c.speaker !== null && !best.has(key(c))) best.set(key(c), c);
    return { p, best };
  });
  /** How much of the portions a teacher's classes in a language read. */
  const on = new Map<string, number>();
  for (const { best } of all) for (const [k, c] of best) on.set(k, (on.get(k) ?? 0) + c.share);
  const much = (c: Candidate): number => on.get(key(c)) ?? 0;
  return new Map(all.map(({ p, best }) => {
    const own = new Set(p.r.map((o) => rows.get(o)).flatMap((r) => (r?.l ? [key({ speaker: r.speaker_id, l: r.l })] : [])));
    const list = [...best.values()].sort((a, b) => LANGS.indexOf(a.l) - LANGS.indexOf(b.l) || much(b) - much(a) || (a.speaker ?? 0) - (b.speaker ?? 0));
    const he = list.find((c) => c.l === 'he');
    return [p.tyid, { ...(he ? { he: bare(he) } : {}), classes: list.filter((c) => !own.has(key(c)) && (c === he || c.e - c.s >= BRIEF)).map(bare) }];
  }));
}
