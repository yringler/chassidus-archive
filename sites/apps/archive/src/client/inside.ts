/**
 * inside.js: on /search, the three best moments inside classes, and a link to all of them in explore, which has the whole
 * search (docs/transcript-features.md#search), and the way to an answer written by AI, which explore gives (its
 * Answer.svelte). That is offered only where explore will have one. `[data-inside]` holds explore's folder of class notes; the page has it only
 * in a build with notes. The index and the texts are read from there, a file at a time.
 */
import { NotesSearch, entriesOf, type EntryHit } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';
import { MOMENT_KIND, NOTES_WORDS as W, type Words } from '@tlt/ui/notes';
import { NOTES_EVENT, notesMode } from '@tlt/ui/notes-setting';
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
  const page = await import('./search');
  page.page(root);
  const off = root.querySelector<HTMLElement>('[data-ai-off]');
  root.querySelector('.tlt-ents')?.after(box, ...(off ? [off] : []));
  const input = root.querySelector<HTMLInputElement>('[data-search-page] input[type=search]');
  if (!input) return;

  /** Whether an answer can be written now, and if the visitor is signed in. Asked once, when there is something to offer. */
  let answers: Promise<{ why: string | null; signed_in: boolean } | null> | undefined;
  const status = () =>
    (answers ??= fetch(`${box.dataset['near']}/v1/answers`, { credentials: 'include' }).then((r) => (r.ok ? r.json() : null)).catch(() => null));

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
    const none = tr('No class titles or names match.', 'אין התאמה בכותרות או בשמות.');
    page.inside(q, isOff ? none
      : !found ? `${none} ${tr('Search inside classes is not available right now.', 'החיפוש בתוך השיעורים אינו זמין כעת.')}`
      : found.total ? `${none} ${tr('These moments inside classes may help.', 'אולי הקטעים האלה, מתוך השיעורים, יעזרו.')}` : '');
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
    const all = `${new URL('/search', base).href}?q=${encodeURIComponent(q)}`;
    box.replaceChildren(
      h('h2', null, tr('Inside classes', 'בתוך השיעורים')),
      h('p', { class: 'in-by' }, w(W.titles), ' ', h('a', { href: '/about#ai-notes' }, w(W.about)), ' · ', h('button', { type: 'button', class: 'cn-go', 'data-tlt-ai-go': 'off' }, tr('Turn off AI notes', 'כיבוי סיכומי ה-AI'))),
      ...(found.meant ? [h('p', null, tr('Searched for: ', 'החיפוש היה על: '), h('bdi', { dir: 'auto' }, found.meant.q))] : []),
      ...(found.partial ? [h('p', null, tr('No place has all the words. These have the most of them.', 'אין קטע שיש בו כל המילים. באלה יש רוב המילים.'))] : []),
      h('ul', { class: 'recs' }, ...best.filter((x) => x !== null)),
      h('p', null, h('a', { href: all },
        tr(`All ${found.total.toLocaleString()} moments in ${found.classes.length.toLocaleString()} classes, in Explore`, `כל ${found.total.toLocaleString()} הקטעים ב־${found.classes.length.toLocaleString()} שיעורים, בסייר`))),
    );
    void import('./ai').then((m) => m.wire());
    const can = found.meaning && (await status());
    if (mine !== seq || !can || can.why) return;
    box.append(
      h('p', { class: 'in-ask' },
        tr('Want a written answer? AI can write one from what is said in the classes, with links to its sources.', 'רוצים תשובה כתובה? AI יכול לכתוב אותה לפי הנאמר בשיעורים, עם קישורים למקורות.'), h('br'),
        h('a', { href: `${new URL('/ask', base).href}?q=${encodeURIComponent(q)}` }, tr('Ask for an answer with AI', 'לבקש תשובה של AI')),
        can.signed_in ? null : h('small', null, ` ${tr('Free. You’ll need to sign in.', 'ללא תשלום. נדרשת התחברות.')}`)),
    );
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
