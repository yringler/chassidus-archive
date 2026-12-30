/**
 * The class notes of a linked source, from the package it publishes (`../<project>/work/package/`, put there by
 * `../linked/scripts/package.py fetch`; not in git) as the archive's own `RecordingNotes`. Only renames, and what is left out is
 * said here:
 * - the third language (Yiddish): the sites have two;
 * - what the source marks `soft` (it was less sure of it);
 * - its write-up, key points, insights, takeaways and list of sources: the archive's page has no place for them, and each class
 *   links to its page there.
 *
 * shaarhayichudresources.com (`../shaarhayichud/`) has no notes of a class but study guides of the chapters and lists of topics. Its
 * study guide becomes a `Guide`, and the parts of it that a class is in become that class's notes: the guide's section is a part of the
 * outline, and its questions, stories and meshalim are moments. A class no guide is made of has the topics as its outline, titles only.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { DriveProject } from './inputs';
import type { Guide, GuideBlock, GuideChapter, GuideClip, NoteMoment, NoteSection, RecordingId, RecordingNotes, SectionKind, TextPair } from './types';

type Texts = { en?: string; he?: string };
type Kind = 'intro' | 'main' | 'story' | 'tangent' | 'closing';
/** `AppNotes` of emunas `packages/app-data/src/types.ts` (format 1), as far as it is read here. */
interface EmunasNotes {
  version: number;
  id: string;
  abstract: Texts;
  chapters: { title: Texts; summary: Texts; t: number; end: number; kind: Kind }[];
  questions: { question: Texts; answer: Texts; t: number; answerAt?: number; soft?: true }[];
  stories: { title: Texts; text: Texts; t: number; end?: number; soft?: true }[];
}

const KIND: Readonly<Record<Kind, SectionKind>> = { intro: 'intro', main: 'explanation', story: 'story', tangent: 'discussion', closing: 'explanation' };
const pair = (t: Texts): TextPair => [t.en ?? null, t.he ?? null];

const moment = (kind: NoteMoment['kind'], s: number, e: number, title: TextPair, more: Partial<NoteMoment>): NoteMoment =>
  ({ s, e, kind, title, gist: null, teaches: null, answer: null, extent: null, basis: null, alone: false, hedged: false, ...more });
const blank = (id: string, lang: RecordingNotes['lang'], made: string): RecordingNotes =>
  ({ id, lang, langs: ['en', 'he'], map: false, rough: false, made, sessions: [], title: null, line: null, summary: null, questions: [], outline: [], moments: [] });

/** One class's notes. `made`: the day of the package, `YYYY-MM-DD`. */
export function emunasNotes(id: string, lang: RecordingNotes['lang'], made: string, n: EmunasNotes): RecordingNotes {
  if (n.version !== 1) throw new Error(`${n.id}: notes of format ${n.version}, not 1`);
  const sure = <T extends { soft?: true }>(xs: readonly T[]): T[] => xs.filter((x) => !x.soft);
  return {
    ...blank(id, lang, made), summary: pair(n.abstract),
    outline: n.chapters.map((c): NoteSection => {
      const kind = KIND[c.kind];
      if (!kind) throw new Error(`${n.id}: a chapter of kind ${String(c.kind)}`);
      return { s: c.t, e: c.end, kind, title: pair(c.title), gist: pair(c.summary) };
    }),
    // A question is a moment here, not one of `questions`: those are shown without their answers.
    moments: [
      ...sure(n.questions).map((q) => moment('question', q.t, q.answerAt ?? q.t, pair(q.question), { answer: pair(q.answer) })),
      ...sure(n.stories).map((x) => moment('story', x.t, x.end ?? x.t, pair(x.title), { gist: pair(x.text) })),
    ].sort((a, b) => a.s - b.s),
  };
}

