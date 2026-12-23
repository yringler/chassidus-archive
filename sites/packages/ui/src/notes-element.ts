/**
 * <tlt-notes>: the AI notes of the class that plays, the same on every site with a docked player (docs/ai-notes-ux.md).
 *
 * Two things, drawn from one `NotesHost` (the site's adapter to its player):
 * - the line: the element itself, put by the site at the top edge of its player. It names the part being heard; a tap opens
 *   or hides the panel. At its end, a link to the printed text when the class can be followed in it. With neither, nothing.
 * - the panel: a `<tlt-notes-panel>` on `<body>` (a fixed box cannot live in a player that is moved by a transform).
 *   Beside the page on a desk, a sheet on a phone, always ending above the player.
 *
 * Rules: nothing opens, moves or takes focus unless the visitor touched something; only the words of the line and the mark of
 * the part being heard change by themselves, unannounced. The notice is always there and has no close button.
 * The site calls `update()` when the class, the time, the language or the player's height changes, and `played()` when the
 * visitor pressed play.
 */
import type { NoteMoment, NoteSection, RecordingNotes, TextPair } from '@tlt/data/types';
import type { LangPolicy, UiLang } from './lang';
import { groupOutline, MOMENT_KIND, NOTES_WORDS as W, notice, onlyIn, partsOf, placeMoments, sectionAt, type Words } from './notes';
import { NOTES_EVENT, notesMode, notesSettingHtml, SETTING_WORDS as S, setNotesMode, wireNotesSetting } from './notes-setting';

/** What opened the panel. `link`: the address; `row`: a button on the page; `line`: the player; `auto`: the setting. */
export type OpenedBy = 'link' | 'row' | 'line' | 'auto';

export interface NotesHost {
  policy: Pick<LangPolicy, 'cookie'>;
  lang(): UiLang;
  /** The recording in the player, or null when the player is not shown. */
  current(): string | null;
  time(): number;
  /** The number of parts when the recording has notes (0 is notes without an outline); null when it has none. Known at once. */
  has(id: string): number | null;
  load(id: string): Promise<RecordingNotes | null>;
  title(id: string): string;
  /** Plays the recording from a second. False when this page cannot: the link to its own page is followed instead. */
  play(id: string, s: number): boolean;
  /** The recording's page, from a second when given. */
  page(id: string, s?: number): string;
  /** Where the class can be followed in the printed text now, or null (also when that page is open). */
  text(id: string): string | null;
  /** The visitor pressed the text link; call `preventDefault` to go there without a page load. */
  goText?(href: string, e: MouseEvent): void;
  about: string;
  /** `config/site.json` `report_url`. */
  report: string | null;
  /** The player's top edge, in px from the bottom of the window (0 when hidden). */
  bottom(): number;
  /** The panel now shows this recording, or none (to keep the address in step). */
  shown?(id: string | null, by: OpenedBy): void;
}

