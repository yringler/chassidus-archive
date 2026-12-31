/**
 * The class notes of a linked source, from what it publishes, online or as a package (`../<project>/work/package/`, put there by
 * `../linked/scripts/package.py fetch`; not in git) as the archive's own `RecordingNotes`. Only renames, and what is left out is
 * said here:
 * - the third language (Yiddish): the sites have two;
 * - what the source marks `soft` (it was less sure of it);
 * - its write-up, key points, insights, takeaways and list of sources: the archive's page has no place for them, and each class
 *   links to its page there.
 *
 * shaarhayichudresources.com (`../shaarhayichud/`) has no notes of a class but study guides of the chapters, one of each teacher, and
 * lists of topics. A study guide becomes a `Guide`, and the parts of it that a class is in become that class's notes: the guide's section
 * is a part of the outline, and its questions, stories and meshalim are moments. A class no guide is made of has the topics as its
 * outline, titles only. The phone app shows a guide beside the text, so it gets it on the text's lines as well (`LineGuide`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { DriveProject } from './inputs';
import type { Guide, GuideBlock, GuideChapter, GuideClip, LineBlock, LineClip, LineGuide, LineGuideChapter, LinePassage, NoteMoment, NoteSection, RecordingId, RecordingNotes, SectionKind, TextPair } from './types';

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
const blank = (id: string, lang: RecordingNotes['lang'], made: RecordingNotes['made']): RecordingNotes =>
  ({ id, lang, langs: ['en', 'he'], map: false, rough: false, made, sessions: [], title: null, line: null, summary: null, questions: [], outline: [], moments: [] });

/** One class's notes. `made`: the day of the package, `YYYY-MM-DD`; null for a source read online, which doesn't say. */
export function emunasNotes(id: string, lang: RecordingNotes['lang'], made: RecordingNotes['made'], n: EmunasNotes): RecordingNotes {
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
interface ShaarBlock { kind: ShaarKind; title?: string; question?: string; askedBy?: string; text: string; audio: ShaarClip[]; outOfPlace?: string; join?: boolean }
interface ShaarPhrase { he: string; en?: string; lecture?: string; start?: number; end?: number; lines?: string[] }
export interface ShaarChapter {
  schemaVersion: number;
  chapter: string;
  title: string;
  overview: string;
  sections: { title: string; summary: string; passages: { lines?: string[]; skip?: { reason: NonNullable<LinePassage['skip']> }; phrases?: ShaarPhrase[]; blocks: ShaarBlock[] }[] }[];
}
/** A teacher in its `study/index.json`: the classes each chapter is made of, with their part on it. */
export interface ShaarSeries { id: string; chapters: { chapter: string; path: string; lectures: { id: string; start: number; end: number; continuesIn?: string }[] }[] }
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

/** What a guide is called here, by the source's id of it. The addresses are made of `slug`. */
interface GuideNames { slug: string; by: TextPair; title: TextPair; line: TextPair }
const GUIDES: Readonly<Record<string, GuideNames>> = {
  walters: {
    slug: 'walters', by: ['Rabbi Walters', 'הרב וואלטערס'], title: ['Shaar HaYichud with Rabbi Walters', 'שער היחוד עם הרב וואלטערס'],
    line: ['Every chapter phrase by phrase, from the classes of Rabbi Benyamin Walters. In English.', 'כל פרק משפט אחר משפט, מתוך השיעורים של הרב בנימין וואלטערס. באנגלית.'],
  },
  'markel-advanced': {
    slug: 'markel', by: ['Rabbi Markel', 'הרב מרקל'], title: ['Shaar HaYichud with Rabbi Markel', 'שער היחוד עם הרב מרקל'],
    line: ['Every chapter phrase by phrase, from the more advanced classes of Rabbi Yossi Markel. In English.', 'כל פרק משפט אחר משפט, מתוך השיעורים המתקדמים יותר של הרב יוסי מרקל. באנגלית.'],
  },
};
function namesOf(id: string): GuideNames {
  const names = GUIDES[id];
  if (!names) throw new Error(`the study guide "${id}" is new: give it a name and an address in GUIDES (packages/data/src/linked.ts)`);
  return names;
}
const guideId = (id: string): string => `shaarhayichud-${namesOf(id).slug}`;

/** One teacher's study guide on the whole sefer. `source`: the source's id of it; `classes`: by the source's id of a class. */
export function shaarGuide(source: string, chapters: readonly ShaarChapter[], classes: ReadonlyMap<string, ShaarClass>, work: string, speaker: number): Guide {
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
      return { key, on_text: true, title: en(s.title), summary: en(s.summary), in_maamar: null, opening: null, starts: first ? { id: first.id, s: first.s } : null, blocks };
    });
    const heard = new Map<RecordingId, [number, number][]>();
    for (const a of sections.flatMap((s) => s.blocks.flatMap((b) => b.audio))) heard.set(a.id, [...(heard.get(a.id) ?? []), [a.s, a.e]]);
    return {
      n, sid: `sec:${work.slice('work:'.length)}:${n}`, title: en(c.title), line: null, overview: en(c.overview), links: [], seconds: Math.round([...heard.values()].reduce((t, xs) => t + covered(xs), 0)),
      questions: sections.flatMap((s) => s.blocks.flatMap((b) => (b.question ? [{ q: b.question, section: s.key }] : []))), terms: [], sections,
    };
  });
  return {
    id: guideId(source), site: 'shaar-hayichud', speaker_id: speaker, piece_sid: work, ...namesOf(source),
    overview: ['Each chapter’s words with his translation, and under them what he explains, his meshalim, the questions he was asked and the stories he told. Each opens the class at its place.',
      'לשון כל פרק עם תרגומו, ותחתיו ביאוריו, המשלים, השאלות שנשאל והסיפורים שסיפר. כל אחד פותח את השיעור במקומו. המדריך כתוב באנגלית.'],
    links: [], classes: [...used].map((l) => classes.get(l) as ShaarClass).sort((a, b) => a.n - b.n).map((c) => ({ id: c.id, n: c.n, title: en(c.title), rough: false })), chapters: out,
  };
}

