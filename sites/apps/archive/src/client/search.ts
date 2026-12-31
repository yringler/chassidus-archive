/**
 * search.js (concept-static.md, "Search"). Two modes over one Web Worker
 * (search.worker.js, which does the loading and matching):
 *
 * - `page(root)`: the /search page. Inside `[data-search-page]` it renders a search form,
 *   speaker / language / duration filters with live counts, entities first and then
 *   recordings, and "Show more". State lives in the URL (`?q=&sp=&l=&dur=`), so a result
 *   is a link. `[data-search-fallback]` (the browse links shown without JavaScript) is hidden
 *   while there is a query.
 * - `box()`: the header's `form[data-search-box]`: on typing, up to eight entity suggestions
 *   under the box (a combobox listbox); Enter without a chosen suggestion submits the form
 *   to /search as usual.
 */
import type { Answer, EntityOut, Query, RecordingOut } from './search.core';
import { DUR_LABELS, LANGS, dataBase, dur, h, isHe, pick, select, tr } from './util';

declare const __WORKER_URL__: string;

const FACET: Record<string, [string, string]> = {
  speaker: ['Speaker', 'מגיד שיעור'],
  series: ['Series', 'סדרה'],
  rebbe: ['Rebbe', 'רבי'],
  work: ['Sefer', 'ספר'],
  section: ['Section', 'פרק'],
  piece: ['Maamar / sicha', 'מאמר / שיחה'],
  chumash: ['Chumash', 'חומש'],
  parsha: ['Parsha', 'פרשה'],
  calendar: ['Day', 'יום'],
  year: ['Year of the text', 'שנת הטקסט'],
  genre: ['Genre', 'סוג'],
  topic: ['Topic', 'נושא'],
  tag: ['Tag', 'תגית'],
  person: ['Person', 'אישיות'],
};

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, (a: Answer | null) => void>();

/** `cb` gets each answer for the query (entities, then the full one), or null on an error. */
function ask(q: Omit<Query, 'id'>, cb: (a: Answer | null) => void): void {
  if (!worker) {
    worker = new Worker(__WORKER_URL__);
    worker.postMessage({ base: new URL(dataBase(), location.href).href });
    worker.onmessage = (e: MessageEvent<Answer | { id: number; error: string }>) =>
      waiting.get(e.data.id)?.('e' in e.data ? e.data : null);
  }
  waiting.clear();
  const id = ++seq;
  waiting.set(id, cb);
  worker.postMessage({ ...q, id });
}

let within: { q: string; said: string } | null = null;
let say = (): void => {};
/**
 * From inside.ts, when its search for `q` is over: what the status line says if no name or title was found; '' when
 * nothing was found inside classes either. One line for both, so that neither says "nothing" for the other.
 */
export function inside(q: string, said: string): void {
  within = { q, said };
  say();
}

const kind = (e: EntityOut) => FACET[e.f ?? e.k] ?? FACET['work']!;
const dirAuto = (s: string) => h('bdi', { dir: 'auto' }, s);

function entityItem(e: EntityOut, tag: 'li' = 'li'): HTMLLIElement {
  const main = pick(e.he, e.en);
  const other = isHe() ? e.en : e.he;
  return h(
    tag,
    null,
    h('a', { href: e.path }, dirAuto(main)),
    other && other !== main ? h('span', { class: 'alt' }, ' · ', dirAuto(other)) : null,
    h('small', null, ` ${tr(...kind(e))} · ${e.r.toLocaleString()}`),
  );
}

function recordingItem(r: RecordingOut): HTMLLIElement {
  return h(
    'li',
    { class: 'rec' },
    h('a', { href: `/r/${r.id}`, dir: 'auto', lang: r.l ?? null }, r.t || r.id),
    r.p != null ? h('small', null, ` ${tr('Part', 'חלק')} ${r.p}`) : null,
    r.sp ? h('span', { class: 'sp' }, ' · ', dirAuto(pick(...r.sp))) : null,
    r.d != null ? h('span', { class: 'dur', dir: 'ltr' }, ' · ' + dur(r.d)) : null,
  );
}

// ---------------------------------------------------------------------------
// The /search page
// ---------------------------------------------------------------------------