/** A study guide's chapter on shaarhayichudresources.com (its `data/schema/v1/study-guide.schema.json`), as far as it is read here. */
interface ShaarClip { lecture: string; start: number; end: number }
type ShaarKind = 'explanation' | 'mashal' | 'question' | 'keyPoint' | 'avodah' | 'digression' | 'recap' | 'story' | 'aside';
interface ShaarBlock { kind: ShaarKind; title?: string; question?: string; text: string; audio: ShaarClip[]; outOfPlace?: string }
interface ShaarPhrase { he: string; en?: string; lecture?: string; start?: number; end?: number }
export interface ShaarChapter {
  schemaVersion: number;
  chapter: string;
  title: string;
  overview: string;
  sections: { title: string; summary: string; passages: { phrases?: ShaarPhrase[]; blocks: ShaarBlock[] }[] }[];
}
interface ShaarOutline { lectureId: string; topics: { title: string; startSeconds: number }[] }
/** What a class of the source is here: its site id, its place in the series, its name and its length. */
export interface ShaarClass { id: RecordingId; n: number; title: string; duration_s: number }

const BLOCK: Readonly<Record<ShaarKind, GuideBlock['kind']>> = {
  explanation: 'explanation', keyPoint: 'explanation', recap: 'explanation', mashal: 'mashal', question: 'question', avodah: 'practice', digression: 'aside', aside: 'aside', story: 'story',
};
const MOMENT: Partial<Readonly<Record<ShaarKind, NoteMoment['kind']>>> = { question: 'question', story: 'story', mashal: 'mashal' };
/** The source writes in English only. */
const en = (t: string): TextPair => [t, null];
const tenth = (s: number): number => Math.round(s * 10) / 10;

/** Where the phrases of a passage are read, one clip for each class. */
function readAt(phrases: readonly ShaarPhrase[]): ShaarClip[] {
  const at = new Map<string, ShaarClip>();
  for (const { lecture, start, end } of phrases) {
    if (lecture === undefined || start === undefined || end === undefined) continue;
    const c = at.get(lecture);
    if (!c) at.set(lecture, { lecture, start, end });
    else [c.start, c.end] = [Math.min(c.start, start), Math.max(c.end, end)];
  }
  return [...at.values()];
}

/** The study guide on the whole sefer. `classes`: by the source's id of a class. */
export function shaarGuide(chapters: readonly ShaarChapter[], classes: ReadonlyMap<string, ShaarClass>, work: string, speaker: number): Guide {
  const used = new Set<string>();
  const clips = (xs: readonly ShaarClip[]): GuideClip[] => xs.filter((a) => a.end > a.start).map((a) => {
    const c = classes.get(a.lecture);
    if (!c) throw new Error(`the study guide has ${a.lecture}, which is not one of the classes`);
    used.add(a.lecture);
    return { id: c.id, s: tenth(a.start), e: tenth(a.end), role: 'main' };
  });
  const out = chapters.map((c): GuideChapter => {
    if (c.schemaVersion !== 1) throw new Error(`${c.chapter}: a study guide of format ${c.schemaVersion}, not 1`);
    const n = Number(c.chapter.slice('chapter_'.length));
    const sections = c.sections.map((s, i): GuideChapter['sections'][number] => {
      const key = `s${i + 1}`;
      const blocks = s.passages.flatMap((p, k): GuideBlock[] => {
        const base = { title: null, question: null, text: null, source: null };
        const text: GuideBlock[] = p.phrases?.length
          ? [{ ...base, key: `${key}-${k + 1}`, kind: 'text', audio: clips(readAt(p.phrases)), phrases: p.phrases.map((x) => ({ he: x.he, tr: x.en ?? null })) }] : [];
        return [...text, ...p.blocks.map((b, m): GuideBlock => ({
          ...base, key: `${key}-${k + 1}-${m + 1}`, kind: BLOCK[b.kind], title: b.title ? en(b.title) : null, question: b.question ? en(b.question) : null, text: en(b.text), audio: clips(b.audio),
        }))];
      });
      const first = blocks.flatMap((b) => b.audio)[0];
      if (!first) throw new Error(`${c.chapter}: a section with nothing to hear`);
      return { key, on_text: true, title: en(s.title), summary: en(s.summary), in_maamar: null, opening: null, starts: { id: first.id, s: first.s }, blocks };
    });
    const heard = new Map<RecordingId, [number, number][]>();
    for (const a of sections.flatMap((s) => s.blocks.flatMap((b) => b.audio))) heard.set(a.id, [...(heard.get(a.id) ?? []), [a.s, a.e]]);
    return {
      n, sid: `sec:${work.slice('work:'.length)}:${n}`, title: en(c.title), line: null, overview: en(c.overview), links: [], seconds: Math.round([...heard.values()].reduce((t, xs) => t + covered(xs), 0)),
      questions: sections.flatMap((s) => s.blocks.flatMap((b) => (b.question ? [{ q: b.question, section: s.key }] : []))), terms: [], sections,
    };
  });
  return {
    id: 'shaarhayichud-walters', site: 'shaar-hayichud', slug: 'walters', speaker_id: speaker, piece_sid: work,
    title: ['Shaar HaYichud', 'שער היחוד'],
    line: ['Every chapter phrase by phrase, from the classes of Rabbi Benyamin Walters. In English.', 'כל פרק משפט אחר משפט, מתוך השיעורים של הרב בנימין וואלטערס. באנגלית.'],
    overview: ['Each chapter’s words with his translation, and under them what he explains, his meshalim, the questions he was asked and the stories he told. Each opens the class at its place.',
      'לשון כל פרק עם תרגומו, ותחתיו ביאוריו, המשלים, השאלות שנשאל והסיפורים שסיפר. כל אחד פותח את השיעור במקומו. המדריך כתוב באנגלית.'],
    links: [], classes: [...used].map((l) => classes.get(l) as ShaarClass).sort((a, b) => a.n - b.n).map((c) => ({ id: c.id, n: c.n, title: en(c.title), rough: false })), chapters: out,
  };
}

