/**
 * `<tlt-player>`: the archive's player, a light-DOM shell over `PlayerCore`.
 *
 * Markup written by the page (works with JavaScript off):
 *
 *   <tlt-player data-track='{"id":"5411","title":"…","sources":[{"url":"…","src":"r2"}],"link":…,"next":…}'>
 *     <audio controls preload="none" src="…"></audio>
 *   </tlt-player>
 *
 * On upgrade it hides the native controls and renders its own (play, −15, +30, seek, time,
 * speed, previous/next part, a status line). On a phone (≤ 30rem) it is one compact row (play,
 * title, seek and time) and a "More controls" toggle (a checkbox, so CSS alone shows the rest).
 * Chrome strings follow `html[data-ui]`.
 * Attributes: `data-track` (JSON `Track`), `data-autoplay`, `data-no-url-time` (ignore `?t=`).
 * Property `core` is the `PlayerCore`; `load(track, opts)` replaces the track.
 * Events (bubbling): `tlt-next` (cancelable; default plays `next.track` in place, else opens
 * `next.href`), `tlt-prev` (same). The element's `data-state` attribute mirrors the core's state.
 */
import { PlayerCore, formatTime, timeFromUrl, type LoadOptions, type PlayerOptions, type Track, type TrackRef } from './core';
import { onScrub } from './scrub';

const T = {
  en: 'Audio player|Play|Pause|Back 15 seconds|Forward 30 seconds|Seek|Speed|Previous part|Next part|Next: |This file is not available from |Listen on the source site|More controls'.split('|'),
  he: 'נגן שמע|נגן|השהה|15 שניות אחורה|30 שניות קדימה|מיקום|מהירות|החלק הקודם|החלק הבא|הבא: |הקובץ אינו זמין מ|להאזנה באתר המקור|עוד פקדים'.split('|'),
};
const SRC: Record<string, [string, string]> = {
  r2: ['this archive', 'הארכיון'],
  hm: ['Heichal Menachem', 'היכל מנחם'],
  otzer: ['Otzer HaChassidus', 'אוצר החסידות'],
};
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

// No aria-hidden: every button carries an aria-label, which replaces its content's name.
const svg = (d: string) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const PLAY = 'M8 5v14l11-7z';
const PAUSE = 'M7 5h4v14H7zm6 0h4v14h-4z';
const BACK = 'M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z';
const PREV = 'M6 6h2v12H6zm3.5 6 8.5 6V6z';

export class TltPlayer extends HTMLElement {
  core: PlayerCore | null = null;
  /** Options for the core; set before the element connects. */
  options: PlayerOptions = {};
  #q = <E extends Element>(s: string) => this.querySelector<E>('.tlt-p-' + s)!;

