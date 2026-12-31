/**
 * The explorer's player: one `<audio>` element driven by the shared player core from
 * `@tlt/ui` (positions `tlt:pos:<id>` / `tlt:done:<id>`, speed, Media Session, fallback
 * through `alts`), exposed as reactive state for the player bar, and wired to the queue.
 *
 * Views call `player.play(o)` (play now), `player.enqueue([o…])` ("Queue", "Queue all") or
 * `player.enqueue([o…], 'next')`. Every source is resolved by `@tlt/data-client`'s
 * `playback()` from the row's `play` and `alts`; nothing here builds an audio URL.
 *
 * At the end of a track the player goes to the next queue item; when the queue runs out it
 * appends `nextAfter()` (class → series → section) and plays that; when there is none,
 * `complete` is set and the bar says the series is complete.
 */
import type { Ordinal, RecordingDetail, RecordingId } from '@tlt/data/types';
import { playback } from '@tlt/data-client';
import { data } from './data.svelte';
import { nextAfter, type NextReason } from './next';
import { queue, type QueueItem } from './queue.svelte';
import { PlayerCore, type PlayerState, type Track, type TrackRef } from './ui-kit';
import { nameOf } from './i18n.svelte';

export interface NowPlaying {
  id: RecordingId;
  o: Ordinal | null;
  title: string;
  /** Speaker name in the current interface language, when known. */
  artist: string;
  /** Detail row once loaded. */
  detail: RecordingDetail | null;
}

/** One part of a recording, in a list to be heard one after another: from second `s` to second `e`. */
export interface HeardPart {
  id: RecordingId;
  s: number;
  e: number;
  title: string;
}
/** A list of parts (a playlist) and the one that is on. While it is, the queue waits as it is. */
export interface HeardParts {
  /** The page it is from. */
  key: string;
  title: string;
  parts: readonly HeardPart[];
  at: number;
}

class Player {
  /** `time` and `duration` stay the recording's own; the bar shows the part's (`span`). */
  parts = $state.raw<HeardParts | null>(null);

  state = $state<PlayerState>('idle');
  time = $state(0);
  duration = $state(0);
  speed = $state(1);
  now = $state.raw<NowPlaying | null>(null);
  /** `now` once its detail row is in (null detail: it could not be read); until then still the one before, so that what is drawn from it goes over to the next in one step. */
  heard = $state.raw<NowPlaying | null>(null);
  /** The recording the visitor pressed play on, until the notes have seen it; the next in the queue is nobody's press. */
  pressed = $state<RecordingId | null>(null);
  /** The source page to offer when nothing can play (link-only row or every file failed). */
  failLink = $state<string | null>(null);
  /** Set when the last track ended and nothing follows (class, series and section ran out). */
  complete = $state(false);
  /** Why the current track was chosen automatically, when it was. */
  reason = $state<NextReason | null>(null);

  #core: PlayerCore | null = null;
  #loadSeq = 0;