/** Seconds in any of the stretches, each once. */
function covered(xs: [number, number][]): number {
  let [total, to] = [0, 0];
  for (const [s, e] of xs.sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, e - Math.max(s, to));
    to = Math.max(to, e);
  }
  return total;
}

/** The notes show their words plainly: the guide's `*italics*` go. */
const plain = (t: string): TextPair => en(t.replaceAll('*', ''));

/** The notes of the classes the study guide is made of, by the source's id, then those of the others from their topics. */
export function shaarNotes(chapters: readonly ShaarChapter[], outlines: readonly ShaarOutline[], classes: ReadonlyMap<string, ShaarClass>, made: string): Map<RecordingId, RecordingNotes> {
  const out = new Map<RecordingId, RecordingNotes>();
  const parts = new Map<string, NoteSection[]>();
  const moments = new Map<string, NoteMoment[]>();
  const push = <T>(m: Map<string, T[]>, k: string, x: T): void => void m.set(k, [...(m.get(k) ?? []), x]);
  for (const s of chapters.flatMap((c) => c.sections)) {
    // What was said elsewhere and put here for its subject doesn't stretch the part.
    const at = s.passages.flatMap((p) => [...readAt(p.phrases ?? []), ...p.blocks.filter((b) => !b.outOfPlace).flatMap((b) => b.audio)]);
    const by = new Map<string, [number, number]>();
    for (const a of at) by.set(a.lecture, [Math.min(by.get(a.lecture)?.[0] ?? Infinity, a.start), Math.max(by.get(a.lecture)?.[1] ?? 0, a.end)]);
    for (const [l, [from, to]] of by) push(parts, l, { s: tenth(from), e: tenth(to), kind: 'explanation', title: plain(s.title), gist: plain(s.summary) });
    for (const b of s.passages.flatMap((p) => p.blocks)) {
      const [kind, a] = [MOMENT[b.kind], b.audio[0]];
      const title = b.question ?? b.title;
      if (kind && a && title) push(moments, a.lecture, moment(kind, tenth(a.start), tenth(a.end), plain(title), b.question ? { answer: plain(b.text) } : { gist: plain(b.text) }));
    }
  }
  const order = <T extends { s: number }>(xs: T[]): T[] => xs.sort((a, b) => a.s - b.s);
  for (const [l, c] of classes) {
    const own = parts.get(l);
    const topics = outlines.find((o) => o.lectureId === l)?.topics ?? [];
    const outline = own
      ? order(own).map((x, i, all) => ({ ...x, e: Math.max(x.s, Math.min(x.e, all[i + 1]?.s ?? x.e)) }))
      : topics.map((t, i): NoteSection => ({ s: tenth(t.startSeconds), e: tenth(topics[i + 1]?.startSeconds ?? c.duration_s), kind: 'explanation', title: en(t.title), gist: null }));
    if (outline.length) out.set(c.id, { ...blank(c.id, 'en', made), outline, moments: order(moments.get(l) ?? []) });
  }
  return out;
}

