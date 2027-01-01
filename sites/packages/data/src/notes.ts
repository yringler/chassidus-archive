/**
 * Class notes: what the public build of `../annotations/` made from a recording's transcript (its card, timed
 * outline and moments), one JSON file a recording in `dist/notes/v1/<id>.json` with the number of parts of each in
 * `index.json`, how hard each is to follow in `ratings.json`, the words of all of them in `search/` (`notes-search.ts`), and in
 * `stories/` the stories that stand alone, by teller, and in `passages.json` which parts of which classes are on each passage of a maamar. They are kept out of `dist/data/v1/`, which the archive and explore each copy whole: the archive
 * prints the notes into its pages, and explore's Worker serves the files to itself and to the mini-sites
 * (docs/transcript-features.md).
 *
 * The tables hold only what `annotations/scripts/public.py` lets through; nothing is filtered or derived here.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { buildNotesSearch } from './notes-search';
import type { LangCode, MomentKind, NoteMoment, NoteRatings, NoteSection, NotesIndex, NotesRatings, PassagesFile, PiecePassages, RecordingId, RecordingNotes, SectionKind, SpeakerId, StoriesIndex, TextPair, ToldStory, UiLang } from './types';

type Texts<F extends string> = { [K in `${F}_${UiLang}`]?: string | null };
interface CardRow extends Texts<'title' | 'line'> {
  qid: string; lang: LangCode; langs: UiLang[]; made: string; map: boolean; rough: boolean; sessions: number[]; sections: number; moments: number;
}
type SummaryRow = Texts<'summary'> & { qid: string };
type RatingRow = NoteRatings & { qid: string };
type QuestionRow = Texts<'q'> & { qid: string; s: number };
type OutlineRow = Texts<'title' | 'gist'> & { qid: string; s: number; e: number; kind: SectionKind };
type MomentRow = Texts<'title' | 'gist' | 'teaches' | 'answer'> & {
  qid: string; s: number; e: number; kind: MomentKind; extent: NoteMoment['extent']; basis: NoteMoment['basis']; stands_alone: boolean; hedged: boolean;
};

type PassageRow = Texts<'title'> & { piece: string; id: string; at: [string, number][] };

/** Every row of a table: one gzipped JSONL file for each source. Read as bytes: a whole table may be longer than a string can be. */
function table<T>(dir: string, name: string): T[] {
  if (!existsSync(dir)) return [];
  const out: T[] = [];
  for (const f of readdirSync(dir).filter((x) => x.startsWith(`${name}-`) && x.endsWith('.jsonl.gz')).sort()) {
    const data = gunzipSync(readFileSync(join(dir, f)));
    for (let at = 0, end = data.indexOf(10); end !== -1; at = end + 1, end = data.indexOf(10, at)) out.push(JSON.parse(data.toString('utf8', at, end)) as T);
  }
  return out;
}

const PREFIX: Record<string, string> = { yt: 'y', cn: 'c', gu: 'g', ba: 'b', mg: 'm', yk: 'k' };

/** The site's id of a recording from the `qid` of `../transcripts/data/README.md#keys`; null when it has none. */
export function idOfQid(qid: string, zichronosId: ReadonlyMap<number, string>): RecordingId | null {
  const [src = '', n = ''] = qid.split(':');
  if (src === 'rid') return n;
  if (src === 'zi') return zichronosId.has(Number(n)) ? `z-${zichronosId.get(Number(n))}` : null;
  return PREFIX[src] ? `${PREFIX[src]}-${Number(n).toString(36)}` : null;
}

function pair<F extends string>(row: Texts<F>, field: F): TextPair | null {
  const r = row as Record<string, string | null | undefined>;
  const en = r[`${field}_en`] ?? null;
  const he = r[`${field}_he`] ?? null;
  return en === null && he === null ? null : [en, he];
}

function groups<T extends { qid: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const l = out.get(r.qid);
    if (l) l.push(r);
    else out.set(r.qid, [r]);
  }
  return out;
}

