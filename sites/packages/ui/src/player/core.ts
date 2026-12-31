/**
 * The player core: drives one `<audio>` element and renders nothing.
 *
 * Shared by the archive's `<tlt-player>`, the explorer's player bar and the mini-sites'
 * `<ms-player>` (data-layer.md#mini-site-contract), so saved positions, speed, the
 * `?t=` parameter, Media Session and the fallback through `alts` behave the same on
 * every site. The API is documented in packages/ui/README.md.
 */
import type { PlayerMedia } from './app-audio';
import { PositionStore } from './store';

/** One audio file. `PlaySource` from `@tlt/data` (types.ts) fits this shape. */
export interface AudioFile {
  url: string;
  mime?: string;
  /** Audio source key (`r2`, `hm`, `otzer`), used in the error message. */
  src?: string;
  /** The recording whose file this is. */
  id?: string;
}

/** The source site's page (`SourceLink` from `@tlt/data`). */
export interface TrackLink {
  src?: string;
  url: string;
}

/** The recording that follows (or precedes) this one. */
export interface TrackRef {
  id: string;
  title?: string;
  /** Page to open when there is no `track` to load in place. */
  href?: string;
  /** The whole next track, when the page knows it: the shell then plays it in place. */
  track?: Track;
}

export interface Track {
  /** Recording id; saved positions are keyed by it. */
  id: string;
  title?: string;
  /** Speaker name (Media Session `artist`). */
  artist?: string;
  /** Class or series name (Media Session `album`). */
  album?: string;
  /** Files to try in order: the row's `play`, then its `alts`. Empty means "link only". */
  sources: AudioFile[];
  /** Source-site page, offered when every file fails or there is none. */
  link?: TrackLink | null;
  /** Duration in seconds from the data, shown before the file's metadata arrives. */
  duration?: number | null;
  next?: TrackRef | null;
  prev?: TrackRef | null;
  /** Only a part of the recording is heard: neither where it stopped nor that it ended is saved. */
  part?: boolean;
}

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export interface PlayerOptions {
  /** Position store; default `new PositionStore('tlt:')` on `localStorage`. */
  store?: PositionStore;
  /** Seconds between position saves while playing. Default 5. */
  saveEvery?: number;
  /** Fraction of the duration at which a recording counts as finished. Default 0.95. */
  doneAt?: number;
  /** Milliseconds a requested play may wait for data before the file counts as failed. Default 20000. */
  stallMs?: number;
  /** Seconds before the end at which `upcoming` fires. Default 15. */
  announceAt?: number;
  /** Skip sizes in seconds. Defaults 15 back, 30 forward. */
  back?: number;
  fwd?: number;
  /** Set Media Session metadata and handlers. Default true. */
  mediaSession?: boolean;
  /**
   * Inside the Torah Learning Tools family app, on a tool with native audio, play through the app instead of the
   * `<audio>` element (lock screen, background, downloads): `app.ts`, loaded only there. Default true.
   */
  app?: boolean;
  /** Inside the app, where the download button (`<tlt-download>`) goes: before this element. */
  downloadBefore?: Element | null;
}

export interface LoadOptions {
  /** Start here (seconds). Default: the saved position, unless the recording is finished. */
  start?: number;
  autoplay?: boolean;
}

/**
 * Events (all `CustomEvent`, dispatched on the core):
 * - `state`   detail: PlayerState
 * - `time`    detail: { time, duration } on every `timeupdate`, seek and metadata
 * - `source`  detail: { index, file } when a fallback file is tried
 * - `fail`    detail: { track, link } when no file can play (also for a track with no sources)
 * - `upcoming` detail: TrackRef, once, `announceAt` seconds before the end
 * - `next` / `prev` detail: TrackRef, at the end of a track with `next`, or from the Media
 *   Session buttons (then the detail is undefined when the track has no next/prev). Cancelable;
 *   the core itself never navigates or loads another track.
 * - `speed`   detail: number
 * - `track`   detail: Track, after `load()` (the download button follows it)
 */
export class PlayerCore extends EventTarget {
  /** The `<audio>` element given; inside the family app with native audio, the app's stand-in (`useMedia`). */
  audio: PlayerMedia;
  readonly store: PositionStore;
  track: Track | null = null;
  state: PlayerState = 'idle';
  /** Index into `track.sources` of the file in use. */
  index = 0;

  #o: Required<Omit<PlayerOptions, 'store' | 'downloadBefore'>>;
  #pending: number | null = null;
  #saved = 0;
  #announced = false;
  #wantPlay = false;
  #stall: ReturnType<typeof setTimeout> | undefined;
  #off = new AbortController();
  #media = new AbortController();
  #ms: MediaSession | undefined;

