/**
 * "What's inside": the panel that opens over a list from a row that has class notes (docs/transcript-features.md). Loaded
 * the first time one is opened. It is not modal: the list and the docked player stay in use, so a class can be played from
 * a time and stopped again with the panel open. `?class=<id>` in the address is the open panel (main.ts keeps the two in
 * step), so it can be shared, and Back closes it.
 */
import type { NoteMoment, NoteSection, RecordingNotes, TextPair } from '@tlt/data/types';
import { groupOutline, MOMENT_KIND, NOTES_WORDS as W, notice, onlyIn, placeMoments, type Words } from '@tlt/ui/notes';
import { clock } from '../shared/format';
import { bi } from '../shared/row';
import { h, toDom, type Child, type VNode } from '../shared/vnode';
import { STRINGS } from '../shared/i18n';
import { tr } from './i18n';

/** The panel's styles, here and not in framework.css so that a page pays for them only when a panel opens. Beside the list on a
 *  desk, a sheet from the bottom on a phone; the docked player (z-index 50) stays above it. */
const CSS = `
.ms-in {
  position: fixed; inset-block: 0; inset-inline-end: 0; z-index: 45; inline-size: min(30rem, 100vw); box-sizing: border-box; overflow-y: auto;
  padding: 0 var(--wa-space-m) 9rem; background: var(--wa-color-surface-raised); color: var(--wa-color-text-normal);
  border-inline-start: 1px solid var(--wa-color-surface-border); box-shadow: 0 0 24px rgb(0 0 0 / .18);
}
.ms-in p { margin: 0 0 var(--wa-space-xs); }
.ms-in-head { position: sticky; inset-block-start: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding-block: var(--wa-space-s); background: inherit; }
.ms-in-head h2 { margin: 0; font-size: var(--wa-font-size-l); outline: none; }
.ms-in .ms-in-by { margin-block-end: var(--wa-space-s); padding: var(--wa-space-xs) var(--wa-space-s); background: var(--wa-color-neutral-fill-quiet); border-inline-start: 3px solid var(--wa-color-neutral-fill-loud); font-size: var(--wa-font-size-s); }
.ms-in .ms-in-of, .ms-in-k { color: var(--wa-color-text-quiet); font-size: var(--wa-font-size-s); }
.ms-in .ms-in-title { font-weight: 700; font-size: var(--wa-font-size-l); }
.ms-in :is(ol, ul) { list-style: none; margin: 0; padding: 0; }
.ms-in li { display: grid; grid-template-columns: 4.25rem minmax(0, 1fr); align-items: baseline; margin: 0; padding-block: var(--wa-space-xs); border-block-start: 1px solid var(--wa-color-surface-border); }
.ms-in li[aria-current] { background: var(--wa-color-brand-fill-quiet); box-shadow: inset 3px 0 0 var(--wa-color-brand-fill-loud); }
.ms-in-t { font-variant-numeric: tabular-nums; padding-inline-start: var(--wa-space-2xs); }
.ms-in details { border: 0; padding: 0; margin: 0; background: none; }
.ms-in summary { padding: 0; margin: 0; cursor: pointer; font-weight: 600; }
/* The arrow points at the text when closed and down when open. */
.ms-in summary { list-style: none; display: flex; justify-content: flex-start; align-items: baseline; }
.ms-in summary::-webkit-details-marker { display: none; }
.ms-in summary::after { content: ""; margin-inline: auto .35em; flex: none; align-self: center; inline-size: .5em; block-size: .5em; background: none; mask: none; border: solid currentColor; border-width: 0 2px 2px 0; rotate: none; transform: rotate(-45deg); }
.ms-in summary:dir(rtl)::after { transform: rotate(135deg); }
.ms-in details[open] > summary::after { rotate: none; transform: rotate(45deg); }
.ms-in-m { margin-block-start: var(--wa-space-xs) !important; }
.ms-in-g > summary { padding-block: var(--wa-space-s); border-block-start: 1px solid var(--wa-color-surface-border); }
.ms-in .ms-in-more { margin-block-start: var(--wa-space-m); }
@media (min-width: 70rem) { .ms-has-inside main { inline-size: calc(100% - 30rem - 2 * var(--wa-space-l)); margin-inline: var(--wa-space-l) auto; box-sizing: border-box; } }
@media (max-width: 40rem) { .ms-in { inset-block: auto 0; inline-size: 100%; max-block-size: 75dvh; border-inline-start: 0; border-block-start: 3px solid var(--wa-color-brand-fill-loud); border-radius: 12px 12px 0 0; } .ms-in .ms-in-t { padding-block: .35rem; } }
`;

const ui = (w: Words): Child[] => bi(w[0], w[1]);
const words = (t: TextPair | null): Child[] => (t ? bi(t[0], t[1]) : []);
const filled = (t: TextPair | null): t is TextPair => !!t && (t[0] !== null || t[1] !== null);

