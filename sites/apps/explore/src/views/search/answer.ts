/** Answers written from the notes, for someone signed in (apps/search). */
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
  left?: Left;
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

/** When there are answers again: tomorrow, or the first of the next month. The Worker counts in UTC. */
export function back(why: Refusal, now: Date): Date {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  return new Date(why === 'day' || why === 'user_day' ? Date.UTC(y, m, now.getUTCDate() + 1) : Date.UTC(y, m + 1, 1));
}
