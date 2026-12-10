/**
 * The listening queue, kept in `localStorage` under `tlt:queue` (concept-interactive.md:
 * listening state lives in `localStorage`, no account, no server). Each item stores its id
 * and enough to draw the queue before the index has loaded after a reload (title, speaker,
 * duration), plus the ordinal and the build it is valid in, so the player can fetch the
 * detail chunk at once when the build has not changed.
 *
 * The queue only holds the list and the current position; the player (`player.svelte.ts`)
 * plays `queue.current` and advances it.
 */
import type { Ordinal, RecordingId, SpeakerId } from '@tlt/data/types';

export interface QueueItem {
  id: RecordingId;
  title: string;
  sp: SpeakerId | null;
  d: number | null;
  /** Ordinal in build `b`; ignored when the build changed. */
  o: Ordinal;
  b: string;
}

interface Saved {
  v: 1;
  at: number;
  items: QueueItem[];
}

export const QUEUE_KEY = 'tlt:queue';
/** Ids most recently played first (for the Continue shelf); at most RECENT_MAX. */
export const RECENT_KEY = 'tlt:recent';
const RECENT_MAX = 200;

export interface QueueStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function defaultStorage(): QueueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class Queue {
  items = $state<QueueItem[]>([]);
  /** Index of the current item, or -1. */
  at = $state(-1);
  /** Ids most recently played first. */
  recent = $state<RecordingId[]>([]);
  readonly #s: QueueStorage | null;

  constructor(storage: QueueStorage | null = defaultStorage()) {
    this.#s = storage;
    this.restore();
  }

  get current(): QueueItem | null {
    return this.items[this.at] ?? null;
  }

  get hasNext(): boolean {
    return this.at + 1 < this.items.length;
  }

  get hasPrev(): boolean {
    return this.at > 0;
  }

  /** The item after the current one. */
  get upNext(): QueueItem | null {
    return this.items[this.at + 1] ?? null;
  }

  indexOf(id: RecordingId): number {
    return this.items.findIndex((x) => x.id === id);
  }

  /**
   * Adds items. `where`: `end` (default) appends; `next` inserts after the current item;
   * `now` inserts after the current item and makes the first one current. An id already in
   * the queue is moved, not duplicated. Returns the index of the first added item.
   */
  add(items: readonly QueueItem[], where: 'end' | 'next' | 'now' = 'end'): number {
    const cur = this.current;
    const now = where === 'now';
    const ids = new Set(items.map((x) => x.id));
    // Drop earlier copies of the added ids; the current item stays put unless it is re-added `now`.
    const list = this.items.filter((x) => !ids.has(x.id) || (x.id === cur?.id && !now));
    const ins = items.filter((x, i) => (now || x.id !== cur?.id) && items.findIndex((y) => y.id === x.id) === i);
    const curIdx = cur ? list.findIndex((x) => x.id === cur.id) : -1;
    let pos: number;
    if (where === 'end') pos = list.length;
    else if (curIdx >= 0) pos = curIdx + 1;
    else pos = Math.max(0, Math.min(this.at, list.length));
    list.splice(pos, 0, ...ins);
    this.items = list;
    this.at = now ? pos : cur ? list.findIndex((x) => x.id === cur.id) : -1;
    this.save();
    return pos;
  }

  /** Makes item i current. */
  jump(i: number): QueueItem | null {
    if (i < 0 || i >= this.items.length) return null;
    this.at = i;
    this.save();
    return this.current;
  }

  remove(i: number): void {
    if (i < 0 || i >= this.items.length) return;
    this.items = this.items.filter((_, j) => j !== i);
    if (i < this.at) this.at--;
    else if (i === this.at) this.at = Math.min(this.at, this.items.length - 1);
    this.save();
  }

  /** Moves item `from` to position `to`. */
  move(from: number, to: number): void {
    const n = this.items.length;
    if (from < 0 || from >= n || to < 0 || to >= n || from === to) return;
    const cur = this.current;
    const list = [...this.items];
    const [x] = list.splice(from, 1);
    list.splice(to, 0, x!);
    this.items = list;
    if (cur) this.at = list.findIndex((y) => y.id === cur.id);
    this.save();
  }

  /** Removes everything but the current item. */
  clear(): void {
    const cur = this.current;
    this.items = cur ? [cur] : [];
    this.at = cur ? 0 : -1;
    this.save();
  }

  /** Records a play for the Continue shelf. */
  touch(id: RecordingId): void {
    this.recent = [id, ...this.recent.filter((x) => x !== id)].slice(0, RECENT_MAX);
    this.#put(RECENT_KEY, JSON.stringify(this.recent));
  }

  save(): void {
    const s: Saved = { v: 1, at: this.at, items: $state.snapshot(this.items) };
    this.#put(QUEUE_KEY, JSON.stringify(s));
  }

  restore(): void {
    const s = this.#get<Saved>(QUEUE_KEY);
    if (s?.v === 1 && Array.isArray(s.items)) {
      this.items = s.items.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string');
      this.at = Number.isInteger(s.at) && s.at < this.items.length ? s.at : this.items.length ? 0 : -1;
    }
    const r = this.#get<unknown>(RECENT_KEY);
    if (Array.isArray(r)) this.recent = r.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX);
  }

  /** The whole listening state (queue, recent, positions, done marks) as JSON, for "Export". */
  export(storage: Storage | null = globalThis.localStorage ?? null): string {
    const out: Record<string, string> = {};
    if (storage)
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith('tlt:') && !k.startsWith('tlt:ms:')) out[k] = storage.getItem(k) ?? '';
      }
    return JSON.stringify({ app: 'tlt-explore', v: 1, state: out }, null, 1);
  }

  /** Restores an export (keys outside `tlt:` are ignored). Returns the number of keys written. */
  import(json: string, storage: Storage | null = globalThis.localStorage ?? null): number {
    const x = JSON.parse(json) as { app?: unknown; state?: unknown };
    if (x?.app !== 'tlt-explore' || typeof x.state !== 'object' || !x.state) throw new Error('not an explorer export');
    let n = 0;
    for (const [k, v] of Object.entries(x.state as Record<string, unknown>))
      if (k.startsWith('tlt:') && typeof v === 'string') {
        storage?.setItem(k, v);
        n++;
      }
    this.restore();
    return n;
  }

  #get<T>(k: string): T | null {
    try {
      const v = this.#s?.getItem(k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  }

  #put(k: string, v: string): void {
    try {
      this.#s?.setItem(k, v);
    } catch {
      /* quota or privacy mode: best effort */
    }
  }
}

export const queue = new Queue();
