/**
 * `<tlt-download>`: "Download for offline listening", shown only inside the Torah Learning Tools family app, on a
 * tool whose parent allows downloads (`TLTFamily.audio`, `settings.downloads`). Elsewhere it stays hidden and sends
 * nothing.
 *
 * Give it the player core (`el.core = core`): it follows the core's track. Or set `el.track` directly.
 * The app keeps the files; this element asks (`audio.download`, `audio.remove`) and shows the state the app pushes
 * (`audio.downloads`). Downloaded recordings then play from the file through the same player.
 */
import type { AudioDownload, FromShell } from '../family/contract';
import { audioTrack, nativeAudioHost } from './app-audio';
import type { PlayerCore, Track } from './core';

const T = {
  en: {
    download: 'Download',
    downloadLabel: 'Download for listening offline',
    waiting: 'Waiting…',
    downloading: 'Downloading',
    cancel: 'Cancel the download',
    done: 'Downloaded',
    doneLabel: 'Downloaded. Remove it from this device',
    confirm: 'Remove?',
    retry: 'Try again',
  },
  he: {
    download: 'הורדה',
    downloadLabel: 'הורדה להאזנה ללא אינטרנט',
    waiting: 'ממתין…',
    downloading: 'מוריד',
    cancel: 'ביטול ההורדה',
    done: 'הורד',
    doneLabel: 'הורד. הסרה מהמכשיר',
    confirm: 'להסיר?',
    retry: 'נסה שוב',
  },
};

const ICON = {
  down: 'M5 20h14v-2H5zm7-3 6-6-1.4-1.4-3.6 3.6V3h-2v10.2L7.4 9.6 6 11z',
  done: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
  retry: 'M17.65 6.35A8 8 0 1 0 19.73 14h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z',
};

const CSS = `:host{display:inline-flex}:host([hidden]){display:none}
button{appearance:none;font:inherit;font-size:.85em;color:inherit;background:transparent;cursor:pointer;
display:inline-flex;gap:.3em;align-items:center;padding:.25em .6em;border:1px solid currentColor;border-radius:999px;
opacity:.9;white-space:nowrap}
button:focus-visible{outline:2px solid var(--wa-color-focus,#36f);outline-offset:2px}
button[data-s=done]{border-color:transparent}
svg{inline-size:1.2em;block-size:1.2em;fill:currentColor}`;

/** What the app reported for each recording, shared by every button on the page. */
const state = new Map<string, AudioDownload>();
const subscribers = new Set<() => void>();
let listening = false;

function listen(): void {
  if (listening || !nativeAudioHost()) return;
  listening = true;
  window.addEventListener('tltfamily', (e) => {
    const d = (e as CustomEvent<FromShell>).detail;
    if (d?.type !== 'audio.downloads') return;
    state.clear();
    for (const i of d.items) state.set(i.id, i);
    for (const f of subscribers) f();
  });
  nativeAudioHost()?.post({ type: 'audio.query' });
}

/** Downloads are offered here: inside the app, with native audio, and the parent allows them. */
export function downloadsAllowed(): boolean {
  const g = nativeAudioHost();
  const s = g?.settings as { downloads?: unknown } | undefined;
  return s?.downloads === true;
}

export class TltDownload extends HTMLElement {
  #track: Track | null = null;
  #core: PlayerCore | null = null;
  #off: AbortController | null = null;
  #confirm: ReturnType<typeof setTimeout> | undefined;
  #button: HTMLButtonElement | null = null;
  #paint = () => this.#render();

  get track(): Track | null {
    return this.#track;
  }

  set track(t: Track | null) {
    this.#track = t;
    this.#render();
  }

  get core(): PlayerCore | null {
    return this.#core;
  }

  /** Follows the core's track from now on. */
  set core(c: PlayerCore | null) {
    this.#off?.abort();
    this.#core = c;
    this.#off = null;
    if (c) {
      this.#off = new AbortController();
      c.addEventListener('track', (e) => (this.track = (e as CustomEvent<Track>).detail), { signal: this.#off.signal });
    }
    this.track = c?.track ?? null;
  }

  connectedCallback(): void {
    this.hidden = true;
    if (!downloadsAllowed()) {
      // The app can inject TLTFamily late (contract §3.1, the `attached` event): look again then.
      if (!globalThis.window?.TLTFamily) {
        addEventListener('tltfamily', () => this.isConnected && this.connectedCallback(), { once: true });
      }
      return;
    }
    if (!this.shadowRoot) {
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${CSS}</style><button part="button" type="button"></button>`;
      this.#button = root.querySelector('button');
      this.#button!.addEventListener('click', () => this.#click());
    }
    subscribers.add(this.#paint);
    listen();
    this.#render();
  }

  disconnectedCallback(): void {
    subscribers.delete(this.#paint);
    clearTimeout(this.#confirm);
    // A button that comes back (the player moved or remounted) asks again before removing.
    this.#confirm = undefined;
    this.#render();
  }

  #click(): void {
    const t = this.#track;
    const g = nativeAudioHost();
    if (!t || !g) return;
    const s = state.get(t.id)?.status;
    if (s === 'done') {
      if (this.#confirm === undefined) {
        this.#confirm = setTimeout(() => {
          this.#confirm = undefined;
          this.#render();
        }, 4000);
        this.#render();
        return;
      }
      clearTimeout(this.#confirm);
      this.#confirm = undefined;
      g.post({ type: 'audio.remove', id: t.id });
    } else if (s === 'queued' || s === 'downloading') {
      g.post({ type: 'audio.remove', id: t.id });
    } else {
      g.post({ type: 'audio.download', track: audioTrack(t) });
      state.set(t.id, { id: t.id, status: 'queued', progress: null });
      this.#render();
    }
  }

  #render(): void {
    const b = this.#button;
    const t = this.#track;
    if (!b || !downloadsAllowed() || !t || !t.sources.length) {
      this.hidden = true;
      return;
    }
    this.hidden = false;
    const he = document.documentElement.dataset['ui'] === 'he' || document.documentElement.lang === 'he';
    const L = T[he ? 'he' : 'en'];
    const d = state.get(t.id);
    const icon = (p: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
    let html: string;
    let label: string;
    switch (d?.status) {
      case 'done':
        html = icon(ICON.done) + (this.#confirm !== undefined ? L.confirm : L.done);
        label = this.#confirm !== undefined ? L.confirm : L.doneLabel;
        break;
      case 'queued':
        html = icon(ICON.down) + L.waiting;
        label = L.cancel;
        break;
      case 'downloading': {
        const pct = d.progress === null ? '' : ` ${Math.round(d.progress * 100)}%`;
        html = icon(ICON.down) + L.downloading + pct;
        label = L.cancel;
        break;
      }
      case 'failed':
        html = icon(ICON.retry) + L.retry;
        label = L.downloadLabel;
        break;
      default:
        html = icon(ICON.down) + L.download;
        label = L.downloadLabel;
    }
    b.dataset['s'] = d?.status ?? 'none';
    b.innerHTML = html;
    b.setAttribute('aria-label', label);
    b.title = label;
  }
}

/** Defines `<tlt-download>` once. */
export function defineTltDownload(name = 'tlt-download'): void {
  if (typeof customElements !== 'undefined' && !customElements.get(name)) customElements.define(name, TltDownload);
}

/** For tests: forget what the app reported. */
export function resetDownloadState(): void {
  state.clear();
  subscribers.clear();
  listening = false;
}