/** The same guide on the lines of the text. */
export function shaarLines(series: ShaarSeries, chapters: readonly ShaarChapter[], classes: ReadonlyMap<string, ShaarClass>, work: string, speaker: number): LineGuide {
  const secOf = (chapter: string): string => `${work.slice('work:'.length)}:${Number(chapter.slice('chapter_'.length))}`;
  const idOf = (lecture: string): RecordingId => {
    const c = classes.get(lecture);
    if (!c) throw new Error(`the study guide has ${lecture}, which is not one of the classes`);
    return c.id;
  };
  const clip = (a: ShaarClip): LineClip => ({ id: idOf(a.lecture), s: tenth(a.start), e: tenth(a.end) });
  const block = (b: ShaarBlock): LineBlock => ({
    kind: b.kind, ...(b.title ? { title: b.title } : {}), ...(b.question ? { question: b.question } : {}), ...(b.askedBy ? { askedBy: b.askedBy } : {}), text: b.text,
    audio: b.audio.map(clip), ...(b.join ? { join: true as const } : {}), ...(b.outOfPlace ? { elsewhere: true as const } : {}),
  });
  const phrase = (p: ShaarPhrase): LinePassage['phrases'][number] => ({
    he: p.he, lines: p.lines ?? [], ...(p.en ? { en: p.en } : {}),
    ...(p.lecture !== undefined && p.start !== undefined && p.end !== undefined ? { at: clip({ lecture: p.lecture, start: p.start, end: p.end }) } : {}),
  });
  return {
    id: guideId(series.id), speaker_id: speaker,
    chapters: chapters.map((c): LineGuideChapter => ({
      sec: secOf(c.chapter), title: c.title, overview: c.overview,
      classes: (series.chapters.find((x) => x.chapter === c.chapter)?.lectures ?? []).map((l) => ({ id: idOf(l.id), s: tenth(l.start), e: tenth(l.end), on: l.continuesIn ? secOf(l.continuesIn) : null })),
      sections: c.sections.map((s) => ({
        title: s.title, summary: s.summary,
        passages: s.passages.map((p): LinePassage => ({ lines: p.lines ?? [], ...(p.skip ? { skip: p.skip.reason } : {}), phrases: (p.phrases ?? []).map(phrase), blocks: p.blocks.map(block) })),
      })),
    })),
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

/** The notes of the classes the study guides are made of, by the source's id, then those of the others from their topics. */
export function shaarNotes(chapters: readonly ShaarChapter[], outlines: readonly ShaarOutline[], classes: ReadonlyMap<string, ShaarClass>, made: RecordingNotes['made']): Map<RecordingId, RecordingNotes> {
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

/** The fetched files of a linked source, a package's checked against its pin; null when they are not here, or `src` is not linked. */
function packageOf(sitesRoot: string, src: string): { data: string; made: RecordingNotes['made'] } | null {
  const root = join(sitesRoot, '..', src);
  if (!existsSync(join(root, 'source.json'))) return null;
  const pin = JSON.parse(readFileSync(join(root, 'source.json'), 'utf8')) as { registry: 'pub.dev'; version: string; sha256: string } | { registry: 'online'; folder: string };
  if (pin.registry === 'online') return existsSync(join(root, 'work/package/BUILD')) ? { data: join(root, 'work/package/data', pin.folder), made: null } : null;
  const here = join(root, 'work/package/SHA256');
  if (!existsSync(here)) return null;
  if (readFileSync(here, 'utf8') !== pin.sha256) throw new Error(`${src}: the package in work/ is not the one source.json pins; run npm run fetch:linked`);
  return { data: join(root, 'work/package/data/v1'), made: pin.version.replace(/^\d+\.(\d{4})(\d\d)(\d\d)\..*$/, '$1-$2-$3') };
}

const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const siteId = (key: number): RecordingId => `d-${key.toString(36)}`;

/** The study guides the source lists, each with whose it is: the teacher of its classes. */
interface ShaarGuides { classes: Map<string, ShaarClass>; guides: { series: ShaarSeries; chapters: ShaarChapter[]; speaker: number; work: string }[] }
function shaar(data: string, p: DriveProject): ShaarGuides {
  const classes = new Map(p.archiveIds.rows.map((a) => [a.item_id as string, { id: siteId(a.key), n: a.series_pos ?? 0, title: a.title, duration_s: a.duration_s ?? 0 }]));
  const guides = json<{ series: ShaarSeries[] }>(join(data, 'study/index.json')).series.map((series) => {
    const one = p.archiveIds.rows.find((a) => a.item_id === series.chapters[0]?.lectures[0]?.id);
    const work = one?.work[0];
    if (!one || !work || one.unified_speaker_id === null) throw new Error(`${p.src}: whose study guide ${series.id} is could not be told`);
    return { series, chapters: series.chapters.map((c) => json<ShaarChapter>(join(data, c.path))), speaker: one.unified_speaker_id, work };
  });
  return { classes, guides };
}

/** The study guides a linked source publishes, and the same on the lines of the text. */
export function linkedGuides(sitesRoot: string, p: DriveProject): { guides: Guide[]; lines: LineGuide[] } {
  const from = p.src === 'shaarhayichud' && p.archiveIds.rows.length ? packageOf(sitesRoot, p.src) : null;
  if (!from) return { guides: [], lines: [] };
  const { classes, guides } = shaar(from.data, p);
  return {
    guides: guides.map((g) => shaarGuide(g.series.id, g.chapters, classes, g.work, g.speaker)),
    lines: guides.map((g) => shaarLines(g.series, g.chapters, classes, g.work, g.speaker)),
  };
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
    const { classes, guides } = shaar(from.data, p);
    return shaarNotes(guides.flatMap((g) => g.chapters), json<{ outlines: ShaarOutline[] }>(join(from.data, 'outlines.json')).outlines, classes, from.made);
  }
  for (const a of p.archiveIds.rows) {
    const f = join(from.data, 'notes', `${a.item_id}.json.gzip`);
    if (!existsSync(f)) continue;
    const id = siteId(a.key);
    out.set(id, emunasNotes(id, a.spoken_lang as RecordingNotes['lang'], from.made, JSON.parse(gunzipSync(readFileSync(f)).toString('utf8')) as EmunasNotes));
  }
  return out;
}
