/**
 * The class notes of a linked source, from the package it publishes (`../<project>/work/package/`, put there by
 * `../linked/scripts/package.py fetch`; not in git) as the archive's own `RecordingNotes`. Only renames, and what is left out is
 * said here:
 * - the third language (Yiddish): the sites have two;
 * - what the source marks `soft` (it was less sure of it);
 * - its write-up, key points, insights, takeaways and list of sources: the archive's page has no place for them, and each class
 *   links to its page there.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { DriveProject } from './inputs';
import type { NoteMoment, NoteSection, RecordingNotes, SectionKind, TextPair } from './types';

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

/** One class's notes. `made`: the day of the package, `YYYY-MM-DD`. */
export function emunasNotes(id: string, lang: RecordingNotes['lang'], made: string, n: EmunasNotes): RecordingNotes {
  if (n.version !== 1) throw new Error(`${n.id}: notes of format ${n.version}, not 1`);
  const moment = (kind: NoteMoment['kind'], s: number, e: number, title: Texts, more: Partial<NoteMoment>): NoteMoment =>
    ({ s, e, kind, title: pair(title), gist: null, teaches: null, answer: null, extent: null, basis: null, alone: false, hedged: false, ...more });
  const sure = <T extends { soft?: true }>(xs: readonly T[]): T[] => xs.filter((x) => !x.soft);
  return {
    id, lang, langs: ['en', 'he'], map: false, rough: false, made, sessions: [], title: null, line: null, summary: pair(n.abstract), questions: [],
    outline: n.chapters.map((c): NoteSection => {
      const kind = KIND[c.kind];
      if (!kind) throw new Error(`${n.id}: a chapter of kind ${String(c.kind)}`);
      return { s: c.t, e: c.end, kind, title: pair(c.title), gist: pair(c.summary) };
    }),
    // A question is a moment here, not one of `questions`: those are shown without their answers.
    moments: [
      ...sure(n.questions).map((q) => moment('question', q.t, q.answerAt ?? q.t, q.question, { answer: pair(q.answer) })),
      ...sure(n.stories).map((x) => moment('story', x.t, x.end ?? x.t, x.title, { gist: pair(x.text) })),
    ].sort((a, b) => a.s - b.s),
  };
}

/** The notes of every class of a linked source, by site id; none (and a warning) when its package was not fetched. */
export function linkedNotes(sitesRoot: string, p: DriveProject, warnings: string[]): Map<string, RecordingNotes> {
  const out = new Map<string, RecordingNotes>();
  const root = join(sitesRoot, '..', p.src);
  if (!existsSync(join(root, 'source.json'))) return out;
  const pin = JSON.parse(readFileSync(join(root, 'source.json'), 'utf8')) as { version: string; sha256: string };
  const here = join(root, 'work/package/SHA256');
  if (!existsSync(here)) {
    warnings.push(`${p.src}: built without its notes; get them with npm run fetch:linked`);
    return out;
  }
  if (readFileSync(here, 'utf8') !== pin.sha256) throw new Error(`${p.src}: the package in work/ is not the one source.json pins; run npm run fetch:linked`);
  const made = pin.version.replace(/^\d+\.(\d{4})(\d\d)(\d\d)\..*$/, '$1-$2-$3');
  for (const a of p.archiveIds.rows) {
    const f = join(root, 'work/package/data/v1/notes', `${a.item_id}.json.gzip`);
    if (!existsSync(f)) continue;
    const id = `d-${a.key.toString(36)}`;
    out.set(id, emunasNotes(id, a.spoken_lang as RecordingNotes['lang'], made, JSON.parse(gunzipSync(readFileSync(f)).toString('utf8')) as EmunasNotes));
  }
  return out;
}
