/**
 * What the index holds and how a text becomes a vector. The sync and the Worker both use this file: a question can only
 * be compared with sections that were embedded by the same model and cut to the same length.
 */
import { createHash } from 'node:crypto';
import type { NoteEntry } from '@tlt/data/notes-search';
import type { LangCode, RecordingNotes, TextPair } from '@tlt/data/types';

export const MODEL = 'google/gemini-embedding-2';
/** The model gives 3,072 numbers and is trained so that the first ones can stand alone; Vectorize takes 1,536 at most. */
export const DIMS = 768;
/** Below this likeness a section has nothing to do with the question (README.md#cutoff). */
export const NEAR = 0.64;

/** What is embedded of a section, in both languages; null when it has no text of its own (the Rebbe's voice: times only). */
export function sectionText(e: NoteEntry): string | null {
  if (e.kind !== 'part' || !e.gist?.some(Boolean)) return null;
  const line = (l: 0 | 1): string => [e.title[l], e.gist?.[l]].filter(Boolean).join('. ');
  return [line(0), line(1)].filter(Boolean).join('\n');
}

/** What the index keeps beside a vector, so that a client that has no notes (the app) can show and play what is found. */
export interface Kept {
  s: number;
  en?: string;
  he?: string;
  /** The language the class is in: playlists ask for the languages a person understands (`FILTERS`). */
  lang?: LangCode;
  /** The recording: a search can be narrowed to the classes that the catalog has on something (a parsha, a day). */
  rec?: string;
}
/** What a query can be narrowed by. Vectorize knows it only of vectors that were put in after it was told so. */
export const FILTERS = ['lang', 'rec'] as const;
export const kept = (e: NoteEntry, n: Pick<RecordingNotes, 'id' | 'lang'>): Kept => ({ s: e.s, lang: n.lang, rec: n.id, ...(e.title[0] ? { en: e.title[0] } : {}), ...(e.title[1] ? { he: e.title[1] } : {}) });
export const titleOf = (k: Kept): TextPair => [k.en ?? null, k.he ?? null];

/**
 * `<recording>:<entry>:<hash of its language, second and text>`, at most 64 bytes. The hash is the whole bookkeeping: a section that
 * changed has another id, so the ids that are in the index tell what is to be added and what taken out.
 */
export const vectorId = (id: string, i: number, s: number, text: string, lang: LangCode): string => hashed(id, i, `${MODEL}/${DIMS}/${lang}/${s}\n${text}`);
/** The id it had until 2027, when the index did not know the language (sync.ts copies those over). */
export const oldVectorId = (id: string, i: number, s: number, text: string): string => hashed(id, i, `${MODEL}/${DIMS}/${s}\n${text}`);
const hashed = (id: string, i: number, of: string): string => `${id}:${i}:${createHash('sha256').update(of).digest('hex').slice(0, 8)}`;

export function parseVectorId(v: string): { id: string; i: number } | null {
  const m = /^(.+):(\d+):[0-9a-f]{8}$/.exec(v);
  return m ? { id: m[1]!, i: Number(m[2]) } : null;
}

/** The first `DIMS` numbers, at length 1. */
export function cut(v: readonly number[]): number[] {
  if (v.length < DIMS) throw new Error(`a vector of ${v.length} numbers`);
  const s = v.slice(0, DIMS);
  const len = Math.hypot(...s);
  if (!(len > 0)) throw new Error('an empty vector');
  return s.map((x) => x / len);
}

export async function embed(texts: readonly string[], key: string, signal: AbortSignal | null = null): Promise<number[][]> {
  const r = await fetch('https://openrouter.ai/api/v1/embeddings', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: MODEL, input: texts }),
    signal,
  });
  if (!r.ok) throw new Error(`embeddings: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const { data } = (await r.json()) as { data?: { index: number; embedding: number[] }[] };
  if (data?.length !== texts.length) throw new Error(`embeddings: ${data?.length ?? 'no'} vectors for ${texts.length} texts`);
  return [...data].sort((a, b) => a.index - b.index).map((d) => cut(d.embedding));
}