/** The panel's content. `page` is the recording's page in the archive, where a time leads when the row is not on this page. */
export function draw(n: RecordingNotes, page: string, title: string): VNode {
  const at = (s: number): VNode =>
    h('a', { class: 'ms-in-t', href: `${page}?t=${Math.floor(s)}`, 'data-ms-seek': Math.floor(s), 'data-ms-for': n.id }, h('span', { class: 'ms-vh' }, ...ui(W.playFrom), ' '), h('bdi', { dir: 'ltr' }, clock(s)));
  const moment = (m: NoteMoment): VNode =>
    h('li', {}, at(m.s), h('div', {},
      h('p', {}, h('span', { class: 'ms-in-k' }, ...ui(MOMENT_KIND[m.kind])), ' ', h('b', {}, ...words(m.title))),
      filled(m.gist) && h('p', {}, ...words(m.gist)),
      filled(m.answer) && h('p', {}, h('span', { class: 'ms-in-k' }, ...ui(W.answer)), ' ', ...words(m.answer)),
      filled(m.teaches) && h('p', {}, h('span', { class: 'ms-in-k' }, ...ui(m.kind === 'mashal' ? W.nimshal : W.teaches)), ' ', ...words(m.teaches))));
  const { inside, loose } = placeMoments(n);
  const section = (o: NoteSection): VNode => {
    const ms = inside.get(o) ?? [];
    const body = filled(o.gist) || ms.length > 0;
    return h('li', { 'data-s': o.s }, at(o.s), body
      ? h('details', {}, h('summary', {}, h('span', {}, ...words(o.title))), filled(o.gist) && h('p', {}, ...words(o.gist)), ms.length > 0 && h('ul', { class: 'ms-in-m' }, ...ms.map(moment)))
      : h('span', {}, ...words(o.title)));
  };
  const list = (l: NoteSection[]): VNode => h('ol', { class: 'ms-in-o' }, ...l.map(section));
  const groups = groupOutline(n).map((g) => (g.head ? h('details', { class: 'ms-in-g' }, h('summary', {}, h('span', {}, ...ui(g.head))), list(g.list)) : list(g.list)));
  const only = onlyIn(n);
  const ai = notice(n);
  const report = document.documentElement.getAttribute('data-report');
  return h('div', { class: 'ms-in-body', 'data-ms-live': n.id },
    h('p', { class: 'ms-in-of', dir: 'auto' }, title),
    h('p', { class: 'ms-in-by', role: 'note' }, h('strong', {}, ...ui(ai.lead)), ' ', ...ui(ai.full), only && ' ', ...(only ? ui(only) : []),
      ...(report ? [' ', h('a', { href: report.replace('{id}', encodeURIComponent(n.id)), target: '_blank', rel: 'noopener' }, ...ui(W.wrong))] : [])),
    filled(n.title) && h('p', { class: 'ms-in-title' }, ...words(n.title)),
    filled(n.line) && h('p', {}, ...words(n.line)),
    ...(n.outline.length ? groups : [h('ul', { class: 'ms-in-m' }, ...loose.map(moment))]),
    h('p', { class: 'ms-in-more' }, h('a', { href: page }, ...ui(STRINGS.insidePage))));
}

const seen = new Map<string, Promise<RecordingNotes | null>>();
function load(id: string): Promise<RecordingNotes | null> {
  const base = document.documentElement.getAttribute('data-notes');
  let p = seen.get(id);
  if (!p) {
    p = base ? fetch(`${base}${encodeURIComponent(id)}.json`).then((r) => (r.ok ? (r.json() as Promise<RecordingNotes>) : null)).catch(() => null) : Promise.resolve(null);
    // A failed load is tried again the next time.
    void p.then((n) => n ?? seen.delete(id));
    seen.set(id, p);
  }
  return p;
}

let box: HTMLElement | null = null;
let back: HTMLElement | null = null;

export function closeInside(): void {
  if (!box) return;
  const had = box.contains(document.activeElement);
  box.remove();
  box = null;
  document.documentElement.classList.remove('ms-has-inside');
  if (had && back?.isConnected) back.focus({ preventScroll: true });
}

/** Opens the panel for a recording. `row` is its row when this page has it; `close` is what the close button does. */
export async function openInside(id: string, row: Element | null, close: () => void): Promise<void> {
  closeInside();
  if (!document.getElementById('ms-in-css')) {
    const st = document.createElement('style');
    st.id = 'ms-in-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  back = row?.querySelector<HTMLElement>('.ms-row-in') ?? null;
  const el = document.createElement('aside');
  el.className = 'ms-in';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', 'ms-in-h');
  const head = toDom(h('div', { class: 'ms-in-head' }, h('h2', { id: 'ms-in-h', tabindex: -1 }, ...ui(STRINGS.inside)),
    h('button', { type: 'button', class: 'ms-tool', 'aria-label': tr('close') }, '✕')), document) as HTMLElement;
  head.querySelector('button')?.addEventListener('click', close);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  el.append(head);
  document.body.append(el);
  document.documentElement.classList.add('ms-has-inside');
  box = el;
  head.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  const n = await load(id);
  if (box !== el) return;
  const page = `${document.documentElement.getAttribute('data-archive') ?? '/'}r/${encodeURIComponent(id)}`;
  const body = toDom(n ? draw(n, page, row?.querySelector('.ms-row-t')?.textContent ?? '') : h('p', {}, ...ui(STRINGS.insideFail), ' ', h('a', { href: page }, ...ui(STRINGS.insidePage))), document);
  if (body) el.append(body);
}
