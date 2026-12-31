/** Public playlists of parts of classes (apps/search). */
import type { LangCode, TextPair } from '@tlt/data/types';

export interface SharedPlaylist {
  topic: string;
  /** Its number on the topic: the first is 1. */
  n: number;
  at: number;
  langs: LangCode[];
  parts: { id: string; i: number; s: number; e: number; title: TextPair; lang: LangCode }[];
}

/** Null when there is no such playlist, or not any more. Throws when that can't be said. */
export async function sharedPlaylist(host: string, slug: string): Promise<SharedPlaylist | null> {
  const r = await fetch(`https://${host}/v1/playlists/shared?slug=${encodeURIComponent(slug)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as SharedPlaylist;
}

/** Saves it as the visitor's own, with its topic. */
export async function saveShared(host: string, slug: string): Promise<'saved' | 'signin' | 'failed'> {
  try {
    const r = await fetch(`https://${host}/v1/playlists`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: slug }) });
    return r.ok ? 'saved' : r.status === 401 ? 'signin' : 'failed';
  } catch {
    return 'failed';
  }
}

export async function reportPlaylist(host: string, slug: string): Promise<boolean> {
  try {
    return (await fetch(`https://${host}/v1/reports`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ playlist: slug }) })).ok;
  } catch {
    return false;
  }
}
