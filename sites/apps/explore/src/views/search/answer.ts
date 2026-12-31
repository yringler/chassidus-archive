/** Answers written from the notes, for someone signed in (apps/search). */
import { normalize } from '@tlt/data/normalize';
import type { TextPair } from '@tlt/data/types';

/** Why none can be written now: everyone's money for the month or the day, or this visitor's answers. */
export type Refusal = 'month' | 'day' | 'user_month' | 'user_day';
export interface Left { day: number; month: number }
export interface Status { why: Refusal | null; signed_in: boolean; left?: Left }
export interface Answer {
  /** Texts, and numbers of sources. */
  paragraphs: (string | number)[][];
  sources: { n: number; id: string; s: number; title: TextPair }[];
  /** What to report it by; none when nothing was written. */
  key?: string;
  /** The visitor's own copy, when it was saved, and when that was. */
  id?: number;
  at?: number;
  /** Of its public page, when the visitor made one. */
  link?: string | null;
  left?: Left;
  /** The question as the Worker took it, when it depended on the day: "this week's parsha" is saved and shared by its name. */
  q?: string;
}
/** An answer the visitor had before. The Worker keeps it 30 days from when they asked. */
export interface Saved extends Answer {
  id: number;
  at: number;
  key: string;
  q: string;
  reported: boolean;
}
export type Failure = Refusal | 'signin' | 'short' | 'off' | 'failed';
export type Asked = { ok: true; answer: Answer } | { ok: false; error: Failure };

const FAILURES: readonly string[] = ['month', 'day', 'user_month', 'user_day', 'signin', 'short', 'off'] satisfies Failure[];

/** Null when there are no answers here: no Worker, or one without its key. */
export async function status(host: string): Promise<Status | null> {
  try {
    const r = await fetch(`https://${host}/v1/answers`, { credentials: 'include' });
    return r.ok ? ((await r.json()) as Status) : null;
  } catch {
    return null;
  }
}

export async function ask(host: string, q: string, signal: AbortSignal): Promise<Asked> {
  try {
    const r = await fetch(`https://${host}/v1/answers`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q }), signal });
    if (r.ok) return { ok: true, answer: (await r.json()) as Answer };
    const { error } = (await r.json()) as { error?: string };
    return { ok: false, error: error && FAILURES.includes(error) ? (error as Failure) : 'failed' };
  } catch {
    return { ok: false, error: 'failed' };
  }
}

/** Tells whoever runs the archive that something is wrong with an answer. False when it didn't get there. */
export async function report(host: string, q: string, key: string): Promise<boolean> {
  try {
    return (await fetch(`https://${host}/v1/reports`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, key }) })).ok;
  } catch {
    return false;
  }
}

/** What the visitor asked before, the last first; nothing when nobody is signed in or the Worker does not say. */
export async function savedList(host: string): Promise<Saved[]> {
  try {
    const r = await fetch(`https://${host}/v1/saved`, { credentials: 'include' });
    return r.ok ? ((await r.json()) as { saved: Saved[] }).saved : [];
  } catch {
    return [];
  }
}

/** Deletes one, or with null all of them. False when that is not certain. */
export async function drop(host: string, id: number | null): Promise<boolean> {
  try {
    return (await fetch(`https://${host}/v1/saved?${id === null ? 'all=1' : `id=${id}`}`, { method: 'DELETE', credentials: 'include' })).ok;
  } catch {
    return false;
  }
}

/** Makes one of the visitor's answers public: the link to it. Null when that failed. */
export async function share(host: string, id: number): Promise<string | null> {
  try {
    const r = await fetch(`https://${host}/v1/shared`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
    return r.ok ? ((await r.json()) as { link: string }).link : null;
  } catch {
    return null;
  }
}

/** False when it is not certain that it was taken down. */
export async function unshare(host: string, id: number): Promise<boolean> {
  try {
    return (await fetch(`https://${host}/v1/shared?id=${id}`, { method: 'DELETE', credentials: 'include' })).ok;
  } catch {
    return false;
  }
}

/** What a public page shows. */
export type SharedAnswer = Pick<Answer, 'paragraphs' | 'sources'> & { q: string; at: number };

/** Null when there is no such answer, or not any more. Throws when that can't be said. */
export async function sharedAnswer(host: string, slug: string): Promise<SharedAnswer | null> {
  const r = await fetch(`https://${host}/v1/shared?slug=${encodeURIComponent(slug)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as SharedAnswer;
}

export async function reportShared(host: string, slug: string): Promise<boolean> {
  try {
    return (await fetch(`https://${host}/v1/reports`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug }) })).ok;
  } catch {
    return false;
  }
}

const same = (q: string): string => normalize(q).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The saved answer to this very question, however it is written: the Worker's rule (`same` in apps/search/src/app.ts). */
export function savedFor(q: string, list: readonly Saved[]): Saved | null {
  const s = same(q);
  return (s && list.find((x) => same(x.q) === s)) || null;
}
/** The list with this one on top, in place of an older answer to the same question. */
export const withSaved = (x: Saved, list: readonly Saved[]): Saved[] => [x, ...list.filter((y) => same(y.q) !== same(x.q))];

/** The last day a saved answer is there. */
export const until = (at: number): Date => new Date(at + 30 * 86_400_000);

/** When there are answers again: tomorrow, or the first of the next month. The Worker counts in UTC. */
export function back(why: Refusal, now: Date): Date {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return new Date(why === 'day' || why === 'user_day' ? Date.UTC(y, m, now.getUTCDate() + 1) : Date.UTC(y, m + 1, 1));
}