  /** The core, created on first use with a detached `<audio>` element (it plays across views). */
  get core(): PlayerCore {
    if (!this.#core) {
      const audio = new Audio();
      audio.preload = 'none';
      const c = new PlayerCore(audio);
      c.addEventListener('state', () => (this.state = c.state));
      c.addEventListener('time', (e) => {
        const d = (e as CustomEvent<{ time: number; duration: number }>).detail;
        this.time = d.time;
        this.duration = d.duration;
        if (this.part && this.#partOn && d.time >= this.part.e) void this.#leavePart();
      });
      c.addEventListener('speed', () => (this.speed = c.speed));
      c.addEventListener('fail', (e) => {
        const d = (e as CustomEvent<{ link: { url: string } | null }>).detail;
        this.failLink = d.link?.url ?? null;
      });
      c.addEventListener('next', (e) => {
        e.preventDefault();
        void this.next(true);
      });
      c.addEventListener('prev', (e) => {
        e.preventDefault();
        void this.prev();
      });
      this.#core = c;
      // No state writes here: the getter may run inside a $derived (isDone, position).
    }
    return this.#core;
  }

  // -------------------------------------------------------------------------
  // Parts, one after another

  get part(): HeardPart | null {
    return this.parts?.parts[this.parts.at] ?? null;
  }
  /** What the bar shows: the part that is on, else the whole recording. */
  get span(): { s: number; e: number } {
    return this.part ?? { s: 0, e: this.duration };
  }
  /** The part is loaded: until then the times are still those of the one before. */
  #partOn = false;
  /** The last part ended; Play begins again from the first. */
  #partsOver = false;

  /** Plays a list of parts, from the one at `at`. */
  async playParts(list: Omit<HeardParts, 'at'>, at = 0): Promise<void> {
    await this.#playPart({ ...list, at }, 1);
  }

  /** The part at `list.at`, or the next one in that direction that the catalog still has. */
  async #playPart(list: HeardParts, step: 1 | -1): Promise<void> {
    this.#partOn = this.#partsOver = false;
    this.parts = list;
    this.pressed = this.reason = null;
    await data.load('index').catch(() => {});
    if (this.parts !== list) return;
    let at = list.at;
    while (list.parts[at] && data.ordinalOf(list.parts[at]!.id) === undefined) at += step;
    const p = list.parts[at];
    if (!p) {
      this.#overParts();
      return;
    }
    this.parts = list = { ...list, at };
    await this.#load(true, p.s, this.item(data.ordinalOf(p.id)!), p);
  }
  async #leavePart(): Promise<void> {
    const list = this.parts!;
    if (list.at + 1 < list.parts.length) await this.#playPart({ ...list, at: list.at + 1 }, 1);
    else this.#overParts();
  }
  #overParts(): void {
    this.#partOn = false;
    this.#partsOver = true;
    this.core.pause();
  }

  // -------------------------------------------------------------------------
  // Listening state (shared keys with the archive's player)

  position(id: RecordingId): number {
    return this.core.store.position(id);
  }

  isDone(id: RecordingId): boolean {
    return this.core.store.isDone(id);
  }

  // -------------------------------------------------------------------------
  // Queue operations

  /** A queue item for an ordinal (needs the index). */
  item(o: Ordinal): QueueItem | null {
    const r = data.row(o);
    const b = data.build;
    if (!r || !b) return null;
    return { id: r.id, title: r.title, sp: r.sp, d: r.d, o, b };
  }

  /** Adds rows to the queue (`end`, or `next` after the current item). */
  enqueue(os: readonly Ordinal[], where: 'end' | 'next' = 'end'): void {
    const items = os.map((o) => this.item(o)).filter((x): x is QueueItem => !!x);
    if (!items.length) return;
    const wasEmpty = queue.current === null;
    queue.add(items, where);
    if (wasEmpty && queue.at < 0) {
      queue.jump(0);
      void this.#load(false);
    }
    this.relink();
  }

  /** Plays a row now (inserted after the current item), optionally from a position. */
  async play(o: Ordinal, opts: { start?: number } = {}): Promise<void> {
    const it = this.item(o);
    if (!it) return;
    queue.add([it], 'now');
    this.reason = null;
    this.pressed = it.id;
    await this.#load(true, opts.start);
  }

  /**
   * Plays a row from second `at` (a chapter, or a zichronos piece inside its full recording): a seek
   * when the row is already loaded, else the row is played from there.
   */
  async from(o: Ordinal, at: number): Promise<void> {
    if (this.now?.o === o && this.core.track?.id === this.now.id) {
      this.pressed = this.now.id;
      this.core.seek(at);
      if (this.state !== 'playing' && this.state !== 'loading') await this.core.play();
      return;
    }
    await this.play(o, { start: at });
  }

  /** Plays queue item i. */
  async playAt(i: number): Promise<void> {
    if (!queue.jump(i)) return;
    this.reason = null;
    this.pressed = queue.current?.id ?? null;
    await this.#load(true);
  }

  /** Next queue item; at the end of the queue, the computed next recording (when `auto`). */
  async next(auto = false): Promise<void> {
    this.pressed = null;
    if (this.parts) return this.#leavePart();
    if (queue.hasNext) {
      queue.jump(queue.at + 1);
      this.reason = null;
      await this.#load(true);
      return;
    }
    const o = this.now?.o ?? null;
    const step = o !== null ? await this.#computeNext(o) : null;
    if (!step) {
      if (auto) this.complete = true;
      return;
    }
    const it = this.item(step.o);
    if (!it) return;
    queue.add([it], 'end');
    queue.jump(queue.items.length - 1);
    this.reason = step.why;
    await this.#load(true);
  }

  async prev(): Promise<void> {
    if (this.parts && this.part) {
      if (this.time > this.part.s + 5 || !this.parts.at) this.seek(this.part.s);
      else await this.#playPart({ ...this.parts, at: this.parts.at - 1 }, -1);
      return;
    }
    if (this.time > 5 || !queue.hasPrev) {
      this.core.seek(0);
      return;
    }
    this.pressed = null;
    queue.jump(queue.at - 1);
    this.reason = null;
    await this.#load(true);
  }

  toggle(): void {
    if (this.parts && this.#partsOver) {
      void this.playParts(this.parts);
      return;
    }
    if (this.state !== 'playing' && this.state !== 'loading') this.pressed = this.now?.id ?? queue.current?.id ?? queue.items[0]?.id ?? null;
    if (!this.core.track) {
      if (queue.at < 0 && queue.items.length) queue.jump(0);
      void this.#load(true);
      return;
    }
    void this.core.toggle();
  }

  seek(s: number): void {
    this.core.seek(Math.max(s, this.part?.s ?? 0));
  }
  back(): void {
    if (this.part) this.seek(this.time - 15);
    else this.core.back();
  }
  forward(): void {
    this.core.forward();
  }
  setSpeed(r: number): void {
    this.core.speed = r;
  }

  /**
   * Restores the current queue item after a reload: loads it paused at its saved position,
   * so the bar shows it at once and Play resumes where the listener stopped.
   */
  async restore(): Promise<void> {
    this.speed = this.core.store.speed();
    if (queue.current) await this.#load(false);
  }

  // -------------------------------------------------------------------------

  async #computeNext(o: Ordinal) {
    await data.load('index', 'units', 'series', 'subjects').catch(() => {});
    if (!data.index) return null;
    return nextAfter(
      { index: data.index, unit: (u) => data.unit(u), series: (s) => data.seriesOf(s), subjects: data.subjects },
      o,
    );
  }

  /** The ordinal of a queue item in the current build (from the item, else from the index). */
  async #ordinal(it: QueueItem): Promise<Ordinal | null> {
    await data.load('manifest');
    if (it.b === data.build) return it.o;
    await data.load('index');
    return data.ordinalOf(it.id) ?? null;
  }

  /** The queue's current item, or `it` for a part, which the queue doesn't have. */
  async #load(autoplay: boolean, start?: number, it: QueueItem | null = queue.current, part?: HeardPart): Promise<void> {
    if (!it) return;
    if (!part) this.parts = null;
    const seq = ++this.#loadSeq;
    this.complete = false;
    this.failLink = null;
    const sp = data.speaker(it.sp);
    this.now = { id: it.id, o: null, title: part?.title ?? it.title, artist: nameOf(sp), detail: null };
    if (!part) queue.touch(it.id);
    const o = await this.#ordinal(it);
    const detail = o === null ? null : await data.detail(o).catch(() => null);
    if (seq !== this.#loadSeq) return; // a newer load started
    if (!detail || detail.id !== it.id) {
      this.failLink = null;
      this.state = 'error';
      this.heard = this.now;
      return;
    }
    await data.load('speakers').catch(() => {});
    const pb = playback(detail, data.manifest?.audio);
    const track: Track = {
      id: detail.id,
      title: part?.title ?? detail.title,
      ...(part ? { part: true, album: this.parts?.title ?? '' } : {}),
      artist: nameOf(data.speaker(detail.speaker_id)),
      sources: pb.sources.map((s) => ({ url: s.url, mime: s.mime, src: s.src, id: s.id })),
      link: pb.link,
      duration: detail.duration_s,
      next: this.#nextRef(),
      prev: queue.hasPrev ? { id: queue.items[queue.at - 1]!.id } : null,
    };
    this.now = { id: detail.id, o: detail.o, title: track.title!, artist: track.artist ?? '', detail };
    const opts: { autoplay: boolean; start?: number } = { autoplay };
    if (start !== undefined) opts.start = start;
    this.core.load(track, opts);
    this.#partOn = !!part;
    if (seq === this.#loadSeq && !autoplay) {
      this.time = this.core.time;
      this.duration = this.core.duration;
    }
    this.heard = this.now;
  }

  /** The core only fires `next` at the end of a track that has one; give every track one, decided at the end. */
  #nextRef(): TrackRef {
    const n = queue.upNext;
    return n ? { id: n.id, title: n.title } : { id: '' };
  }

  /** Refreshes the loaded track's `next` after a queue change (the queue drawer calls it). */
  relink(): void {
    const t = this.#core?.track;
    if (t) t.next = this.#nextRef();
  }
}

export const player = new Player();
