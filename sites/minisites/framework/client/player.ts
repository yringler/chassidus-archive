/**
 * <ms-player>: the docked player of every mini-site, a shell over @tlt/ui's PlayerCore
 * (position store, speed, Media Session, fallback through `alts`, `?t=`). It survives
 * <main> swaps, plays a queue through (the visible rows of the list it was started from),
 * and has a sleep timer. On its top edge is the line of the AI notes and the printed text (`<tlt-notes>`, @tlt/ui), with
 * whatever the page puts beside it as `slot="state"` (the text page's "Reading here"). Parts: base, play, prev, next, back, fwd, title, meta, seek, time,
 * speed, sleep, link, close.
 */
import { PlayerCore, formatTime, type Track } from '@tlt/ui/player';
import { onScrub } from '@tlt/ui/scrub';
import { clock } from '../shared/format';
import { pushRecent, store, type RowLite } from './store';
import { addDay } from './prefs';
import { tr, uiLang } from './i18n';
import { defineNotes, type TltNotes } from '@tlt/ui/notes-element';

const ICON = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  prev: 'M6 6h2v12H6zm3.5 6 8.5 6V6z',
  next: 'M16 6h2v12h-2zM6 18l8.5-6L6 6z',
  back: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
  fwd: 'M12 5V1l5 5-5 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z',
  close: 'M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z',
};
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const CSS = `
:host { display: block; }
.bar { display: grid; grid-template-columns: auto 1fr auto; gap: .5rem 1rem; align-items: center;
  padding: .6rem 1rem; background: var(--wa-color-surface-raised); color: var(--wa-color-text-normal);
  border-block-start: 1px solid var(--wa-color-surface-border); box-shadow: 0 -4px 18px rgb(0 0 0 / .12);
  font-family: var(--wa-font-family-body); }
.ctl { display: flex; gap: .25rem; align-items: center; }
button { appearance: none; border: 0; background: transparent; color: inherit; cursor: pointer; border-radius: 50%;
  inline-size: 2.4rem; block-size: 2.4rem; display: grid; place-items: center; padding: 0; }
button:focus-visible, a:focus-visible { outline: 2px solid var(--wa-color-focus, #36f); outline-offset: 2px; }
button svg { inline-size: 1.4rem; block-size: 1.4rem; fill: currentColor; }
[part~="play"] { inline-size: 3rem; block-size: 3rem; background: var(--ms-play-bg, var(--wa-color-brand-fill-loud)); color: var(--ms-play-fg, var(--wa-color-brand-on-loud)); }
.info { min-inline-size: 0; display: grid; gap: .15rem; }
[part~="title"] { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
[part~="meta"] { font-size: .85em; color: var(--wa-color-text-quiet); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.seekrow { display: flex; gap: .6rem; align-items: center; }
wa-slider { flex: 1; --track-size: 4px; }
/* The page scrolls from the bar too (onScrub tells which it is). */
wa-slider::part(slider) { touch-action: pan-y; }
[part~="time"] { font-variant-numeric: tabular-nums; font-size: .85em; color: var(--wa-color-text-quiet); white-space: nowrap; }
.opts { display: flex; gap: .25rem; align-items: center; }
.opts select { font: inherit; font-size: .85em; background: var(--wa-color-surface-default); color: inherit; border: 1px solid var(--wa-color-surface-border); border-radius: var(--wa-border-radius-s, 4px); padding: .2em .3em; }
[part~="link"] { color: var(--wa-color-text-link); font-size: .9em; }
[hidden] { display: none !important; }
.strip { grid-column: 1 / -1; order: -2; display: flex; align-items: center; margin: -.6rem -1rem 0; border-block-end: 1px solid var(--wa-color-surface-border); }
.strip:has(tlt-notes[data-empty]):not(:has(::slotted(*))) { border: 0; }
tlt-notes { flex: 1 1 8rem; min-inline-size: 0; }
tlt-notes[data-empty] { display: none; }
::slotted([slot="state"]) { flex: 1 1 auto; min-block-size: 2.75rem; display: flex; align-items: center; justify-content: center; gap: .25rem .75rem; padding: .2rem .75rem; font-size: .9em; }
::slotted([slot="state"][hidden]) { display: none; }
/* A phone: the title and the seek bar have the whole width, then every control on one line. */
@media (max-width: 40rem) {
  .bar { grid-template-columns: auto minmax(0, 1fr); gap: .25rem .25rem; padding: .5rem .75rem; }
  .strip { margin: -.5rem -.75rem 0; }
  .info { grid-column: 1 / -1; order: -1; }
  .ctl { gap: 0; } .ctl button { inline-size: 2.1rem; } .ctl [part~="play"] { inline-size: 2.75rem; block-size: 2.75rem; }
  .opts { justify-content: flex-end; min-inline-size: 0; } .opts [part~="sleep"] { min-inline-size: 0; flex: 0 1 4.5rem; }
}
`;

