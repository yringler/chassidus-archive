/**
 * Playback through the Torah Learning Tools family app (its contract: `../family/contract.ts`, a byte-identical copy
 * of `apps/family/contract/tlt-family.ts` in yringler/torahlearningtools; docs/family-app/02-technical.md §3.6
 * there).
 *
 * Inside the app, on a tool whose `TLTFamily.audio` is set, the app plays audio natively (lock screen, background,
 * downloaded files). `AppAudio` stands in for the `<audio>` element the player core drives: it has the members the
 * core uses and fires the same events, and turns calls into `audio.load` / `audio.control` messages. The app answers
 * with `audio.player` events for this player's session. Outside the app none of this is loaded (`app.ts`).
 */
import { TLT_FAMILY_CONTRACT, type AudioTrack, type FromShell, type TLTFamilyGlobal } from '../family/contract';
import type { Track } from './core';

/** The members of `HTMLAudioElement` the player core uses. `AppAudio` and a real `<audio>` both fit. */
export interface PlayerMedia extends EventTarget {
  src: string;
  readonly currentSrc: string;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly readyState: number;
  playbackRate: number;
  defaultPlaybackRate: number;
  preload: string;
  getAttribute(name: string): string | null;
  play(): Promise<void>;
  pause(): void;
}

/** The family app's global when it plays this page's audio natively, else null. */
export function nativeAudioHost(w: Window | undefined = globalThis.window): TLTFamilyGlobal | null {
  const g = w?.TLTFamily;
  if (!g || g.contract !== TLT_FAMILY_CONTRACT || g.audio?.version !== 1) return null;
  return g;
}

/** The contract's `AudioTrack` for a player track: its sources in order, and this page to come back to. */
export function audioTrack(track: Track, page: string | undefined = globalThis.location?.href): AudioTrack {
  const t: { -readonly [K in keyof AudioTrack]: AudioTrack[K] } = {
    id: track.id,
    title: track.title || track.id,
    sources: track.sources.map((s) => (s.mime ? { url: s.url, mime: s.mime } : { url: s.url })),
  };
  if (track.artist) t.artist = track.artist;
  if (track.album) t.album = track.album;
  if (track.duration) t.duration = track.duration;
  if (page) t.page = page.split('#')[0]!;
  return t;
}

let seq = 0;
const newSession = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).slice(0, 40) +
  `-${++seq}`;

type PlayerEvent = Extract<FromShell, { type: 'audio.player' }>;

export class AppAudio extends EventTarget implements PlayerMedia {
  /** This player's session: the app's `audio.player` events for it carry it. */
  session = newSession();
  /** The recording the core loaded (set by the core before `src`). */
  track: Track | null = null;
  preload = 'none';
  defaultPlaybackRate = 1;

  #g: TLTFamilyGlobal;
  #src = '';
  #time = 0;
  #duration = NaN;
  #paused = true;
  #ended = false;
  #ready = 0;
  #rate = 1;
  /** The app has this session's file loaded (a later play or seek is a control, not a load). */
  #loaded = false;
  /** Taken over from the app until its first metadata: the app's position wins over the core's start position. */
  #adopting = false;

  constructor(g: TLTFamilyGlobal, w: Window) {
    super();
    this.#g = g;
    w.addEventListener('tltfamily', (e) => {
      const d = (e as CustomEvent<FromShell>).detail;
      if (d?.type === 'audio.player') this.#onPlayer(d);
    });
  }

  get src(): string {
    return this.#src;
  }

