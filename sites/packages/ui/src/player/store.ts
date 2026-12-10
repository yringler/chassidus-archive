/**
 * Listening state in `localStorage`: saved positions, finished recordings, speed.
 *
 * Keys (with the default namespace `tlt:`, the same keys the explorer's queue uses,
 * concept-interactive.md): `tlt:pos:<id>` (whole seconds), `tlt:done:<id>` (`1`),
 * `tlt:speed` (a number). A mini-site passes its own namespace, e.g. `tlt:ms:tanya:`.
 */

/** The part of `Storage` the store uses; `localStorage` or any test double. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // access throws in some privacy modes
  }
}

export class PositionStore {
  readonly ns: string;
  private readonly s: KeyValueStorage | null;

  constructor(ns = 'tlt:', storage: KeyValueStorage | null = defaultStorage()) {
    this.ns = ns;
    this.s = storage;
  }

  private get(key: string): string | null {
    try {
      return this.s?.getItem(this.ns + key) ?? null;
    } catch {
      return null;
    }
  }

  private put(key: string, value: string | null): void {
    try {
      if (value === null) this.s?.removeItem(this.ns + key);
      else this.s?.setItem(this.ns + key, value);
    } catch {
      /* quota or privacy mode: listening state is best effort */
    }
  }

  /** Saved position in seconds, or 0. */
  position(id: string): number {
    const n = Number(this.get('pos:' + id));
    return n > 0 ? n : 0;
  }

  /** Saves a position (rounded down to the second); 0 or less clears it. */
  setPosition(id: string, seconds: number): void {
    this.put('pos:' + id, seconds > 0 ? String(Math.floor(seconds)) : null);
  }

  isDone(id: string): boolean {
    return this.get('done:' + id) === '1';
  }

  /** Marks a recording finished (and clears its position), or unmarks it. */
  setDone(id: string, done = true): void {
    this.put('done:' + id, done ? '1' : null);
    if (done) this.setPosition(id, 0);
  }

  /** Saved playback rate, or 1. */
  speed(): number {
    const n = Number(this.get('speed'));
    return n >= 0.5 && n <= 3 ? n : 1;
  }

  setSpeed(rate: number): void {
    this.put('speed', String(rate));
  }
}
