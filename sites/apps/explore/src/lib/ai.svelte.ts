/** The "AI notes" setting as reactive state, and the two files that say which classes have something to offer. */
import { NOTES_EVENT, notesMode, type NotesMode } from '@tlt/ui/notes-setting';
import type { RecordingId } from '@tlt/data/types';
import type { FollowIndex } from './class-aids';
import { collectionsUrl, NOTES_BASE } from './config';
import { data } from './data.svelte';

class Ai {
  mode = $state<NotesMode>('line');
  /** `notes/v1/index.json`: the parts of every recording with notes. */
  parts = $state.raw<Record<RecordingId, number> | null>(null);
  /** The collections' index of the Tanya classes that can be followed in the text. */
  follow = $state.raw<FollowIndex | null>(null);
  #asked = new Set<string>();

  constructor() {
    if (typeof document === 'undefined') return;
    this.mode = notesMode();
    document.addEventListener(NOTES_EVENT, () => (this.mode = notesMode()));
  }

  /** Each file is asked for once, when a class first needs it; after a failure, again with the next class. */
  #once<T>(url: string, put: (x: T) => void): void {
    if (this.#asked.has(url)) return;
    this.#asked.add(url);
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))))
      .then(put, () => this.#asked.delete(url));
  }
  needParts(): void {
    this.#once<{ parts: Record<RecordingId, number> }>(`${NOTES_BASE}index.json?b=${data.build ?? ''}`, (x) => (this.parts = x.parts));
  }
  needFollow(): void {
    this.#once<FollowIndex>(collectionsUrl('/tanya/_/data/follow.json'), (x) => (this.follow = x));
  }
}

export const ai = new Ai();
