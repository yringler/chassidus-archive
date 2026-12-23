/**
 * Class notes: what the public build of `../annotations/` made from a recording's transcript (its card, timed
 * outline and moments), one JSON file a recording in `dist/notes/v1/<id>.json` with the number of parts of each in
 * `index.json`, and the words of all of them in `search/` (`notes-search.ts`). They are kept out of `dist/data/v1/`, which the archive and explore each copy whole: the archive
 * prints the notes into its pages, and explore's Worker serves the files to itself and to the mini-sites
 * (docs/transcript-features.md).
 *
 * The tables hold only what `annotations/scripts/public.py` lets through; nothing is filtered or derived here.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { buildNotesSearch } from './notes-search';
import type { LangCode, MomentKind, NoteMoment, NoteSection, NotesIndex, RecordingId, RecordingNotes, SectionKind, TextPair, UiLang } from './types';

type Texts<F extends string> = { [K in `${F}_${UiLang}`]?: string | null };
interface CardRow extends Texts<'title' | 'line'> {
  qid: string; lang: LangCode; langs: UiLang[]; made: string; map: boolean; rough: boolean; sessions: number[]; sections: number; moments: number;
}
type SummaryRow = Texts<'summary'> & { qid: string };
type QuestionRow = Texts<'q'> & { qid: string; s: number };
type OutlineRow = Texts<'title' | 'gist'> & { qid: string; s: number; e: number; kind: SectionKind };
type MomentRow = Texts<'title' | 'gist' | 'teaches' | 'answer'> & {
  qid: string; s: number; e: number; kind: MomentKind; extent: NoteMoment['extent']; basis: NoteMoment['basis']; stands_alone: boolean; hedged: boolean;
};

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

/** `annotations/data/public.json`, written by `annotations/scripts/public.py --release`. */
export interface NotesList {
  url: string;
  recordings: number;
  files: { file: string; rows: number; bytes: number; sha256: string }[];
}

/**
 * Brings `dir` to what the committed list names: a file with the right hash stays, any other is downloaded from the
 * release, and a file the list does not name goes. Throws when a file can't be had or is not the one listed.
 */
export async function fetchNotes(list: NotesList, dir: string, get: (url: string) => Promise<Uint8Array> = download): Promise<number> {
  mkdirSync(dir, { recursive: true });
  const named = new Set(list.files.map((f) => f.file));
  for (const f of readdirSync(dir)) if (!named.has(f)) rmSync(join(dir, f), { recursive: true });
  let got = 0;
  for (const f of list.files) {
    const path = join(dir, f.file);
    if (existsSync(path) && sha256(readFileSync(path)) === f.sha256) continue;
    const data = await get(list.url + f.file);
    if (sha256(data) !== f.sha256) throw new Error(`class notes: ${list.url}${f.file} is not the file annotations/data/public.json lists`);
    writeFileSync(path, data);
    got++;
  }
  return got;
}

async function download(url: string): Promise<Uint8Array> {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      if (i === 4) throw new Error(`class notes: ${url} could not be downloaded (${e instanceof Error ? e.message : String(e)}); \`-- --annotations none\` builds without them`);
      await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
    }
  }
}

const sha256 = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex');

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
    out.set(id, {
      id, lang: c.lang, langs: c.langs, map: c.map, rough: c.rough, made: c.made, sessions: c.sessions,
      title: pair(c, 'title'), line: pair(c, 'line'), summary: summary ? pair(summary, 'summary') : null,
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

/** Writes the files; `twin` names the recording that a copy (or a piece of a longer one) is found under. */
export function writeNotes(out: string, build: string, notes: ReadonlyMap<RecordingId, RecordingNotes>, twin: (id: RecordingId) => RecordingId | null = () => null): void {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [id, n] of notes) writeFileSync(join(out, `${id}.json`), JSON.stringify(n));
  const index: NotesIndex = { build, parts: Object.fromEntries([...notes].map(([id, n]) => [id, n.outline.length])) };
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
  if (!notes.size) return;
  const { index: search, shards } = buildNotesSearch(build, [...notes.values()].filter((n) => !notes.has(twin(n.id) ?? '')));
  mkdirSync(join(out, 'search'));
  writeFileSync(join(out, 'search/index.json'), JSON.stringify(search));
  shards.forEach((s, i) => writeFileSync(join(out, `search/${i}.json`), JSON.stringify(s)));
}

