/**
 * inside.js: on /search, the three best moments inside classes, and a link to all of them in explore, which has the whole
 * search (docs/transcript-features.md#search). `[data-inside]` holds explore's folder of class notes; the page has it only
 * in a build with notes. The index and the texts are read from there, a file at a time.
 */
import { NotesSearch, entriesOf, type EntryHit } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';
import { MOMENT_KIND, NOTES_WORDS as W, notice, type Words } from '@tlt/ui/notes';
import { NOTES_EVENT, notesMode, SETTING_WORDS } from '@tlt/ui/notes-setting';
import { dur, h, tr } from './util';

const BEST = 3;

export async function init(root: ParentNode): Promise<void> {
  const box = root.querySelector<HTMLElement>('[data-inside]');
  if (!box) return;
  const base = box.dataset['inside']!;
  const b = box.dataset['build'] ?? '';
  const file = async <T>(name: string): Promise<T> => {
    const r = await fetch(`${base}${name}?b=${b}`);
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<T>;
  };
  const search = new NotesSearch((f) => file(`search/${f}`), box.dataset['near']);
  // The search page's own script draws the box and the lists; this one stands between names and recordings.
  await import('./search').then((m) => m.page(root));
  const off = root.querySelector<HTMLElement>('[data-ai-off]');
  root.querySelector('.tlt-ents')?.after(box, ...(off ? [off] : []));
  const input = root.querySelector<HTMLInputElement>('[data-search-page] input[type=search]');
  if (!input) return;

  let seq = 0;
  const w = (x: Words): string => tr(x[0], x[1]);
  const run = async (): Promise<void> => {
    const mine = ++seq;
    const q = input.value.trim();
    // Switched off: say so in place of the results, and fetch nothing.
    const isOff = notesMode() === 'off';
    if (off) off.hidden = !q;
    const found = q && !isOff ? await search.find(q).catch(() => null) : null;
    if (mine !== seq) return;
    box.hidden = !found?.total;
    if (!found?.total) return;
    const best = await Promise.all(found.classes.slice(0, BEST).map(async (c): Promise<HTMLElement | null> => {
      const n = await file<RecordingNotes>(`${encodeURIComponent(c.id)}.json`).catch(() => null);
      const hit: EntryHit = c.hits[0]!;
      const e = n && entriesOf(n)[hit.i];
      if (!e) return null;
      const s = Math.floor(e.s);
      const kind = e.kind === 'ask' ? MOMENT_KIND.question : e.kind === 'part' || e.kind === 'class' ? null : MOMENT_KIND[e.kind];
      return h('li', null, h('a', { href: `/r/${encodeURIComponent(c.id)}?t=${s}` }, h('bdi', { dir: 'ltr' }, dur(s)), ' ', h('span', { dir: 'auto' }, tr(e.title[0] ?? e.title[1] ?? '', e.title[1] ?? e.title[0] ?? ''))),
        kind ? h('small', null, ` ${w(kind)}`) : null);
    }));
    if (mine !== seq) return;
    box.replaceChildren(
      h('h2', null, tr('Inside classes', 'בתוך השיעורים')),
      h('p', { class: 'cn-by' }, w(notice().short), ' ', h('a', { href: '/about#ai-notes' }, w(W.about)), ' · ', h('button', { type: 'button', class: 'cn-go', 'data-tlt-ai-go': 'off' }, w(SETTING_WORDS.turnOff))),
      ...(found.partial ? [h('p', null, tr('No place has all the words. These have the most of them.', 'אין קטע שיש בו כל המילים. באלה יש רוב המילים.'))] : []),
      h('ul', { class: 'recs' }, ...best.filter((x) => x !== null)),
      h('p', null, h('a', { href: `${new URL('/search', base).href}?q=${encodeURIComponent(q)}` },
        tr(`All ${found.total.toLocaleString()} moments in ${found.classes.length.toLocaleString()} classes, in Explore`, `כל ${found.total.toLocaleString()} הקטעים ב־${found.classes.length.toLocaleString()} שיעורים, בסייר`))),
    );
    void import('./ai').then((m) => m.wire());
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), 300);
  });
  document.addEventListener(NOTES_EVENT, () => {
    if (box.isConnected) void run();
  });
  void run();
}
