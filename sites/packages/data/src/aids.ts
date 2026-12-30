/**
 * What there is to help with a subject (docs/ai-notes-ux.md "Links where the subject is"): the text pages, the study
 * guides and the teachers side by side, as links with their words, in one `aids.json`. Written here once, so that the archive
 * and the mini-sites say the same thing and neither works out for itself what exists. Only links to pages, never a word of theirs.
 *
 * The addresses are the mini-sites' (`FollowChapter.page`, a guide's `site` and `slug`, a maamar's key); test/cross-site.ts checks
 * that each one was built and that the number of classes is the one its page says.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOOKS, textGroup } from './follow';
import { AIDS_FILE, type Aid, type Aids, type FollowChapter, type Guide, type LangCode, type NotesIndex, type PassagesFile, type RecordingDetail, type RecordingId, type Sid, type Speaker, type SpeakerId, type StoriesIndex, type Subject } from './types';

/** His recording of a maamar is what the teachers teach, not one of them. */
const REBBE: SpeakerId = 87;

const LANG: Record<LangCode, readonly [string, string]> = { he: ['Hebrew', 'בעברית'], yi: ['Yiddish', 'ביידיש'], en: ['English', 'באנגלית'] };
const COUNT_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const COUNT_HE = ['', 'אחד', 'שני', 'שלושה', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'שמונה', 'תשעה', 'עשרה'];

export const AID_NAME = {
  text: ['Follow along in the text', 'לעקוב בפנים'],
  guide: ['Study guide', 'מדריך לימוד'],
  side: ['Teachers side by side', 'מגידי השיעור זה לצד זה'],
} as const satisfies Record<Aid['kind'], Aid['name']>;
const ORDER: readonly Aid['kind'][] = ['text', 'guide', 'side'];

/** A maamar's key in the address of its page on the `maamarim` site: `sha256(piece_sid)`, first 10 hex digits. */
export function pieceKey(sid: Sid): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

interface Input {
  details: readonly RecordingDetail[];
  subjects: readonly Subject[];
  speakers: readonly Pick<Speaker, 'id' | 'name_en' | 'name_he'>[];
  follow: readonly FollowChapter[];
  guides: readonly Guide[];
  passages: PassagesFile;
}

/** "96 classes, Hebrew and Yiddish." */
function classes(rows: readonly RecordingDetail[]): [string, string] {
  const by = new Map<LangCode, number>();
  for (const r of rows) if (r.l) by.set(r.l, (by.get(r.l) ?? 0) + 1);
  const l = [...by].sort((a, b) => b[1] - a[1]).map(([k]) => LANG[k]);
  const join = (xs: string[], and: string): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')}${and}${xs.at(-1)}` : xs.join(''));
  const n = rows.length;
  return [
    `${n === 1 ? '1 class' : `${n} classes`}${l.length ? `, ${join(l.map((x) => x[0]), ' and ')}` : ''}.`,
    `${n === 1 ? 'שיעור אחד' : `${n} שיעורים`}${l.length ? `, ${join(l.map((x) => x[1]), ' ו')}` : ''}.`,
  ];
}