export function page(root: ParentNode): void {
  const host = root.querySelector<HTMLElement>('[data-search-page]');
  if (!host || host.dataset['ready']) return;
  host.dataset['ready'] = '1';
  const fallback = document.querySelector<HTMLElement>('[data-search-fallback]');
  const p = new URLSearchParams(location.search);
  const input = h('input', { type: 'search', name: 'q', value: p.get('q') ?? '', 'aria-label': tr('Search', 'חיפוש'), autocomplete: 'off' });
  const form = h('form', { action: '/search', role: 'search', class: 'tlt-search' }, input, h('button', { type: 'submit' }, tr('Search', 'חיפוש')));
  const fsp = h('span');
  const fl = h('span');
  const fd = h('span');
  const status = h('p', { role: 'status', class: 'tlt-status' });
  const ents = h('ul', { class: 'tlt-ents' });
  const recs = h('ol', { class: 'recs' });
  const more = h('button', { type: 'button', hidden: true }, tr('Show more', 'עוד תוצאות'));
  const eh = h('h2', { hidden: true }, tr('Speakers, seforim and subjects', 'מגידי שיעור, ספרים ונושאים'));
  const rh = h('h2', { hidden: true }, tr('Recordings', 'הקלטות'));
  host.replaceChildren(form, h('div', { class: 'tlt-filter' }, fsp, fl, fd), status, eh, ents, rh, recs, more);

  /** No name, title or recording was found. */
  let nothing = false;
  say = () => {
    if (nothing)
      status.textContent =
        root.querySelector('[data-inside]') && within?.q !== state.q.trim()
          ? tr('Searching inside classes…', 'מחפש בתוך השיעורים…')
          : within?.said || tr('Nothing found. Try fewer words, or another spelling.', 'לא נמצא דבר. נסו פחות מילים, או כתיב אחר.');
  };

  let n = 50;
  const state = { q: input.value, sp: p.get('sp') ?? '', l: p.get('l') ?? '', dur: p.get('dur') ?? '' };

  const run = (): void => {
    const u = new URL(location.href);
    u.search = new URLSearchParams(Object.entries(state).filter(([, v]) => v)).toString();
    history.replaceState(history.state, '', u);
    if (fallback) fallback.hidden = !!state.q.trim();
    nothing = false;
    if (!state.q.trim()) {
      for (const x of [ents, recs, fsp, fl, fd]) x.replaceChildren();
      eh.hidden = rh.hidden = more.hidden = true;
      status.textContent = '';
      return;
    }
    status.textContent = tr('Searching…', 'מחפש…');
    const q: Omit<Query, 'id'> = { q: state.q, n };
    if (state.sp) q.sp = +state.sp;
    if (state.l) q.l = state.l as Query['l'] & string;
    if (state.dur) q.dur = +state.dur;
    ask(q, (a) => {
      if (!a) return void (status.textContent = tr('Search is not available right now.', 'החיפוש אינו זמין כעת.'));
      ents.replaceChildren(...a.e.map((e) => entityItem(e)));
      eh.hidden = !a.e.length;
      if (!a.r) return;
      recs.replaceChildren(...a.r.map(recordingItem));
      rh.hidden = !a.r.length;
      more.hidden = a.r.length >= (a.total ?? 0);
      status.textContent = a.total
        ? a.total === 1
          ? tr('1 recording', 'הקלטה אחת')
          : tr(`${a.total.toLocaleString()} recordings`, `${a.total.toLocaleString()} הקלטות`)
        : '';
      nothing = !a.total && !a.e.length;
      say();
      const c = a.c!;
      const filt = (span: HTMLElement, k: 'sp' | 'l' | 'dur', label: string, all: string, opts: [string, string][]) => {
        const s = select(label, all, opts, state[k]);
        s.onchange = () => {
          state[k] = s.value;
          n = 50;
          run();
        };
        span.replaceChildren(opts.length > 1 || state[k] ? s : '');
      };
      filt(fsp, 'sp', tr('Speaker', 'מגיד שיעור'), tr('All speakers', 'כל המגידים'),
        c.sp.map(([id, he, en, k]) => [String(id), `${id ? pick(he, en) || '#' + id : tr('Speaker not listed', 'ללא שם מגיד')} (${k})`]));
      filt(fl, 'l', tr('Language', 'שפה'), tr('All languages', 'כל השפות'),
        c.l.map(([l, k]) => [l, `${tr(...LANGS[l]!)} (${k})`]));
      filt(fd, 'dur', tr('Length', 'אורך'), tr('Any length', 'כל אורך'),
        c.dur.map(([b, k]) => [String(b), `${tr(...DUR_LABELS[b]!)} (${k})`]));
    });
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.q = input.value;
      state.sp = state.l = state.dur = '';
      n = 50;
      run();
    }, 200);
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    clearTimeout(timer);
    state.q = input.value;
    run();
  };
  more.onclick = () => {
    n += 50;
    run();
  };
  run();
}

// ---------------------------------------------------------------------------
// Header box suggestions
// ---------------------------------------------------------------------------

let boxed = false;

export function box(): void {
  if (boxed) return;
  boxed = true;
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-search-box]')) {
    const input = form.querySelector<HTMLInputElement>('input[name=q]');
    if (!input) continue;
    const list = h('ul', { role: 'listbox', id: 'tlt-sugg', class: 'tlt-sugg', hidden: true, 'aria-label': tr('Suggestions', 'הצעות') });
    form.append(list);
    Object.assign(input, { autocomplete: 'off' });
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    let cur = -1;
    const items = () => [...list.children] as HTMLElement[];
    const mark = (i: number) => {
      cur = i;
      items().forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
      const sel = items()[i];
      if (sel) input.setAttribute('aria-activedescendant', sel.id);
      else input.removeAttribute('aria-activedescendant');
    };
    const close = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      mark(-1);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const q = input.value;
        if (!q.trim()) return close();
        ask({ q, ent: true }, (a) => {
          if (!a || input.value !== q) return;
          list.replaceChildren(
            ...a.e.map((e, i) => {
              const li = entityItem(e);
              li.id = `tlt-sugg-${i}`;
              li.setAttribute('role', 'option');
              li.onmousedown = (ev) => ev.preventDefault(); // keep focus so the click lands
              return li;
            }),
          );
          list.hidden = !a.e.length;
          input.setAttribute('aria-expanded', String(!list.hidden));
          mark(-1);
        });
      }, 120);
    });
    input.addEventListener('keydown', (e) => {
      const n = items().length;
      if (list.hidden || !n) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        mark(e.key === 'ArrowDown' ? (cur + 1) % n : cur <= 0 ? n - 1 : cur - 1);
      } else if (e.key === 'Escape') close();
      else if (e.key === 'Enter' && cur >= 0) {
        e.preventDefault();
        items()[cur]?.querySelector('a')?.click();
        close();
      }
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
    // Warm the worker: entities load while the reader types.
    ask({ q: '', ent: true }, () => {});
  }
}