const CLOSED = 'tlt:notes-closed';
const TOKENS = `
:host { font-family: var(--wa-font-family-body, inherit); font-size: var(--wa-font-size-m, 1rem); line-height: 1.5; color: var(--wa-color-text-normal); }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
button { font: inherit; color: inherit; cursor: pointer; }
a { color: var(--wa-color-text-link); }
:is(a, button, summary, select, h2):focus-visible { outline: 2px solid var(--wa-color-focus, currentColor); outline-offset: 2px; }
.ai { flex: none; padding-inline: .3em; border: 1px solid currentColor; border-radius: 4px; font-size: .7em; font-weight: 600; line-height: 1.5; }
.vh { position: absolute; clip-path: inset(50%); inline-size: 1px; block-size: 1px; overflow: hidden; white-space: nowrap; }
`;
const LINE_CSS = `${TOKENS}
:host { display: block; }
.line { display: flex; align-items: stretch; min-block-size: 2.75rem; }
.go { flex: 1 1 auto; min-inline-size: 0; display: flex; align-items: center; gap: .5em; padding: .35em .75em; border: 0; border-radius: 0; background: none; text-align: start; font-size: .9em; }
.go:hover, .txt:hover { background: var(--wa-color-neutral-fill-quiet); }
.t { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; margin-inline-end: auto; }
.n { flex: none; margin-inline-start: auto; display: flex; align-items: center; gap: .45em; color: var(--wa-color-text-link); white-space: nowrap; }
.n::after { content: ""; inline-size: .45em; block-size: .45em; border: solid currentColor; border-width: 2px 0 0 2px; transform: translateY(25%) rotate(45deg); }
.go[aria-expanded=true] .n::after { transform: translateY(-25%) rotate(-135deg); }
.txt { flex: none; display: flex; align-items: center; gap: .4em; padding: .35em .75em; font-size: .9em; text-decoration: none; white-space: nowrap; }
.go:not([hidden]) + .txt { border-inline-start: 1px solid var(--wa-color-surface-border); }
.txt::after { content: ""; inline-size: .45em; block-size: .45em; border: solid currentColor; border-width: 2px 2px 0 0; transform: rotate(45deg); }
.txt:dir(rtl)::after { transform: rotate(-135deg); }
.s { display: none; }
@media (max-width: 40rem) { .go:not([hidden]) + .txt .l { display: none; } .go:not([hidden]) + .txt .s { display: inline; } }
/* A narrow line, or large letters: the title goes before the way in does. */
:host { container-type: inline-size; }
@container (max-width: 17em) { .go .t { display: none; } }
`;
const PANEL_CSS = `${TOKENS}
:host { position: fixed; z-index: 45; inset-block: var(--tlt-notes-top, 0px) var(--tlt-notes-bottom, 0px); inset-inline-end: 0; inline-size: min(30rem, 100vw); display: flex; flex-direction: column; overflow: hidden;
  background: var(--wa-color-surface-raised); border-inline-start: 1px solid var(--wa-color-surface-border); box-shadow: 0 0 24px rgb(0 0 0 / .18); }
header { flex: none; display: flex; align-items: center; justify-content: space-between; gap: .5rem; padding: .25rem 1rem; border-block-end: 1px solid var(--wa-color-surface-border); }
h2 { margin: 0; font-family: var(--wa-font-family-heading); font-size: 1.15em; outline: none; min-inline-size: 0; overflow-wrap: anywhere; }
.x { flex: none; inline-size: 44px; block-size: 44px; margin-inline-end: -.6rem; border: 0; border-radius: 50%; background: none; font-size: 1.1em; }
.x:hover { background: var(--wa-color-neutral-fill-quiet); }
.body { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: .75rem 1rem 1.5rem; }
p { margin: 0 0 .5rem; }
.of, .k, .foot { color: var(--wa-color-text-quiet); font-size: .875em; }
.note { margin-block-end: .75rem; padding: .5rem .75rem; background: var(--wa-color-neutral-fill-quiet); border-inline-start: 3px solid var(--wa-color-neutral-fill-loud); font-size: .875em; }
.link { padding: 0; border: 0; background: none; color: var(--wa-color-text-link); text-decoration: underline; }
.now { margin-block-end: .75rem; padding: .5rem .75rem; background: var(--wa-color-brand-fill-quiet); border-inline-start: 3px solid var(--wa-color-brand-fill-loud); }
.now p { margin: 0; }
.h { font-weight: 700; font-size: 1.1em; }
.btn { min-block-size: 44px; margin-block-end: .75rem; padding: .4em 1em; border: 1px solid var(--wa-color-brand-border-loud, currentColor); border-radius: var(--wa-border-radius-m, 6px); background: none; font-weight: 600; }
ol, ul { list-style: none; margin: 0; padding: 0; }
li { display: grid; grid-template-columns: 4.25em minmax(0, 1fr); align-items: baseline; padding-block: .5rem; border-block-start: 1px solid var(--wa-color-surface-border); }
li[aria-current] { background: var(--wa-color-brand-fill-quiet); box-shadow: inset 3px 0 0 var(--wa-color-brand-fill-loud); }
li[aria-current]:dir(rtl) { box-shadow: inset -3px 0 0 var(--wa-color-brand-fill-loud); }
.at { font-variant-numeric: tabular-nums; padding-inline-start: .4em; }
@media (pointer: coarse) { .at { padding-block: .6rem; } }
summary { display: flex; align-items: baseline; gap: .5em; cursor: pointer; list-style: none; font-weight: 600; }
summary::-webkit-details-marker { display: none; }
summary::after { content: ""; flex: none; align-self: center; margin-inline: auto .35em; inline-size: .5em; block-size: .5em; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(-45deg); }
summary:dir(rtl)::after { transform: rotate(135deg); }
details[open] > summary::after { transform: rotate(45deg); }
.g > summary { padding-block: .75rem; border-block-start: 1px solid var(--wa-color-surface-border); }
.m { margin-block-start: .5rem; }
.foot { margin-block-start: 1rem; }
select { font: inherit; max-inline-size: 100%; padding: .4em; color: inherit; background: var(--wa-color-surface-default); border: 1px solid var(--wa-color-surface-border); border-radius: 4px; }
.ui-he { display: none; }
:host(:lang(he)) .ui-he { display: inline; } :host(:lang(he)) .ui-en { display: none; }
@media (max-width: 40rem) { :host { inset-block-start: auto; inline-size: 100%; max-block-size: min(calc((100dvh - var(--tlt-notes-bottom, 0px)) * .8), 36rem); border-inline-start: 0; border-block-start: 3px solid var(--wa-color-brand-fill-loud); border-radius: 12px 12px 0 0; } }
`;