export function buildAids(x: Input): Aids {
  const out: Aids = { subjects: {}, pieces: {}, recordings: {}, books: [] };
  const add = (to: Record<string, Aid[]>, key: string, aid: Aid): void => {
    const l = [...(to[key] ?? []), aid];
    to[key] = l.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  };
  const onPiece = (sid: Sid, aid: Aid): void => {
    add(out.subjects, sid, aid);
    add(out.pieces, pieceKey(sid), aid);
  };
  const subject = new Map(x.subjects.map((s) => [s.sid, s]));

  // The text: each chapter, and each class at the first chapter it is on (the page itself goes on to the next).
  // A subject whose text is in several (the 12 chapters of האמנת אלקות) has one link, to them in the book's list.
  const texts = new Map<Sid, FollowChapter[]>();
  for (const c of x.follow) if (c.page && c.classes.length) for (const sid of c.sids) texts.set(sid, [...(texts.get(sid) ?? []), c]);
  const first = new Map<RecordingId, { at: number; aid: Aid }>();
  for (const c of x.follow) {
    const rows = c.classes.flatMap((k) => x.details[k.o] ?? []);
    if (!c.page || !rows.length) continue;
    const href = c.page;
    const list = BOOKS[c.book]?.list;
    const [en, he] = list ? list.one : c.sids.some((s) => subject.get(s)?.level === 'chapter') ? ['chapter', 'הפרק'] : ['text', 'הטקסט'];
    const lead: [string, string] = [`The printed ${en}. AI marks the place as the teacher reads.`, `${he} כפי שנדפס. הבינה המלאכותית מסמנת את המקום בזמן הקריאה.`];
    for (const sid of c.sids) {
      const all = texts.get(sid) as FollowChapter[];
      if (all[0] !== c) continue;
      const n = classes(all.length > 1 ? [...new Set(all.flatMap((t) => t.classes.flatMap((k) => x.details[k.o] ?? [])))] : rows);
      const aid: Aid = { kind: 'text', href: all.length > 1 && list ? `${list.href}#${textGroup(c)}` : href, name: AID_NAME.text, line: [`${lead[0]} ${n[0]}`, `${lead[1]} ${n[1]}`] };
      if (subject.get(sid)?.facet === 'piece') onPiece(sid, aid);
      else add(out.subjects, sid, aid);
    }
    for (const k of c.classes) {
      const r = x.details[k.o];
      const at = k.role === 'main' ? k.visits[0]?.s : undefined;
      if (!r || at === undefined || (first.get(r.id)?.at ?? Infinity) <= at) continue;
      first.set(r.id, { at, aid: { kind: 'text', href: `${href}?with=${encodeURIComponent(r.id)}`, name: AID_NAME.text, line: lead } });
    }
  }
  for (const [book, { list }] of Object.entries(BOOKS)) {
    const texts = x.follow.filter((c) => c.book === book && c.classes.length).length;
    if (list && texts) out.books.push({ work: `work:${book}`, href: list.href, texts, unit: list.many });
  }
  for (const [id, { aid }] of first) add(out.recordings, id, aid);

  const speaker = new Map(x.speakers.map((s) => [s.id, s]));
  for (const g of x.guides) {
    const t = speaker.get(g.speaker_id);
    const [en, he] = [t?.name_en ?? t?.name_he ?? 'one teacher', t?.name_he ?? 'מגיד שיעור אחד'];
    const sefer = subject.get(g.piece_sid)?.facet === 'work';
    const aid: Aid = {
      kind: 'guide', href: `/${g.site}/guides/${g.slug}/`, name: AID_NAME.guide,
      line: [`The ${sefer ? 'sefer' : 'maamar'} chapter by chapter, from the classes of ${en}`, `${sefer ? 'הספר' : 'המאמר'} פרק אחר פרק, מתוך השיעורים של ${he}`],
    };
    if (!sefer) {
      onPiece(g.piece_sid, aid);
      for (const c of g.classes) add(out.recordings, c.id, aid);
      continue;
    }
    // A guide on a whole sefer: each of its chapters is what helps with that chapter, and with the classes it is made of.
    add(out.subjects, g.piece_sid, aid);
    const had = new Set<RecordingId>();
    for (const c of g.chapters) {
      const of: Aid = { ...aid, href: `${aid.href}${c.n}/`, line: [`The chapter phrase by phrase, from the classes of ${en}`, `הפרק משפט אחר משפט, מתוך השיעורים של ${he}`] };
      if (c.sid) add(out.subjects, c.sid, of);
      for (const id of new Set(c.sections.flatMap((s) => s.blocks.flatMap((b) => b.audio.map((a) => a.id))))) {
        if (!had.has(id)) add(out.recordings, id, of);
        had.add(id);
      }
    }
  }

  const byKey = new Map(x.subjects.filter((s) => s.facet === 'piece').map((s) => [pieceKey(s.sid), s.sid]));
  const byId = new Map(x.details.map((d) => [d.id, d]));
  for (const p of x.passages) {
    const sid = byKey.get(p.piece);
    // As on the maamar's page: its own recordings, each once; a comparison needs two teachers.
    const rows = [...new Set(p.passages.flatMap((q) => q.at.map((a) => a.id)))].flatMap((id) => byId.get(id) ?? [])
      .filter((d) => d.canonical && d.piece_sid === sid && d.speaker_id !== null && d.speaker_id !== REBBE);
    const n = new Set(rows.map((d) => d.speaker_id)).size;
    if (!sid || n < 2) continue;
    const aid: Aid = {
      kind: 'side', href: `/maamarim/m/${p.piece}/passages/`, name: AID_NAME.side,
      line: [`What ${COUNT_EN[n] ?? n} teachers say on each passage`, `מה אומרים ${COUNT_HE[n] ?? n} מגידי שיעור על כל קטע`],
    };
    onPiece(sid, aid);
    for (const d of rows) add(out.recordings, d.id, aid);
  }
  // In order of key, so that two builds of the same data give the same bytes.
  const sorted = (o: Record<string, Aid[]>): Record<string, Aid[]> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return { subjects: sorted(out.subjects), pieces: sorted(out.pieces), recordings: sorted(out.recordings), books: out.books };
}