/** The fetched package of a linked source, checked against its pin; null when it is not here, or `src` is not linked. */
function packageOf(sitesRoot: string, src: string): { data: string; made: string } | null {
  const root = join(sitesRoot, '..', src);
  if (!existsSync(join(root, 'source.json'))) return null;
  const pin = JSON.parse(readFileSync(join(root, 'source.json'), 'utf8')) as { version: string; sha256: string };
  const here = join(root, 'work/package/SHA256');
  if (!existsSync(here)) return null;
  if (readFileSync(here, 'utf8') !== pin.sha256) throw new Error(`${src}: the package in work/ is not the one source.json pins; run npm run fetch:linked`);
  return { data: join(root, 'work/package/data/v1'), made: pin.version.replace(/^\d+\.(\d{4})(\d\d)(\d\d)\..*$/, '$1-$2-$3') };
}

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const siteId = (key: number): RecordingId => `d-${key.toString(36)}`;

/** The chapters of the one study guide that is taken: Rabbi Walters's, which the source has public. */
const GUIDE = 'study/walters';
function shaar(data: string, p: DriveProject): { chapters: ShaarChapter[]; classes: Map<string, ShaarClass>; speaker: number; work: string } {
  const at = join(data, GUIDE);
  const chapters = readdirSync(at).filter((f) => /^chapter_\d+\.json$/.test(f)).sort().map((f) => json<ShaarChapter>(join(at, f)));
  const classes = new Map(p.archiveIds.rows.map((a) => [a.item_id as string, { id: siteId(a.key), n: a.series_pos ?? 0, title: a.title, duration_s: a.duration_s ?? 0 }]));
  const lecture = chapters[0]?.sections.flatMap((s) => s.passages.flatMap((q) => q.blocks.flatMap((b) => b.audio)))[0]?.lecture;
  const one = p.archiveIds.rows.find((a) => a.item_id === lecture);
  const work = one?.work[0];
  if (!one || !work || one.unified_speaker_id === null) throw new Error(`${p.src}: whose study guide it is could not be told`);
  return { chapters, classes, speaker: one.unified_speaker_id, work };
}

/** The study guides a linked source publishes. */
export function linkedGuides(sitesRoot: string, p: DriveProject): Guide[] {
  const from = p.src === 'shaarhayichud' && p.archiveIds.rows.length ? packageOf(sitesRoot, p.src) : null;
  if (!from) return [];
  const { chapters, classes, speaker, work } = shaar(from.data, p);
  return [shaarGuide(chapters, classes, work, speaker)];
}

/** The notes of every class of a linked source, by site id; none (and a warning) when its package was not fetched. */
export function linkedNotes(sitesRoot: string, p: DriveProject, warnings: string[]): Map<string, RecordingNotes> {
  const out = new Map<string, RecordingNotes>();
  if (!existsSync(join(sitesRoot, '..', p.src, 'source.json'))) return out;
  const from = packageOf(sitesRoot, p.src);
  if (!from) {
    warnings.push(`${p.src}: built without its notes; get them with npm run fetch:linked`);
    return out;
  }
  if (p.src === 'shaarhayichud') {
    const { chapters, classes } = shaar(from.data, p);
    return shaarNotes(chapters, json<{ outlines: ShaarOutline[] }>(join(from.data, 'outlines.json')).outlines, classes, from.made);
  }
  for (const a of p.archiveIds.rows) {
    const f = join(from.data, 'notes', `${a.item_id}.json.gzip`);
    if (!existsSync(f)) continue;
    const id = siteId(a.key);
    out.set(id, emunasNotes(id, a.spoken_lang as RecordingNotes['lang'], from.made, JSON.parse(gunzipSync(readFileSync(f)).toString('utf8')) as EmunasNotes));
  }
  return out;
}