/** The notes of every recording in the public tables in `dir`, by site id. Empty when the folder holds none. */
export function readNotes(dir: string, zichronosId: ReadonlyMap<number, string>, warnings: string[]): Map<RecordingId, RecordingNotes> {
  const summaries = groups(table<SummaryRow>(dir, 'summaries'));
  const ratings = groups(table<RatingRow>(dir, 'ratings'));
  const questions = groups(table<QuestionRow>(dir, 'questions'));
  const outline = groups(table<OutlineRow>(dir, 'outline'));
  const moments = groups(table<MomentRow>(dir, 'moments'));
  const out = new Map<RecordingId, RecordingNotes>();
  for (const c of table<CardRow>(dir, 'cards')) {
    const id = idOfQid(c.qid, zichronosId);
    if (id === null) {
      warnings.push(`annotations: ${c.qid} is no recording of the archive`);
      continue;
    }
    const summary = summaries.get(c.qid)?.[0];
    const r = ratings.get(c.qid)?.[0];
    out.set(id, {
      id, lang: c.lang, langs: c.langs, map: c.map, rough: c.rough, made: c.made, sessions: c.sessions,
      title: pair(c, 'title'), line: pair(c, 'line'), summary: summary ? pair(summary, 'summary') : null,
      ...(r ? { ratings: { background: r.background, complexity: r.complexity, kabbalah: r.kabbalah, explained: r.explained, from: r.from } } : {}),
      questions: (questions.get(c.qid) ?? []).flatMap((q) => { const t = pair(q, 'q'); return t ? [{ s: q.s, q: t }] : []; }),
      outline: (outline.get(c.qid) ?? []).map((o): NoteSection => ({ s: o.s, e: o.e, kind: o.kind, title: pair(o, 'title') ?? [null, null], gist: pair(o, 'gist') })),
      moments: (moments.get(c.qid) ?? []).map((m): NoteMoment => ({
        s: m.s, e: m.e, kind: m.kind, title: pair(m, 'title') ?? [null, null], gist: pair(m, 'gist'), teaches: pair(m, 'teaches'), answer: pair(m, 'answer'),
        extent: m.extent, basis: m.basis, alone: m.stands_alone, hedged: m.hedged,
      })).sort((a, b) => a.s - b.s),
    });
  }
  return out;
}

/** The passages of each maamar that has them, with the text of every part on them; a recording or a part that has no notes is left out. */
export function readPassages(dir: string, zichronosId: ReadonlyMap<number, string>, notes: ReadonlyMap<RecordingId, RecordingNotes>): PassagesFile {
  const out = new Map<string, PiecePassages>();
  for (const r of table<PassageRow>(dir, 'passages')) {
    const at = r.at.flatMap(([qid, s]) => {
      const id = idOfQid(qid, zichronosId);
      const n = id === null ? undefined : notes.get(id);
      const o = n?.outline.find((x) => x.s === s);
      return n && o ? [{ id: n.id, s, title: o.title, gist: o.gist, rough: n.rough }] : [];
    });
    if (!at.length) continue;
    const p = out.get(r.piece) ?? { piece: r.piece, passages: [] };
    p.passages.push({ id: r.id, title: pair(r, 'title') ?? [null, null], at });
    out.set(r.piece, p);
  }
  return [...out.values()];
}

/** The stories to list on their own, by teller; a recording found under another one, or with no speaker, gives none. */
export function toldStories(notes: Iterable<RecordingNotes>, teller: (id: RecordingId) => SpeakerId | null): Map<SpeakerId, ToldStory[]> {
  const out = new Map<SpeakerId, ToldStory[]>();
  for (const n of notes) {
    const list = n.moments.filter((m) => m.kind === 'story' && m.alone && m.extent === 'full');
    const sp = list.length ? teller(n.id) : null;
    if (sp === null) continue;
    out.set(sp, [...(out.get(sp) ?? []), ...list.map((m): ToldStory => ({ id: n.id, s: m.s, e: m.e, title: m.title, gist: m.gist, teaches: m.teaches, basis: m.basis }))]);
  }
  return new Map([...out].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]));
}

/** Writes the files; `twin` names the recording that a copy (or a piece of a longer one) is found under, and `of` is how many recordings the archive has in all. */
export function writeNotes(out: string, build: string, notes: ReadonlyMap<RecordingId, RecordingNotes>, twin: (id: RecordingId) => RecordingId | null = () => null, passages: PassagesFile = [], teller: (id: RecordingId) => SpeakerId | null = () => null, of?: number): void {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [id, n] of notes) writeFileSync(join(out, `${id}.json`), JSON.stringify(n));
  const index: NotesIndex = { build, parts: Object.fromEntries([...notes].map(([id, n]) => [id, n.outline.length])) };
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
  const rated: NotesRatings = { build, ratings: Object.fromEntries([...notes].flatMap(([id, n]) => (n.ratings ? [[id, n.ratings]] : []))) };
  writeFileSync(join(out, 'ratings.json'), JSON.stringify(rated));
  if (passages.length) writeFileSync(join(out, 'passages.json'), JSON.stringify(passages));
  if (!notes.size) return;
  const once = [...notes.values()].filter((n) => !notes.has(twin(n.id) ?? ''));
  const stories = toldStories(once, teller);
  mkdirSync(join(out, 'stories'));
  const tellers: StoriesIndex = { build, tellers: [...stories].map(([sp, l]) => ({ sp, n: l.length })) };
  writeFileSync(join(out, 'stories/index.json'), JSON.stringify(tellers));
  for (const [sp, l] of stories) writeFileSync(join(out, `stories/${sp}.json`), JSON.stringify(l));
  const { index: search, shards } = buildNotesSearch(build, once);
  mkdirSync(join(out, 'search'));
  writeFileSync(join(out, 'search/index.json'), JSON.stringify({ ...search, ...(of ? { of } : {}) }));
  shards.forEach((s, i) => writeFileSync(join(out, `search/${i}.json`), JSON.stringify(s)));
}