type Kid = Node | string | null | false | undefined;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | number | boolean> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v !== false) e.setAttribute(k, v === true ? '' : String(v));
  e.append(...kids.filter((x): x is Node | string => x instanceof Node || (typeof x === 'string' && x !== '')));
  return e;
}
const clock = (s: number): string => {
  const t = Math.floor(s);
  const m = Math.floor(t / 60);
  const ss = String(t % 60).padStart(2, '0');
  return m < 60 ? `${m}:${ss}` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${ss}`;
};
/** The words in the interface's language, else in the other, marked with the language they are in. */
const has = (t: TextPair | null): t is TextPair => !!t && (t[0] !== null || t[1] !== null);

const LANGS: readonly UiLang[] = ['en', 'he'];
function said(t: TextPair | null, lang: UiLang): { text: string; lang: UiLang } {
  const i = lang === 'he' ? 1 : 0;
  const own = t?.[i];
  return own ? { text: own, lang } : { text: t?.[1 - i] ?? '', lang: LANGS[1 - i] as UiLang };
}

class NotesPanel extends HTMLElement {
  readonly root = this.attachShadow({ mode: 'open' });
}

export class TltNotes extends HTMLElement {
  host: NotesHost | null = null;
  /** The recording whose notes are open. */
  shown: string | null = null;
  private readonly root = this.attachShadow({ mode: 'open' });
  private panel: NotesPanel | null = null;
  private notes: RecordingNotes | null = null;
  private back: HTMLElement | null = null;
  private last: string | null = null;
  private by: OpenedBy = 'row';
  private readonly cache = new Map<string, Promise<RecordingNotes | null>>();
  /** What the line was drawn from, so that nothing is redrawn four times a second. */
  private drawn = '';
  private lineNotes: RecordingNotes | null = null;
  private readonly go = el('button', { type: 'button', class: 'go', 'aria-expanded': 'false', hidden: true });
  private readonly txt = el('a', { class: 'txt', hidden: true });
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !this.shown || e.defaultPrevented) return;
    // Escape belongs first to an open menu, dialog or field.
    const t = e.composedPath()[0];
    if (document.querySelector('dialog[open]') || (t instanceof Element && t.matches('input, select, textarea, [aria-expanded=true]:not(.go)'))) return;
    this.close();
  };
  private readonly onMode = (): void => this.modeChanged();

  constructor() {
    super();
    this.root.append(el('style', {}, LINE_CSS), el('div', { class: 'line' }, this.go, this.txt));
    this.go.addEventListener('click', () => {
      const cur = this.host?.current();
      if (this.shown && this.shown === cur) this.close();
      else if (cur) this.open(cur, 'line');
    });
    this.txt.addEventListener('click', (e) => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) this.host?.goText?.(this.txt.href, e);
    });
  }

  connectedCallback(): void {
    document.addEventListener('keydown', this.onKey);
    document.addEventListener(NOTES_EVENT, this.onMode);
  }
  disconnectedCallback(): void {
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener(NOTES_EVENT, this.onMode);
  }

  private w(x: Words): string {
    return x[this.host?.lang() === 'he' ? 1 : 0];
  }
  private words(t: TextPair | null, tag: 'span' | 'b' = 'span'): HTMLElement | null {
    if (!has(t) || !this.host) return null;
    const x = said(t, this.host.lang());
    return el(tag, { lang: x.lang, dir: 'auto' }, x.text);
  }

  private load(id: string): Promise<RecordingNotes | null> {
    let p = this.cache.get(id);
    if (!p) {
      p = (this.host as NotesHost).load(id).catch(() => null);
      this.cache.set(id, p);
      // A failed load is tried again the next time.
      void p.then((n) => n ?? this.cache.delete(id));
    }
    return p;
  }

  /** Call when the class, the time, the language or the player's height may have changed. */
  update(): void {
    const h = this.host;
    if (!h) return;
    const cur = h.current();
    if (cur !== this.last) {
      const before = this.last;
      this.last = cur;
      this.lineNotes = null;
      this.drawn = '';
      if (cur && h.has(cur) !== null)
        void this.load(cur).then((n) => {
          if (this.last !== cur) return;
          this.lineNotes = n;
          this.update();
        });
      // An open panel goes on with the class it was showing.
      if (this.shown && this.shown === before && cur) {
        if (h.has(cur) !== null) this.show(cur, this.by, false);
        else this.close(true);
      } else if (this.shown) this.draw();
    } else if (this.panel && this.panel.lang !== h.lang()) this.draw();
    this.line(h, cur);
    this.place(h);
    this.mark(h);
  }

  private line(h: NotesHost, cur: string | null): void {
    const parts = cur ? h.has(cur) : null;
    const notes = parts !== null && notesMode() !== 'off';
    const href = cur ? h.text(cur) : null;
    const n = this.lineNotes;
    const on = n && n.outline.length > 1 ? sectionAt(n.outline, h.time()) : null;
    const open = !!cur && this.shown === cur;
    const key = [cur, notes, href, on?.s, !!n, open, h.lang(), parts].join('|');
    if (key === this.drawn) return;
    this.drawn = key;
    this.toggleAttribute('data-empty', !notes && !href);
    this.go.hidden = !notes;
    if (notes) {
      const count = parts > 1 ? this.w(partsOf(parts)) : '';
      const t = this.words(on?.title ?? n?.title ?? null) ?? el('span', {}, this.w(W.name));
      t.className = 't';
      this.go.replaceChildren(el('span', { class: 'ai', 'aria-hidden': 'true' }, 'AI'), t, el('span', { class: 'n' }, open ? this.w(W.hide) : count));
      this.go.setAttribute('aria-expanded', String(open));
      // One name for the whole line: the part being heard changes too often to be read out.
      this.go.setAttribute('aria-label', [this.w(W.name), this.w(W.ai), count].filter(Boolean).join(', '));
    }
    this.txt.hidden = !href;
    if (href) {
      this.txt.href = href;
      this.txt.replaceChildren(el('span', { class: 'l' }, this.w(W.follow)), el('span', { class: 's' }, this.w(W.followShort)));
      this.txt.setAttribute('aria-label', this.w(W.follow));
    }
  }

  /** The visitor pressed play (not: the next class of a list began). */
  played(): void {
    const cur = this.host?.current();
    let closed = false;
    try {
      closed = sessionStorage.getItem(CLOSED) === '1';
    } catch {
      /* no storage: the setting alone decides */
    }
    if (cur && notesMode() === 'open' && !closed && this.shown !== cur && this.host?.has(cur) !== null) this.open(cur, 'auto');
  }

  open(id: string, by: OpenedBy): void {
    if (this.shown === id) return;
    if (!this.shown) this.back = by === 'auto' ? null : (this.root.activeElement as HTMLElement | null) ?? (document.activeElement as HTMLElement | null);
    this.show(id, by, by !== 'auto');
  }

  private show(id: string, by: OpenedBy, focus: boolean): void {
    const h = this.host as NotesHost;
    this.shown = id;
    this.by = by;
    this.notes = null;
    if (!this.panel) {
      this.panel = document.createElement('tlt-notes-panel') as NotesPanel;
      this.panel.setAttribute('role', 'dialog');
      document.body.append(this.panel);
      document.documentElement.classList.add('tlt-notes-open');
    }
    this.draw();
    this.update();
    if (focus) this.panel.root.querySelector('h2')?.focus({ preventScroll: true });
    h.shown?.(id, by);
    void this.load(id).then((n) => {
      if (this.shown !== id) return;
      this.notes = n;
      this.draw(n ? 'ready' : 'fail');
      this.mark(h);
    });
  }

  /** `quiet`: closed because the next class has no notes, which says nothing about what the visitor wants. */
  close(quiet = false): void {
    if (!this.panel) return;
    const inside = document.activeElement === this.panel;
    this.panel.remove();
    this.panel = null;
    this.shown = null;
    this.notes = null;
    document.documentElement.classList.remove('tlt-notes-open');
    if (!quiet)
      try {
        sessionStorage.setItem(CLOSED, '1');
      } catch {
        /* best effort */
      }
    this.drawn = '';
    this.update();
    if (inside && this.back?.isConnected) this.back.focus({ preventScroll: true });
    this.back = null;
    this.host?.shown?.(null, this.by);
  }

  private modeChanged(): void {
    if (notesMode() !== 'off')
      try {
        sessionStorage.removeItem(CLOSED);
      } catch {
        /* best effort */
      }
    this.drawn = '';
    if (this.shown) this.draw(this.notes ? 'ready' : 'wait');
    this.update();
  }

  private place(h: NotesHost): void {
    this.panel?.style.setProperty('--tlt-notes-bottom', `${h.bottom()}px`);
  }

  private mark(h: NotesHost): void {
    if (!this.panel) return;
    const n = this.notes;
    const on = n && this.shown === h.current() ? sectionAt(n.outline, h.time()) : null;
    for (const li of this.panel.root.querySelectorAll<HTMLElement>('li[data-s]')) {
      const is = !!on && li.dataset['s'] === String(on.s);
      if (is !== li.hasAttribute('aria-current')) is ? li.setAttribute('aria-current', 'true') : li.removeAttribute('aria-current');
    }
    const now = this.panel.root.querySelector<HTMLElement>('.now');
    if (now && now.dataset['now'] !== String(on?.s)) {
      now.dataset['now'] = String(on?.s);
      now.hidden = !on;
      now.replaceChildren(...(on ? [el('p', {}, el('span', { class: 'k' }, `${this.w(W.now)} `), this.words(on.title, 'b')), el('p', {}, this.words(on.gist))] : []));
    }
  }

  private draw(state: 'wait' | 'ready' | 'fail' = this.notes ? 'ready' : 'wait'): void {
    const h = this.host;
    const p = this.panel;
    const id = this.shown;
    if (!h || !p || !id) return;
    const lang = h.lang();
    p.lang = lang;
    p.dir = lang === 'he' ? 'rtl' : 'ltr';
    p.setAttribute('aria-label', this.w(W.name));
    let head = p.root.querySelector('header');
    if (!head) {
      p.root.append(el('style', {}, PANEL_CSS));
      head = el('header', {}, el('h2', { tabindex: -1 }), el('button', { type: 'button', class: 'x' }, '✕'));
      head.querySelector('button')?.addEventListener('click', () => this.close());
      p.root.append(head, el('div', { class: 'body' }));
    }
    (head.querySelector('h2') as HTMLElement).textContent = this.w(W.name);
    (head.querySelector('button') as HTMLElement).setAttribute('aria-label', this.w(W.close));
    const body = p.root.querySelector('.body') as HTMLElement;
    const page = el('a', { href: h.page(id) }, this.w(W.page));
    const n = this.notes;
    if (notesMode() === 'off' && this.by !== 'link') {
      const on = el('button', { type: 'button', class: 'link' }, this.w(S.turnOn));
      on.addEventListener('click', () => setNotesMode('line', h.policy));
      body.replaceChildren(el('p', { role: 'status' }, `${this.w(S.isOff)} `, on));
      return;
    }
    if (state !== 'ready' || !n) {
      body.replaceChildren(el('p', { class: 'of', dir: 'auto' }, h.title(id)), el('p', {}, this.w(state === 'fail' ? W.fail : W.loading), ' ', state === 'fail' && page));
      return;
    }
    const ai = notice(n);
    const only = onlyIn(n);
    const off = el('button', { type: 'button', class: 'link' }, this.w(S.turnOff));
    off.addEventListener('click', () => {
      this.by = 'row';
      setNotesMode('off', h.policy);
    });
    const brief = this.by === 'line' || this.by === 'auto';
    const about = el('a', { href: h.about }, this.w(W.about));
    const said = el('p', { class: 'note', role: 'note' }, ...(brief ? [this.w(ai.short)] : [el('strong', {}, this.w(ai.lead)), ' ', this.w(ai.full)]), only && ` ${this.w(only)}`, ' ', about, ' · ', off);
    const play = el('button', { type: 'button', class: 'btn' }, this.w(W.playThis));
    play.addEventListener('click', () => {
      if (!h.play(id, 0)) location.href = h.page(id);
    });
    const groups = groupOutline(n);
    const { inside, loose } = placeMoments(n);
    const list = (l: NoteSection[]): HTMLElement => el('ol', {}, ...l.map((o) => this.section(id, o, inside.get(o) ?? [])));
    const set = document.createElement('p');
    set.className = 'foot';
    set.innerHTML = notesSettingHtml();
    wireNotesSetting(set, h.policy, () => h.lang());
    body.replaceChildren(
      el('p', { class: 'of', dir: 'auto' }, h.title(id)),
      said,
      h.current() !== id ? play : '',
      el('div', { class: 'now', hidden: true }),
      ...(has(n.title) ? [el('p', { class: 'h' }, this.words(n.title))] : []),
      ...(has(n.line) ? [el('p', {}, this.words(n.line))] : []),
      ...(n.outline.length
        ? groups.map((g) => (g.head ? el('details', { class: 'g' }, el('summary', {}, this.w(g.head)), list(g.list)) : list(g.list)))
        : [el('ul', {}, ...loose.map((m) => this.moment(id, m)))]),
      el('p', { class: 'foot' }, page, ...(h.report ? [' · ', el('a', { href: h.report.replace('{id}', encodeURIComponent(id)), target: '_blank', rel: 'noopener' }, this.w(W.wrong))] : [])),
      set,
    );
    this.mark(h);
  }

  private at(id: string, s: number): HTMLElement {
    const h = this.host as NotesHost;
    const a = el('a', { class: 'at', href: h.page(id, s) }, el('span', { class: 'vh' }, `${this.w(W.playFrom)} `), el('bdi', { dir: 'ltr' }, clock(s)));
    a.addEventListener('click', (e) => {
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && h.play(id, s)) e.preventDefault();
    });
    return a;
  }

  private section(id: string, o: NoteSection, ms: NoteMoment[]): HTMLElement {
    const t = this.words(o.title) ?? '';
    return el('li', { 'data-s': o.s }, this.at(id, o.s),
      has(o.gist) || ms.length
        ? el('details', {}, el('summary', {}, t), has(o.gist) && el('p', {}, this.words(o.gist)), ms.length > 0 && el('ul', { class: 'm' }, ...ms.map((m) => this.moment(id, m))))
        : t);
  }

  private moment(id: string, m: NoteMoment): HTMLElement {
    const line = (k: Words, t: TextPair | null): HTMLElement | null => (has(t) ? el('p', {}, el('span', { class: 'k' }, `${this.w(k)} `), this.words(t)) : null);
    return el('li', {}, this.at(id, m.s), el('div', {},
      el('p', {}, el('span', { class: 'k' }, `${this.w(MOMENT_KIND[m.kind])} `), this.words(m.title, 'b')),
      has(m.gist) && el('p', {}, this.words(m.gist)), line(W.answer, m.answer), line(m.kind === 'mashal' ? W.nimshal : W.teaches, m.teaches)));
  }
}

export function defineNotes(): void {
  if (!customElements.get('tlt-notes-panel')) customElements.define('tlt-notes-panel', NotesPanel);
  if (!customElements.get('tlt-notes')) customElements.define('tlt-notes', TltNotes);
}