  constructor(audio: HTMLAudioElement | PlayerMedia, options: PlayerOptions = {}) {
    super();
    this.audio = audio;
    this.store = options.store ?? new PositionStore();
    this.#o = {
      saveEvery: 5,
      doneAt: 0.95,
      stallMs: 20000,
      announceAt: 15,
      back: 15,
      fwd: 30,
      mediaSession: true,
      app: true,
      ...options,
    };
    this.#bind(audio);
    addEventListener('pagehide', () => this.save(true), { signal: this.#off.signal });
    if (this.#o.mediaSession) this.#session(navigator.mediaSession);
    const w = globalThis.window;
    if (this.#o.app && w) {
      // Inside the family app: play through it (a lazy chunk; see app.ts). TLTFamily may arrive late (`attached`).
      const app = () => w.TLTFamily?.audio && void import('./app').then((m) => m.adopt(this, options.downloadBefore));
      if (w.TLTFamily) app();
      else w.addEventListener('tltfamily', app, { once: true });
    }
  }

  /** Drives `m` instead of the current element from now on (the family app's stand-in, `app.ts`). */
  useMedia(m: PlayerMedia): void {
    this.#media.abort();
    this.#bind((this.audio = m));
  }

  #bind(a: PlayerMedia): void {
    this.#media = new AbortController();
    const on: [string, () => void][] = [
      ['loadedmetadata', () => this.#meta()],
      ['durationchange', () => this.#tick()],
      ['timeupdate', () => this.#tick()],
      ['seeked', () => this.save(true)],
      ['playing', () => this.#set('playing')],
      ['waiting', () => this.#set('loading')],
      ['canplay', () => this.#unstall()],
      ['pause', () => {
        if (!a.ended && this.state !== 'error') this.#set('paused');
        this.save(true);
      }],
      ['ended', () => this.#end()],
      ['error', () => this.#fallback()],
      ['ratechange', () => this.#posState()],
    ];
    for (const [t, f] of on) a.addEventListener(t, f, { signal: this.#media.signal });
  }

  /** Current position in seconds (a pending seek counts). */
  get time(): number {
    return this.#pending ?? this.audio.currentTime;
  }

  /** Duration from the file, else from the data, else 0. */
  get duration(): number {
    const d = this.audio.duration;
    return Number.isFinite(d) && d > 0 ? d : (this.track?.duration ?? 0);
  }

  get speed(): number {
    return this.audio.playbackRate;
  }

  /** Sets and saves the playback rate (0.5–3). */
  set speed(rate: number) {
    const r = Math.min(3, Math.max(0.5, rate));
    this.audio.playbackRate = this.audio.defaultPlaybackRate = r;
    this.store.setSpeed(r);
    this.#emit('speed', r);
  }

  /** Loads a track. Sets the start position (option, else saved position) and the saved speed. */
  load(track: Track, opts: LoadOptions = {}): void {
    this.save(true);
    this.track = track;
    this.index = 0;
    this.#announced = false;
    const saved = this.store.isDone(track.id) ? 0 : this.store.position(track.id);
    const start = opts.start ?? saved;
    this.#pending = start > 0 ? start : null;
    this.#saved = start;
    this.#wantPlay = !!opts.autoplay;
    if ('track' in this.audio) this.audio.track = track;
    if (this.#ms) {
      this.#ms.metadata = new MediaMetadata({
        title: track.title ?? '',
        artist: track.artist ?? '',
        album: track.album ?? '',
      });
    }
    this.#emit('track', track);
    this.#open();
  }

  /** Starts playback. Resolves when playing or when the browser refused (state stays `paused`). */
  async play(): Promise<void> {
    if (!this.track) return;
    if (this.state === 'error' || this.state === 'ended') {
      if (this.state === 'error') this.index = 0;
      if (this.state === 'ended') this.#pending = 0;
      this.#open();
    }
    this.#wantPlay = true;
    this.#set('loading');
    this.#arm();
    try {
      await this.audio.play();
    } catch (e) {
      // The browser refused (no user gesture). An AbortError (source changed) is ignored, and a
      // file that cannot play also fires the element's `error` event, which runs the fallback.
      if ((e as Error).name === 'NotAllowedError') {
        this.#unstall();
        this.#set('paused');
      }
    }
  }

  pause(): void {
    this.#wantPlay = false;
    this.#unstall();
    this.audio.pause();
  }

  toggle(): Promise<void> | void {
    return this.audio.paused ? this.play() : this.pause();
  }

  /** Jumps to a second (clamped to the duration when it is known). */
  seek(seconds: number): void {
    const t = Math.max(0, Math.min(seconds, this.duration || seconds));
    if (this.audio.readyState >= 1) {
      this.audio.currentTime = t;
      this.#pending = null;
    } else this.#pending = t;
    this.#tick();
  }

  /** Relative seek; default directions are `back` and `fwd` from the options. */
  skip(delta: number): void {
    this.seek(this.time + delta);
  }

  back(): void {
    this.skip(-this.#o.back);
  }

  forward(): void {
    this.skip(this.#o.fwd);
  }

  /** Saves the position now. */
  save(force = false): void {
    const t = this.track;
    if (!t || t.part || this.state === 'idle' || this.state === 'error') return;
    const now = this.time;
    if (!force && Math.abs(now - this.#saved) < this.#o.saveEvery) return;
    this.#saved = now;
    const d = this.duration;
    if (d && now >= d * this.#o.doneAt) this.store.setDone(t.id);
    else this.store.setPosition(t.id, now);
  }

  /** Removes every listener and saves. The `<audio>` element is left as it is. */
  destroy(): void {
    this.save(true);
    this.#unstall();
    this.#off.abort();
    this.#media.abort();
  }

  // ---------------------------------------------------------------------------

  #emit(type: string, detail?: unknown, cancelable = false): boolean {
    return this.dispatchEvent(new CustomEvent(type, { detail, cancelable }));
  }

  #set(s: PlayerState): void {
    if (s === 'playing') this.#unstall();
    if (s !== this.state) {
      this.state = s;
      this.#emit('state', s);
    }
  }

  #open(): void {
    const t = this.track;
    const f = t?.sources[this.index];
    if (!t || !f) {
      this.#fail();
      return;
    }
    const a = this.audio;
    a.src = f.url;
    a.playbackRate = a.defaultPlaybackRate = this.store.speed();
    this.#set(this.#wantPlay ? 'loading' : 'paused');
    if (this.#wantPlay) void this.play();
    else if (this.#pending) a.preload = 'metadata';
    this.#tick();
  }

  #meta(): void {
    if (this.#pending !== null) {
      const p = this.#pending;
      this.#pending = null;
      const d = this.duration;
      // A saved position in the last seconds restarts the recording.
      this.audio.currentTime = d && p >= d - 5 ? 0 : p;
    }
    this.#tick();
  }

  #tick(): void {
    const time = this.time;
    const duration = this.duration;
    this.#emit('time', { time, duration });
    if (!this.audio.paused) this.save();
    const n = this.track?.next;
    if (n && !this.#announced && duration && duration - time <= this.#o.announceAt && time > 0) {
      this.#announced = true;
      this.#emit('upcoming', n);
    }
    this.#posState();
  }

  #end(): void {
    const t = this.track;
    if (!t) return;
    if (!t.part) this.store.setDone(t.id);
    this.#wantPlay = false;
    this.#set('ended');
    if (t.next) this.#emit('next', t.next, true);
  }

  /** The current file failed: try the next one, keeping the position, else fail. */
  #fallback(): void {
    const t = this.track;
    if (!t || this.state === 'error' || !this.audio.getAttribute('src')) return;
    this.#unstall();
    const keep = this.time;
    this.index++;
    const f = t.sources[this.index];
    if (f) {
      this.#pending = keep > 0 ? keep : null;
      this.#emit('source', { index: this.index, file: f });
      this.#open();
    } else this.#fail();
  }

  #fail(): void {
    this.#wantPlay = false;
    this.#unstall();
    this.#set('error');
    this.#emit('fail', { track: this.track, link: this.track?.link ?? null });
  }

  #arm(): void {
    this.#unstall();
    this.#stall = setTimeout(() => {
      if (this.#wantPlay && this.audio.readyState < 3) this.#fallback();
    }, this.#o.stallMs);
  }

  #unstall(): void {
    clearTimeout(this.#stall);
  }

  #posState(): void {
    const d = this.duration;
    const a = this.audio;
    try {
      if (d) this.#ms?.setPositionState({ duration: d, playbackRate: a.playbackRate, position: Math.min(this.time, d) });
    } catch {
      /* not supported */
    }
  }

  #session(ms: MediaSession | undefined): void {
    if (!ms) return;
    this.#ms = ms;
    const h: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => void this.play()],
      ['pause', () => this.pause()],
      ['seekbackward', (d) => this.skip(-(d.seekOffset ?? this.#o.back))],
      ['seekforward', (d) => this.skip(d.seekOffset ?? this.#o.fwd)],
      ['seekto', (d) => this.seek(d.seekTime ?? 0)],
      ['nexttrack', () => this.#emit('next', this.track?.next, true)],
      ['previoustrack', () => this.#emit('prev', this.track?.prev, true)],
    ];
    for (const [k, f] of h) {
      try {
        ms.setActionHandler(k, f);
      } catch {
        /* action not supported by this browser */
      }
    }
  }
}

/**
 * The start time from a URL's `t` parameter: `?t=754`, `?t=12:34`, or `?t=1:02:03`.
 * Returns null when absent or unreadable.
 */
export function timeFromUrl(search: string = globalThis.location?.search ?? ''): number | null {
  const v = new URLSearchParams(search).get('t');
  if (!v) return null;
  let s = 0;
  if (/^\d+(\.\d+)?$/.test(v)) s = Number(v);
  else if (/^\d+(:\d{1,2}){1,2}$/.test(v)) for (const p of v.split(':')) s = s * 60 + Number(p);
  else return null;
  return s;
}

/** `m:ss` or `h:mm:ss`. */
export function formatTime(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds || 0));
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  const h = Math.floor(t / 3600);
  const m = Math.floor(t / 60) % 60;
  return (h ? h + ':' + p(m) : m) + ':' + p(t % 60);
}