// ---------------------------------------------------------------------------
// What the page that gathers them (`/study-aids/` on the mini-sites' host) and the cards leading to it show
// ---------------------------------------------------------------------------

export const STUDY_AIDS_PATH = '/study-aids/';
export const STUDY_AIDS_NAME = ['Study aids (AI)', 'עזרי לימוד (AI)'] as const;

/** The parts of the page, by their anchor on it, in its order. */
export const STUDY_PARTS = {
  search: ['Search inside classes', 'חיפוש בתוך השיעורים'],
  guides: ['Study guides', 'מדריכי לימוד'],
  side: AID_NAME.side,
  text: AID_NAME.text,
  stories: ['Stories from classes', 'סיפורים מתוך שיעורים'],
  notes: ['AI notes', 'סיכומי AI'],
} as const satisfies Record<string, readonly [string, string]>;
export type StudyPart = keyof typeof STUDY_PARTS;

export interface StudyAids {
  aids: Aids;
  /** Recordings with class notes. */
  notes: number;
  stories: { told: number; tellers: number };
  /** The parts there is something for; empty: no page, and no link to it. */
  parts: StudyPart[];
}

/** Reads a data build and the notes beside it (`dist/data/v1/`, `dist/notes/v1/`). */
export function readStudyAids(dataDir: string): StudyAids {
  const read = <T>(path: string, none: T): T => (existsSync(join(dataDir, path)) ? (JSON.parse(readFileSync(join(dataDir, path), 'utf8')) as T) : none);
  const aids = read<Aids>(AIDS_FILE, { subjects: {}, pieces: {}, recordings: {}, books: [] });
  const notes = Object.keys(read<Pick<NotesIndex, 'parts'>>('../../notes/v1/index.json', { parts: {} }).parts).length;
  const tellers = read<Pick<StoriesIndex, 'tellers'>>('../../notes/v1/stories/index.json', { tellers: [] }).tellers;
  const kinds = new Set(Object.values(aids.subjects).flatMap((l) => l.map((a) => a.kind)));
  const has: Record<StudyPart, boolean> = { search: notes > 0, guides: kinds.has('guide'), side: kinds.has('side'), text: kinds.has('text'), stories: tellers.length > 0, notes: notes > 0 };
  return {
    aids, notes, stories: { told: tellers.reduce((n, t) => n + t.n, 0), tellers: tellers.length },
    parts: (Object.keys(STUDY_PARTS) as StudyPart[]).filter((p) => has[p]),
  };
}