export class MsPlayer extends HTMLElement {
  core!: PlayerCore;
  queue: RowLite[] = [];
  pos = -1;
  private sleepTimer: ReturnType<typeof setTimeout> | undefined;
  private stopAtEnd = false;
  /** The clip being played: at `e` it pauses, and the player is free again. */
  private clip: { id: string; s: number; e: number } | null = null;
  private dragging = false;
  private $ = <T extends Element>(sel: string) => this.shadowRoot?.querySelector(sel) as T;

  connectedCallback(): void {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS}</style>
<div class="bar" part="base" role="region">
  <div class="strip"><tlt-notes></tlt-notes><slot name="state"></slot></div>
  <div class="ctl">
    <button part="prev" data-a="prev">${svg(ICON.prev)}</button>
    <button part="back" data-a="back">${svg(ICON.back)}</button>
    <button part="play" data-a="play">${svg(ICON.play)}</button>
    <button part="fwd" data-a="fwd">${svg(ICON.fwd)}</button>
    <button part="next" data-a="next">${svg(ICON.next)}</button>
  </div>
  <div class="info">
    <span part="title" dir="auto"></span>
    <span part="meta"></span>
    <div class="seekrow"><wa-slider part="seek" min="0" max="1" step="1" value="0"></wa-slider><span part="time">0:00</span></div>
    <a part="link" target="_blank" rel="noopener" hidden></a>
  </div>
  <div class="opts">
    <select part="speed" data-a="speed">${[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => `<option value="${r}">${r}×</option>`).join('')}</select>
    <select part="sleep" data-a="sleep"><option value="0"></option><option value="15">15</option><option value="30">30</option><option value="60">60</option><option value="end"></option></select>
    <button part="close" data-a="close">${svg(ICON.close)}</button>
  </div>
</div><audio preload="none"></audio>`;
    // Inside the family app the download button goes before the speed menu (@tlt/ui player/app.ts).
    this.core = new PlayerCore(root.querySelector('audio') as HTMLAudioElement, {
      store,
      downloadBefore: root.querySelector('[part~="speed"]'),
    });
    const c = this.core;
    c.addEventListener('state', () => this.paint());
    c.addEventListener('time', (e) => {
      const d = (e as CustomEvent<{ time: number; duration: number }>).detail;
      // Moved out of the clip by hand: play on as usual.
      if (this.clip && (d.time < this.clip.s - 2 || d.time > this.clip.e + 2)) this.setClip(null);
      if (this.clip && d.time >= this.clip.e) {
        c.pause();
        this.setClip(null);
      }
      const s = this.$<HTMLElement & { value: number; max: number }>('wa-slider');
      if (!this.dragging && s) {
        s.max = Math.max(1, Math.floor(d.duration));
        s.value = Math.floor(d.time);
      }
      this.$<HTMLElement>('[part~="time"]').textContent = `${formatTime(d.time)} / ${d.duration ? formatTime(d.duration) : clock(this.queue[this.pos]?.d)}`;
      this.notes.update();
    });
    c.addEventListener('next', (e) => {
      e.preventDefault();
      addDay();
      this.dispatchEvent(new CustomEvent('ms-heard', { bubbles: true, detail: this.queue[this.pos]?.id ?? null }));
      if (this.stopAtEnd) {
        this.stopAtEnd = false;
        return;
      }
      this.go(this.pos + 1, true);
    });
    c.addEventListener('prev', (e) => {
      e.preventDefault();
      this.go(this.pos - 1, true);
    });
    c.addEventListener('fail', () => this.paint());
    c.addEventListener('speed', () => this.paint());
    root.addEventListener('click', (e) => {
      const a = (e.target as Element).closest('[data-a]')?.getAttribute('data-a');
      if (a === 'play') this.press();
      else if (a === 'back') c.back();
      else if (a === 'fwd') c.forward();
      else if (a === 'next') this.go(this.pos + 1, true);
      else if (a === 'prev') (c.time > 5 ? c.seek(0) : this.go(this.pos - 1, true));
      else if (a === 'close') {
        c.pause();
        this.hidden = true;
        this.notes.update();
      }
    });
    root.addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.dataset['a'] === 'speed') c.speed = Number(t.value);
      if (t.dataset['a'] === 'sleep') this.sleep(t.value);
    });
    const slider = this.$<HTMLElement & { value: number }>('wa-slider');
    onScrub(
      slider,
      (s) => (this.dragging = s !== null),
      (s) => {
        this.dragging = false;
        c.seek(s);
      },
    );
    document.addEventListener('ms-lang', () => this.labels());
    this.labels();
  }

  private labels(): void {
    const set = (sel: string, k: Parameters<typeof tr>[0]) => this.$<HTMLElement>(sel)?.setAttribute('aria-label', tr(k));
    set('[part~="prev"]', 'prev');
    set('[part~="next"]', 'next');
    set('[part~="back"]', 'back15');
    set('[part~="fwd"]', 'fwd30');
    set('[part~="close"]', 'close');
    set('[part~="speed"]', 'speed');
    set('[part~="sleep"]', 'sleep');
    set('wa-slider', 'progress');
    set('[part~="base"]', 'play');
    const sl = this.$<HTMLSelectElement>('[part~="sleep"]');
    if (sl.options[0]) sl.options[0].textContent = `${tr('sleep')}: ${tr('sleepOff')}`;
    for (const o of Array.from(sl.options).slice(1, 4)) o.textContent = `${o.value} ${tr('minutes')}`;
    if (sl.options[4]) sl.options[4].textContent = tr('endOfTrack');
    this.$<HTMLElement>('[part~="link"]').textContent = tr('listenAtSource');
    this.paint();
  }

  private sleep(v: string): void {
    clearTimeout(this.sleepTimer);
    this.stopAtEnd = v === 'end';
    const m = Number(v);
    if (m > 0) this.sleepTimer = setTimeout(() => this.core.pause(), m * 60000);
  }

  /** Plays `queue[i]` (a list of visible rows) and keeps the rest for play-through. */
  playQueue(queue: RowLite[], i: number, opts: { start?: number; autoplay?: boolean } = {}): void {
    this.queue = queue;
    this.go(i, opts.autoplay ?? true, opts.start);
  }

  /** Plays `row` from `s` and stops at `e` (`data-ms-end`); on the row already loaded, seeks. */
  playClip(row: RowLite, s: number, e: number): void {
    if (this.currentId === row.id) {
      this.setClip(null);
      this.hidden = false;
      this.core.seek(s);
      void this.core.play();
    } else this.playQueue([row], 0, { start: s, autoplay: true });
    this.setClip({ id: row.id, s, e });
  }

  /** Tells the page which clip is on (`ms-clip`, null when none). */
  private setClip(clip: { id: string; s: number; e: number } | null): void {
    if (clip === this.clip) return;
    this.clip = clip;
    this.dispatchEvent(new CustomEvent('ms-clip', { bubbles: true, detail: clip }));
  }

  private go(i: number, autoplay: boolean, start?: number): void {
    const r = this.queue[i];
    if (!r) return;
    this.setClip(null);
    this.pos = i;
    this.hidden = false;
    const sp = r.s ? (uiLang() === 'he' ? (r.s[0] ?? r.s[1]) : (r.s[1] ?? r.s[0])) : null;
    const track: Track = {
      id: r.id,
      title: r.t,
      ...(sp ? { artist: sp } : {}),
      sources: [...(r.p ? [r.p] : []), ...r.a].map((x) => ({ url: x.u, mime: x.m })),
      link: r.k ? { url: r.k } : null,
      duration: r.d,
      next: this.queue[i + 1] ? { id: (this.queue[i + 1] as RowLite).id } : null,
      prev: this.queue[i - 1] ? { id: (this.queue[i - 1] as RowLite).id } : null,
    };
    this.core.load(track, start !== undefined ? { start, autoplay } : { autoplay });
    pushRecent({ ...r, page: location.pathname });
    this.paint();
    this.dispatchEvent(new CustomEvent('ms-track', { bubbles: true, detail: r.id }));
  }

  get notes(): TltNotes {
    return this.$<TltNotes>('tlt-notes');
  }
  /** The class loaded, as its row had it. */
  get row(): RowLite | null {
    return this.queue[this.pos] ?? null;
  }
  /** Playing, or about to. */
  get on(): boolean {
    return this.core.state === 'playing' || this.core.state === 'loading';
  }
  /** The visitor's own press of play or pause, which the "AI notes" setting may answer; the next class of a list is not one. */
  press(): void {
    const plays = this.core.audio.paused;
    void this.core.toggle();
    if (plays) this.notes.played();
  }

  get currentId(): string | null {
    return this.core?.track?.id ?? null;
  }

  private paint(): void {
    if (!this.shadowRoot || !this.core) return;
    const c = this.core;
    const r = this.queue[this.pos];
    const playing = this.on;
    const pb = this.$<HTMLElement>('[part~="play"]');
    pb.innerHTML = svg(playing ? ICON.pause : ICON.play);
    pb.setAttribute('aria-label', tr(playing ? 'pause' : 'play'));
    this.$<HTMLElement>('[part~="title"]').textContent = r?.t ?? '';
    const sp = r?.s ? (uiLang() === 'he' ? (r.s[0] ?? r.s[1]) : (r.s[1] ?? r.s[0])) : null;
    const n = this.queue.length > 1 ? `${this.pos + 1} / ${this.queue.length}` : '';
    // Data strings each in their own isolate, so a Hebrew name can't reorder the separators.
    const meta = this.$<HTMLElement>('[part~="meta"]');
    meta.replaceChildren();
    const add = (text: string, auto: boolean) => {
      if (meta.childNodes.length) meta.append(' · ');
      const b = document.createElement('bdi');
      if (auto) b.dir = 'auto';
      b.textContent = text;
      meta.append(b);
    };
    if (sp) add(sp, true);
    if (n) add(n, false);
    const link = this.$<HTMLAnchorElement>('[part~="link"]');
    const failed = c.state === 'error';
    link.hidden = !(failed && r?.k);
    if (r?.k) link.href = r.k;
    this.$<HTMLElement>('wa-slider').hidden = failed;
    this.$<HTMLButtonElement>('[part~="next"]').disabled = !this.queue[this.pos + 1];
    this.$<HTMLSelectElement>('[part~="speed"]').value = String(c.speed || 1);
    this.notes.update();
  }
}

export function definePlayer(): void {
  defineNotes();
  if (!customElements.get('ms-player')) customElements.define('ms-player', MsPlayer);
}