  /** A new file: nothing is sent until `play()`, so showing a player never takes over what the app is playing. */
  set src(v: string) {
    // The same file again while the app is playing it is nothing new. After it ended (a replay) or before it loaded,
    // it starts over like an <audio> element's reload.
    if (v === this.#src && this.#loaded && !this.#ended) return;
    // The previous file is still loaded in the app: release it, unless it simply ended (the next load replaces it).
    if (this.#loaded && !this.#ended) this.#post({ type: 'audio.control', session: this.session, action: 'stop' });
    this.#src = v;
    this.#loaded = false;
    this.#time = 0;
    this.#duration = NaN;
    this.#paused = true;
    this.#ended = false;
    this.#ready = 0;
    this.#adopting = false;
    // The data knows the duration: report "metadata" now, so the core places its start position before the first
    // play (it then goes out with audio.load instead of as a seek after it).
    const d = this.track?.duration;
    if (v && d) {
      this.#duration = d;
      this.#ready = 1;
      this.#fire('loadedmetadata');
    }
  }

  get currentSrc(): string {
    return this.#src;
  }

  getAttribute(name: string): string | null {
    return name === 'src' && this.#src ? this.#src : null;
  }

  get currentTime(): number {
    return this.#time;
  }

  set currentTime(t: number) {
    if (this.#adopting) {
      // The core placing its saved start on a recording the app is already playing: keep the app's position.
      this.#fire('timeupdate');
      return;
    }
    this.#time = Math.max(0, t);
    if (this.#loaded) this.#post({ type: 'audio.control', session: this.session, action: 'seek', value: this.#time });
    this.#fire('seeked');
    this.#fire('timeupdate');
  }

  get duration(): number {
    return this.#duration;
  }

  get paused(): boolean {
    return this.#paused;
  }

  get ended(): boolean {
    return this.#ended;
  }

  get readyState(): number {
    return this.#ready;
  }

  get playbackRate(): number {
    return this.#rate;
  }

  set playbackRate(r: number) {
    if (r === this.#rate) return;
    this.#rate = r;
    if (this.#loaded) this.#post({ type: 'audio.control', session: this.session, action: 'rate', value: r });
    this.#fire('ratechange');
  }

  async play(): Promise<void> {
    const t = this.track;
    if (!this.#src || !t) {
      queueMicrotask(() => this.#fire('error'));
      return;
    }
    this.#paused = false;
    if (this.#ended) this.#time = 0;
    this.#ended = false;
    if (this.#loaded) {
      this.#post({ type: 'audio.control', session: this.session, action: 'play' });
    } else {
      this.#loaded = true;
      this.#post({
        type: 'audio.load',
        session: this.session,
        track: audioTrack(t),
        url: this.#src,
        start: this.#time,
        rate: this.#rate,
        autoplay: true,
      });
    }
    this.#fire('play');
  }

  pause(): void {
    if (this.#loaded) this.#post({ type: 'audio.control', session: this.session, action: 'pause' });
    if (this.#paused) return;
    this.#paused = true;
    this.#fire('pause');
  }

  // ---------------------------------------------------------------------------

  #post(msg: Parameters<TLTFamilyGlobal['post']>[0]): void {
    try {
      this.#g.post(msg);
    } catch {
      /* the app went away */
    }
  }

  #fire(type: string): void {
    this.dispatchEvent(new Event(type));
  }

  #onPlayer(d: PlayerEvent): void {
    if (d.session !== this.session) {
      // The app is playing this recording for a page that is gone (a navigation while listening): take it over.
      const live = d.state === 'playing' || d.state === 'paused' || d.state === 'loading';
      if (!live || this.#loaded || !this.track || d.id !== this.track.id) return;
      this.session = d.session;
      this.#loaded = true;
      if (Number.isFinite(d.position)) this.#time = d.position;
      this.#adopting = this.#ready < 1;
    }
    if (d.rate && d.rate !== this.#rate) {
      this.#rate = d.rate;
      this.#fire('ratechange');
    }
    if (d.duration && d.duration !== this.#duration) {
      this.#duration = d.duration;
      if (this.#ready < 1) {
        this.#ready = 4;
        this.#fire('loadedmetadata');
        this.#adopting = false;
      } else this.#fire('durationchange');
    }
    if (d.state !== 'idle' && d.state !== 'error' && Number.isFinite(d.position)) {
      this.#time = d.position;
      this.#fire('timeupdate');
    }
    switch (d.state) {
      case 'loading':
        this.#paused = false;
        this.#fire('waiting');
        break;
      case 'playing':
        this.#paused = false;
        this.#ended = false;
        if (this.#ready < 3) {
          this.#ready = 4;
          this.#fire('canplay');
        }
        this.#fire('playing');
        break;
      case 'paused':
        if (!this.#paused) {
          this.#paused = true;
          this.#fire('pause');
        }
        break;
      case 'ended':
        this.#paused = true;
        this.#ended = true;
        this.#fire('pause');
        this.#fire('ended');
        break;
      case 'error':
        this.#loaded = false;
        this.#paused = true;
        this.#fire('error');
        break;
      case 'idle':
        // Replaced by another player, or stopped by the app (time's up, another tool).
        this.#loaded = false;
        if (!this.#paused) {
          this.#paused = true;
          this.#fire('pause');
        }
        break;
    }
  }
}