  connectedCallback(): void {
    if (this.core) return;
    const he = document.documentElement.dataset['ui'] === 'he';
    const t = T[he ? 'he' : 'en'];
    let audio = this.querySelector('audio');
    if (!audio) (audio = document.createElement('audio')).preload = 'none';
    audio.removeAttribute('controls'); // without controls an <audio> is not rendered
    this.insertAdjacentHTML(
      'beforeend',
      `<div class="tlt-p" role="group" aria-label="${t[0]}"><button class="tlt-p-play" data-a="t" aria-label="${t[1]}">${svg(PLAY)}</button>` +
      `<button class="tlt-p-prev" data-a="p" aria-label="${t[7]}" hidden>${svg(PREV)}</button>` +
      `<button class="tlt-p-skip" data-a="b" aria-label="${t[3]}">${svg(BACK)}<span>15</span></button>` +
      `<button class="tlt-p-skip tlt-p-fwd" data-a="f" aria-label="${t[4]}">${svg(BACK)}<span>30</span></button>` +
      `<button class="tlt-p-next" data-a="n" aria-label="${t[8]}" hidden>${svg(PREV)}</button>` +
      `<div class="tlt-p-main"><div class="tlt-p-title"></div>` +
      `<input type="range" class="tlt-p-seek" aria-label="${t[5]}">` +
      `<span class="tlt-p-time"></span></div>` +
      `<select class="tlt-p-speed" aria-label="${t[6]}">${SPEEDS.map((s) => `<option value="${s}">${s}×</option>`).join('')}</select>` +
      `<input type="checkbox" class="tlt-p-x" aria-label="${t[12]}">` +
      `<p class="tlt-p-msg" role="status"></p></div>`,
    );
    const box = this.lastElementChild!;
    // Inside the family app the download button goes before the phone toggle (app.ts).
    const core = (this.core = new PlayerCore(audio, { downloadBefore: this.#q('x'), ...this.options }));
    const seek = this.#q<HTMLInputElement>('seek');
    const time = this.#q<HTMLElement>('time');
    const msg = this.#q<HTMLElement>('msg');
    const speed = this.#q<HTMLSelectElement>('speed');
    const play = this.#q<HTMLButtonElement>('play');
    let dragging = false;

    (box as HTMLElement).onclick = (e) => {
      const a = (e.target as Element).closest<HTMLElement>('[data-a]')?.dataset['a'];
      if (a === 't') void core.toggle();
      else if (a === 'b') core.back();
      else if (a === 'f') core.forward();
      else if (a === 'n' || a === 'p') this.#go(a === 'n' ? core.track?.next : core.track?.prev, a);
    };
    onScrub(
      seek,
      (s) => {
        dragging = s !== null;
        time.textContent = `${formatTime(s ?? core.time)} / ${formatTime(core.duration)}`;
      },
      (s) => {
        dragging = false;
        core.seek(s);
      },
    );
    speed.onchange = () => (core.speed = +speed.value);

    core.addEventListener('time', (e) => {
      const { time: now, duration } = (e as CustomEvent<{ time: number; duration: number }>).detail;
      seek.max = '' + Math.floor(duration);
      seek.style.setProperty('--tlt-p-fill', `${duration ? (100 * now) / duration : 0}%`);
      if (!dragging) {
        seek.value = '' + Math.floor(now);
        time.textContent = `${formatTime(now)} / ${formatTime(duration)}`;
      }
    });
    core.addEventListener('state', (e) => {
      const s = (e as CustomEvent<string>).detail;
      const on = s === 'playing' || s === 'loading';
      this.dataset['state'] = s;
      play.innerHTML = svg(on ? PAUSE : PLAY);
      play.ariaLabel = t[on ? 2 : 1]!;
      if (s !== 'error' && msg.dataset['k'] === 'e') this.#say('');
    });
    core.addEventListener('speed', () => (speed.value = '' + core.speed));
    core.addEventListener('upcoming', (e) => this.#say(t[9] + ((e as CustomEvent<TrackRef>).detail.title ?? '')));
    const go = (e: Event) => {
      e.preventDefault();
      this.#go((e as CustomEvent<TrackRef>).detail, e.type[0] as 'n' | 'p');
    };
    core.addEventListener('next', go);
    core.addEventListener('prev', go);
    core.addEventListener('fail', () => {
      const tr = core.track;
      const src = tr?.sources.at(-1)?.src ?? tr?.link?.src ?? '';
      const name = SRC[src]?.[he ? 1 : 0] ?? src;
      this.#say(tr?.sources.length ? t[10] + name + '.' : '', 'e');
      const url = tr?.link?.url;
      if (url && /^https?:/.test(url)) {
        const a = document.createElement('a');
        a.href = url;
        a.rel = 'noopener';
        a.textContent = t[11]!;
        msg.append(' ', a);
      }
    });

    const json = this.dataset['track'];
    let track: Track | null = null;
    try {
      track = json ? (JSON.parse(json) as Track) : null;
    } catch {
      /* fall back to the <audio> src */
    }
    const src = audio.getAttribute('src');
    if (!track && src) track = { id: this.id || src, sources: [{ url: src }] };
    if (track) {
      const start = this.hasAttribute('data-no-url-time') ? null : timeFromUrl();
      this.load(track, { ...(start !== null && { start }), autoplay: this.hasAttribute('data-autoplay') });
    }
  }

  disconnectedCallback(): void {
    this.core?.save(true);
  }

  /** Loads a track into the player (and shows its title, prev/next buttons). */
  load(track: Track, opts: LoadOptions = {}): void {
    const c = this.core;
    if (!c) return;
    this.#q<HTMLElement>('title').textContent = track.title ?? '';
    this.#q<HTMLButtonElement>('next').hidden = !track.next;
    this.#q<HTMLButtonElement>('prev').hidden = !track.prev;
    this.#q<HTMLSelectElement>('speed').value = '' + c.store.speed();
    this.#say('');
    c.load(track, opts);
  }

  #say(text: string, kind = ''): void {
    const m = this.#q<HTMLElement>('msg');
    m.textContent = text;
    m.dataset['k'] = kind;
  }

  #go(ref: TrackRef | null | undefined, dir: 'n' | 'p'): void {
    if (!ref) return;
    const ev = new CustomEvent(dir === 'n' ? 'tlt-next' : 'tlt-prev', { detail: ref, bubbles: true, cancelable: true });
    if (!this.dispatchEvent(ev)) return;
    if (ref.track) this.load(ref.track, { autoplay: true });
    else if (ref.href) location.href = ref.href;
  }
}

/** Defines `<tlt-player>` once. */
export function defineTltPlayer(name = 'tlt-player'): void {
  if (!customElements.get(name)) customElements.define(name, TltPlayer);
}
