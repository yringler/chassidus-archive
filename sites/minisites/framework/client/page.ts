/**
 * Behaviour of the page inside <main>, run on load and after every <main> swap:
 * chips and the title filter, heard marks and course progress, "continue listening",
 * the today page, the current-row highlight.
 */
import { downloadLink, renderRow } from '../shared/row';
import { toDom } from '../shared/vnode';
import { STRINGS, type StringKey } from '../shared/i18n';
import { heroId } from '../shared/today';
import type { RowData } from '../shared/row';
import { normalize } from '@tlt/data-client';
import { NOTES_WORDS } from '@tlt/ui/notes';
import { NOTES_EVENT, notesMode } from '@tlt/ui/notes-setting';
import { recent, store, type RowLite } from './store';
import { tr } from './i18n';
import { initPrefs, langChip, pick, updateProgress } from './prefs';
import { biNode, inRange, initCountdowns, initIO, initMarks, initNext, initTables, updateCounters } from './hooks';

const LABELS = {
  play: [...STRINGS.play] as [string, string],
  source: [...STRINGS.source] as [string, string],
  listenAtSource: [...STRINGS.listenAtSource] as [string, string],
  details: [...STRINGS.details] as [string, string],
  download: [...STRINGS.download] as [string, string],
  lang: { he: [...STRINGS.he] as [string, string], yi: [...STRINGS.yi] as [string, string], en: [...STRINGS.en] as [string, string] },
};

const MP3 = 'audio/mpeg';
const HEB = /[\u0590-\u05ff]/;

/** A row's playable data, read back from its markup (see renderRow). */
export function rowLite(li: Element): RowLite | null {
  const id = li.getAttribute('data-id');
  if (!id) return null;
  let au: { p?: { u: string; m?: string }; a?: { u: string; m?: string }[] } = {};
  try {
    au = JSON.parse(li.getAttribute('data-row') ?? '{}') as typeof au;
  } catch {
    /* link-only */
  }
  const full = (x: { u: string; m?: string }) => ({ u: x.u, m: x.m ?? MP3 });
  const sp = li.querySelector('.ms-row-sp');
  let s: RowLite['s'] = null;
  if (sp) {
    const he = sp.querySelector('.ui-he')?.textContent ?? null;
    const en = sp.querySelector('.ui-en')?.textContent ?? null;
    const one = he === null && en === null ? sp.textContent : null;
    s = one !== null ? (HEB.test(one) ? [one, null] : [null, one]) : [he, en];
  } else {
    // A list that is all one speaker's says the name once (build/context.ts list, `oneSpeaker`).
    const by = li.closest('[data-by]')?.getAttribute('data-by');
    if (by) s = JSON.parse(by) as RowLite['s'];
  }
  const d = Number(li.getAttribute('data-d'));
  const n = li.getAttribute('data-n');
  const f = li.getAttribute('data-f');
  return {
    id,
    t: li.querySelector('.ms-row-t')?.textContent ?? '',
    s,
    d: Number.isFinite(d) && d > 0 ? d : null,
    p: au.p ? full(au.p) : null,
    a: (au.a ?? []).map(full),
    k: li.querySelector<HTMLAnchorElement>('.ms-row-src, .ms-play-link')?.getAttribute('href') ?? null,
    ...(n === null ? {} : { n: Number(n) }),
    ...(f ? { f } : {}),
  };
}

/** Adds the Download link to every row marked `data-dl` that has none yet (see renderRow). */
export function addDownloadLinks(root: ParentNode): void {
  for (const li of Array.from(root.querySelectorAll('.ms-row[data-dl]'))) {
    const links = li.querySelector('.ms-row-links');
    if (!links || links.querySelector('.ms-row-dl')) continue;
    const url = rowLite(li)?.p?.u;
    if (!url) continue;
    const a = toDom(downloadLink(url, LABELS), document);
    if (a) links.insertBefore(a, links.querySelector('.ms-row-more'));
  }
}

/** framework.css puts a row's links under its title at this width. */
const NARROW = matchMedia('(max-width: 40rem)');

/**
 * Adds the "AI notes" button to every row that has them (`data-n`) and "Follow in the text" to every row that can be followed
 * (`data-f`); main.ts acts on both. On a phone the button ends the line of the length and the language, where there is room
 * for it, and on a desk it is the first of the links: called again when the width changes, it moves.
 */
export function addNotesLinks(root: ParentNode): void {
  for (const li of Array.from(root.querySelectorAll('.ms-row:is([data-n], [data-f])'))) {
    const links = li.querySelector('.ms-row-links');
    const id = encodeURIComponent(li.getAttribute('data-id') ?? '');
    if (!links) continue;
    const text = li.getAttribute('data-f');
    if (text && !links.querySelector('.ms-row-txt')) {
      const a = document.createElement('a');
      a.className = 'ms-row-txt';
      a.href = `${text}?with=${id}`;
      a.append(biNode(NOTES_WORDS.follow));
      links.prepend(a);
    }
    if (!li.hasAttribute('data-n')) continue;
    let a = li.querySelector<HTMLAnchorElement>('.ms-row-in');
    if (!a) {
      a = document.createElement('a');
      a.className = 'ms-row-in';
      a.href = `?class=${id}`;
      a.setAttribute('data-ai-part', '');
      a.append(biNode(NOTES_WORDS.name));
    }
    const meta = NARROW.matches ? li.querySelector('.ms-row-meta') : null;
    if (a.parentElement === (meta ?? links)) continue;
    if (meta) meta.append(a);
    else links.prepend(a);
  }
}
NARROW.addEventListener('change', () => addNotesLinks(document));

export function markHeard(root: ParentNode): void {
  updateProgress();
  addDownloadLinks(root);
  addNotesLinks(root);
  for (const li of Array.from(root.querySelectorAll('.ms-row[data-id]'))) {
    li.classList.toggle('is-heard', store.isDone(li.getAttribute('data-id') ?? ''));
  }
  // Course blocks (count or hours, over every page's ids) and id-group blocks.
  updateCounters(root);
}

/** After a row is marked heard by hand or by the player: every view of the heard set. */
export function refreshHeard(): void {
  const m = document.querySelector('main');
  if (!m) return;
  markHeard(m);
  void initNext(m);
}

export function markCurrent(id: string | null): void {
  for (const li of Array.from(document.querySelectorAll('.ms-row.is-current'))) li.classList.remove('is-current');
  if (id) for (const li of Array.from(document.querySelectorAll(`.ms-row[data-id="${CSS.escape(id)}"]`))) li.classList.add('is-current');
}

// --- filters ---------------------------------------------------------------

interface FilterState { l: string; sp: string; d: string; q: string; n: boolean }
const filtered = (st: FilterState): boolean => !!(st.l || st.sp || st.d || st.q || st.n);

async function loadShard(box: HTMLElement): Promise<void> {
  const url = box.getAttribute('data-ms-shard');
  if (!url || box.dataset['loaded']) return;
  box.dataset['loaded'] = '1';
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const rows = (await res.json()) as RowData[];
    let ul = box.querySelector('[data-ms-list]');
    if (!ul) return;
    if (box.querySelectorAll('[data-ms-list]').length > 1 || box.querySelector('.ms-group, .ms-sub')) {
      // A grouped page (section, piece …): the filtered view of every page is one flat list.
      const flat = document.createElement('ul');
      flat.className = 'ms-list';
      flat.setAttribute('data-ms-list', '');
      for (const c of Array.from(box.children)) if (!c.classList.contains('ms-listbar')) c.remove();
      box.append(flat);
      ul = flat;
    }
    const frag = document.createDocumentFragment();
    for (const r of rows) {
      const n = toDom(renderRow(r, LABELS), document);
      if (n) frag.appendChild(n);
    }
    ul.replaceChildren(frag);
    document.querySelector('[data-ms-pager]')?.setAttribute('hidden', '');
    markHeard(box);
  } catch {
    delete box.dataset['loaded'];
  }
}

function apply(main: HTMLElement, st: FilterState): void {
  const q = st.q ? normalize(st.q) : '';
  const words = q.split(' ').filter(Boolean);
  const boxes = Array.from(main.querySelectorAll<HTMLElement>('[data-ms-filterable]'));
  for (const box of main.matches('[data-ms-filterable]') ? [main, ...boxes] : boxes) {
    for (const li of Array.from(box.querySelectorAll<HTMLElement>('.ms-row'))) {
      let ok = (!st.l || li.dataset['l'] === st.l) && (!st.sp || li.dataset['sp'] === st.sp) && inRange(li.dataset['d'], st.d) && (!st.n || li.dataset['n'] !== undefined);
      if (ok && words.length) {
        const t = normalize(li.querySelector('.ms-row-t')?.textContent ?? '');
        ok = words.every((w) => t.includes(w));
      }
      li.hidden = !ok;
    }
    // Two choices may have nothing in common (Yiddish, with AI notes): say so, rather than show an empty page.
    const none = filtered(st) && !!box.querySelector('.ms-row') && !box.querySelector('.ms-row:not([hidden])');
    let say = box.querySelector<HTMLElement>(':scope > [data-ms-nomatch]');
    if (none && !say) {
      say = document.createElement('p');
      say.className = 'ms-missing';
      say.setAttribute('data-ms-nomatch', '');
      say.setAttribute('role', 'status');
      say.append(biNode('noMatch'));
      box.append(say);
    } else if (!none) say?.remove();
    pick(box);
    for (const g of Array.from(box.querySelectorAll<HTMLElement>('.ms-group, .ms-sub, .ms-card, .ms-listwrap, section'))) {
      const rows = g.querySelectorAll('.ms-row');
      if (!rows.length) continue;
      g.hidden = !Array.from(rows).some((r) => !(r as HTMLElement).hidden);
      // A filter opens the groups that hold its matches.
      if (g instanceof HTMLDetailsElement && !g.hidden && filtered(st)) g.open = true;
    }
  }
}

/**
 * "With AI notes 23" on a list whose page prints no such chip (modules/util.ts langChips does, where a page has languages to
 * choose from): 10 or more have notes, and some have none. Not on a numbered page, where it would count one page of the list.
 */
export function addNotesChip(main: HTMLElement): void {
  if (main.querySelector('[data-ms-with], [data-ms-pager]')) return;
  const all = main.querySelector('[data-ms-filterable]') ? '[data-ms-filterable] .ms-row' : '.ms-row';
  const rows = Array.from(main.querySelectorAll<HTMLElement>(all));
  const n = rows.filter((r) => r.dataset['n'] !== undefined).length;
  if (n < 10 || n === rows.length) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ms-chip';
  b.setAttribute('data-ms-with', '');
  b.setAttribute('data-ai-part', '');
  b.setAttribute('aria-pressed', 'false');
  const c = document.createElement('span');
  c.className = 'ms-n';
  c.textContent = String(n);
  b.append(biNode('withNotes'), ' ', c);
  const langs = main.querySelector('[data-ms-chips="l"]');
  if (langs) {
    langs.append(b);
    return;
  }
  // The smallest box that holds every row is the list; the chip goes before it, or inside a box that is the whole page.
  let box: Element = main.querySelector('[data-ms-filterable]') ?? (rows[0] as Element);
  while (box !== main && !rows.every((r) => box.contains(r))) box = box.parentElement ?? main;
  if (!main.querySelector('[data-ms-filterable]')) box.setAttribute('data-ms-filterable', '');
  let at = box;
  if (box === main) {
    at = rows[0] as Element;
    while (at.parentElement && at.parentElement !== main) at = at.parentElement;
  }
  const bar = document.createElement('div');
  bar.className = 'ms-chips';
  bar.setAttribute('data-ms-chips', 'l');
  bar.setAttribute('data-ai-part', '');
  bar.append(b);
  at.before(bar);
}

function initFilters(main: HTMLElement): void {
  addNotesChip(main);
  const st: FilterState = { l: '', sp: '', d: '', q: '', n: false };
  const run = async () => {
    if (filtered(st)) for (const b of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-shard]'))) await loadShard(b);
    apply(main, st);
  };
  // Bound once: initToday runs this again after it fills its boxes, for what they brought.
  for (const g of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-chips]:not([data-ms-bound])'))) {
    const key = g.dataset['msChips'] as 'l' | 'sp' | 'd';
    if (key !== 'l' && key !== 'sp' && key !== 'd') continue;
    g.setAttribute('data-ms-bound', '');
    g.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('.ms-chip');
      if (!b) return;
      // "With AI notes" is beside the languages and goes with any of them (modules/util.ts notesChip).
      if (b.hasAttribute('data-ms-with')) {
        st.n = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(st.n));
        void run();
        return;
      }
      for (const x of Array.from(g.querySelectorAll('.ms-chip:not([data-ms-with])'))) x.setAttribute('aria-pressed', String(x === b));
      st[key] = b.dataset['v'] ?? '';
      if (key === 'l') langChip.set(st.l);
      void run();
    });
    // The language chip choice carries over between pages (when this page offers it).
    const saved = key === 'l' ? langChip.get() : null;
    const chip = saved ? g.querySelector<HTMLButtonElement>(`.ms-chip[data-v="${CSS.escape(saved)}"]`) : null;
    if (chip) {
      for (const x of Array.from(g.querySelectorAll('.ms-chip:not([data-ms-with])'))) x.setAttribute('aria-pressed', String(x === chip));
      st.l = saved as string;
    }
  }
  if (st.l) void run();
  // Notes switched off: the chip is hidden, and what it hid comes back.
  const off = (): void => {
    if (!main.isConnected) document.removeEventListener(NOTES_EVENT, off);
    else if (notesMode() === 'off' && st.n) main.querySelector<HTMLElement>('[data-ms-with][aria-pressed="true"]')?.click();
  };
  document.addEventListener(NOTES_EVENT, off);
  const input = main.querySelector<HTMLInputElement>('[data-ms-textfilter]:not([data-ms-bound])');
  if (input) {
    input.setAttribute('data-ms-bound', '');
    let t: ReturnType<typeof setTimeout> | undefined;
    input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        st.q = input.value.trim();
        void run();
      }, 150);
    });
  }
}

// --- continue listening -------------------------------------------------------

function initContinue(main: HTMLElement): void {
  const box = main.querySelector<HTMLElement>('[data-ms-continue]');
  if (!box) return;
  const items = recent().filter((r) => !store.isDone(r.id)).slice(0, 3);
  if (!items.length) return;
  const ul = box.querySelector('[data-ms-list]');
  if (!ul) return;
  const archive = document.documentElement.getAttribute('data-archive') ?? '/';
  const frag = document.createDocumentFragment();
  for (const r of items) {
    const n = toDom(renderRow({ ...r, sp: null, l: null, r: `${archive}r/${encodeURIComponent(r.id)}`, x: [`${STRINGS.continueListening[0]}`, `${STRINGS.continueListening[1]}`] }, LABELS), document);
    if (n) frag.appendChild(n);
  }
  ul.replaceChildren(frag);
  box.hidden = false;
}

// --- today ----------------------------------------------------------------------

/** Local civil date, rolling to the next day at 18:00 (the Worker's approximation of sunset). */
export function localDay(now = new Date()): string {
  const d = new Date(now.getTime());
  if (d.getHours() >= 18) d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

interface TodayJson { from: string; p: string[]; p_il?: string[] }

/** The day page the visitor is on (today.json, read once per url and page load). */
const todayJson = new Map<string, Promise<TodayJson>>();
const dayPages = new Map<string, Promise<Document>>();

/**
 * The day pages of the day before, the day itself and the day after, from today.json's schedule
 * (the Worker's: one page per civil day from `from`; Israel's `p_il` for a visitor whose clock is
 * on Israel time). Yesterday and tomorrow are null outside the schedule.
 */
function schedule(t: TodayJson, day: string): { prev: string | null; target: string; next: string | null } {
  const i = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${t.from}T00:00:00Z`)) / 86400000);
  const il = Array.isArray(t.p_il) && /^Asia\/(Jerusalem|Tel_Aviv)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
  const at = (j: number): string | null => (j < 0 ? null : ((il ? t.p_il?.[j] : undefined) ?? t.p[j] ?? null));
  const target = at(i);
  if (!target) throw new Error('out of range');
  return { prev: at(i - 1), target, next: at(i + 1) };
}

/** A string in both interface languages (the toggle switches them by CSS, as server-built text). */
function biText(k: StringKey): DocumentFragment {
  const f = document.createDocumentFragment();
  const en = document.createElement('span');
  en.className = 'ui-en';
  en.textContent = STRINGS[k][0];
  const he = document.createElement('span');
  he.className = 'ui-he';
  he.lang = 'he';
  he.dir = 'rtl';
  he.textContent = STRINGS[k][1];
  f.append(en, he);
  return f;
}

/** An aria-label in the current language that main.ts relabel() switches with the toggle. */
function biLabel(el: Element, k: StringKey): void {
  el.setAttribute('data-en-label', STRINGS[k][0]);
  el.setAttribute('data-he-label', STRINGS[k][1]);
  el.setAttribute('aria-label', tr(k));
}

function fetchOnce<T>(cache: Map<string, Promise<T>>, url: string, read: (r: Response) => Promise<T>): Promise<T> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return read(r);
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** An outline entry marked as today's: aria-current and a "Today" badge (once). */
function markOutlineLink(a: Element, kind: 'date' | 'true'): void {
  a.setAttribute('aria-current', kind);
  if (a.querySelector('.ms-today-badge')) return;
  const b = document.createElement('span');
  b.className = 'ms-today-badge';
  b.appendChild(biText('today'));
  a.appendChild(b);
}

/**
 * Outline links that hold today's portion: the `[data-ms-at]` links of the imported cards name
 * the list page (and anchor) where today's rows sit; the outline entry whose path is that page's
 * path, or the longest that leads to it (a page 2 under the entry's path), is marked.
 */
function markAt(main: HTMLElement, box: HTMLElement): void {
  const links = Array.from(main.querySelectorAll<HTMLAnchorElement>('.ms-outline-list a[href]'));
  for (const at of Array.from(box.querySelectorAll<HTMLAnchorElement>('a[data-ms-at]'))) {
    const want = new URL(at.href, location.href).pathname;
    let best: HTMLAnchorElement | null = null;
    let len = 0;
    for (const a of links) {
      const p = new URL(a.href, location.href).pathname;
      if ((want === p || (p.endsWith('/') && want.startsWith(p))) && p.length > len) {
        best = a;
        len = p.length;
      }
    }
    if (best) markOutlineLink(best, 'true');
  }
}

/** The day page's header as a date line (its h1 becomes a paragraph: the box is not the page). */
function dateLine(doc: Document): HTMLElement | null {
  const head = doc.querySelector('[data-ms-today-content] .ms-pagehead');
  if (!head) return null;
  const out = document.createElement('div');
  out.className = 'ms-today-date';
  for (const c of Array.from(head.children)) {
    if (c.tagName === 'H1') {
      const p = document.createElement('p');
      p.className = 'ms-today-day';
      p.append(...Array.from(c.childNodes).map((n) => document.importNode(n, true)));
      out.appendChild(p);
    } else out.appendChild(document.importNode(c, true));
  }
  return out;
}

/**
 * Yesterday · The whole day · Tomorrow, each at the card's anchor. Yesterday and tomorrow come
 * from today.json's schedule (the day page's own prev/next step through the pages the site
 * built, which skip or add days a given year has not: 30 Cheshvan, Adar I); a neighbour keeps
 * the date label of the day page's prev/next link only when that link is the same page.
 */
function dayLinks(doc: Document, days: { prev: string | null; target: string; next: string | null }, key: string): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'ms-today-links';
  biLabel(nav, 'today');
  const label = (cls: string, href: string): Element | null => {
    const a = doc.querySelector<HTMLAnchorElement>(`nav.ms-prevnext a.${cls}`);
    return a && a.getAttribute('href') === href ? a.querySelector('.ms-pn-l') : null;
  };
  const add = (href: string, k: StringKey, date: Element | null, cls: string) => {
    const a = document.createElement('a');
    a.href = `${href}#card-${key}`;
    a.className = cls;
    const s = document.createElement('span');
    s.className = 'ms-pn-k';
    s.appendChild(biText(k));
    a.appendChild(s);
    if (date) {
      const d = document.createElement('span');
      d.className = 'ms-pn-l';
      d.append(...Array.from(date.childNodes).map((n) => document.importNode(n, true)));
      a.append(' ', d);
    }
    nav.appendChild(a);
  };
  if (days.prev) add(days.prev, 'yesterday', label('ms-prev', days.prev), 'ms-prev');
  add(days.target, 'wholeDay', null, 'ms-whole');
  if (days.next) add(days.next, 'tomorrow', label('ms-next', days.next), 'ms-next');
  return nav;
}

/** The ids inside an imported card, renamed so none repeats one of the page's own (shared/today). */
function renameIds(card: Element): void {
  for (const el of Array.from(card.querySelectorAll('[id]'))) el.id = heroId(el.id);
}

/** Open one language group of a card: the remembered language chip's, else the first. */
function openGroup(card: Element): void {
  const groups = Array.from(card.querySelectorAll<HTMLElement>('.ms-sub[data-l-group]'));
  if (!groups.length) return;
  const saved = langChip.get();
  const g = (saved ? groups.find((x) => x.getAttribute('data-l-group') === saved) : undefined) ?? groups[0];
  const d = g?.querySelector<HTMLDetailsElement>(':scope > details');
  if (d) d.open = true;
}

/** A box with `data-ms-today-card`: today's cards for one cycle, each its own Play-all queue. */
function fillCards(box: HTMLElement, doc: Document, days: { prev: string | null; target: string; next: string | null }, keys: string[]): boolean {
  const found = keys.map((k) => doc.getElementById(`card-${k}`)).filter((x): x is HTMLElement => x !== null);
  if (!found.length) return false;
  const frag = document.createDocumentFragment();
  const date = dateLine(doc);
  if (date) frag.appendChild(date);
  for (const card of found) {
    const wrap = document.createElement('div');
    wrap.className = 'ms-today-card';
    wrap.setAttribute('data-ms-queue', '');
    wrap.setAttribute('data-ms-filterable', '');
    const mine = document.importNode(card, true);
    renameIds(mine);
    openGroup(mine);
    if (mine.querySelector('.ms-row:not(.ms-row-linkonly)')) {
      // Under the card's heading, label and list link: the card's own Play all.
      const bar = document.createElement('div');
      bar.className = 'ms-listbar';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ms-btn ms-playall';
      b.setAttribute('data-ms-playall', '');
      b.appendChild(biText('playAll'));
      bar.appendChild(b);
      const heads = Array.from(mine.children).filter((c) => c.matches('h2, .ms-card-sub, .ms-card-at'));
      const last = heads[heads.length - 1];
      if (last) last.after(bar);
      else mine.prepend(bar);
    }
    wrap.appendChild(mine);
    frag.appendChild(wrap);
  }
  frag.appendChild(dayLinks(doc, days, keys[0] as string));
  box.replaceChildren(frag);
  return true;
}

async function fillToday(main: HTMLElement, box: HTMLElement, day: string): Promise<boolean> {
  const wait = box.querySelector<HTMLElement>('.ms-today-wait');
  if (wait) wait.hidden = false;
  try {
    const t = await fetchOnce(todayJson, box.getAttribute('data-ms-today') as string, (r) => r.json() as Promise<TodayJson>);
    const days = schedule(t, day);
    const target = days.target;
    const doc = await fetchOnce(dayPages, target, async (r) => new DOMParser().parseFromString(await r.text(), 'text/html'));
    const keys = (box.getAttribute('data-ms-today-card') ?? '').split(' ').filter(Boolean);
    if (keys.length) {
      if (!fillCards(box, doc, days, keys)) {
        // The day has none of this cycle's cards: keep the fallback link, say so.
        box.querySelector('.ms-today-wait')?.remove();
        const p = document.createElement('p');
        p.className = 'ms-missing';
        p.appendChild(biText('notScheduled'));
        box.prepend(p);
        return false;
      }
      markAt(main, box);
    } else {
      const content = doc.querySelector('[data-ms-today-content]');
      if (!content) throw new Error('no content');
      const mine = document.importNode(content, true);
      // The day page's h1 becomes a paragraph: the box is not the page (one h1 per page).
      for (const h of Array.from(mine.querySelectorAll('h1'))) {
        const p = document.createElement('p');
        p.className = 'ms-today-day';
        p.append(...Array.from(h.childNodes));
        h.replaceWith(p);
      }
      box.replaceChildren(mine);
      const a = document.createElement('p');
      const link = document.createElement('a');
      link.href = target;
      link.appendChild(biText('openToday'));
      a.appendChild(link);
      box.appendChild(a);
    }
    markHeard(box);
    initPrefs(box);
    initCountdowns(box, day);
    return true;
  } catch {
    box.querySelector('.ms-today-wait')?.remove();
    return false;
  }
}

/** Every today box on the page (`data-ms-today`; `data-ms-today-card` for one cycle's cards). */
async function initToday(main: HTMLElement): Promise<void> {
  const boxes = Array.from(main.querySelectorAll<HTMLElement>('[data-ms-today]'));
  if (!boxes.length) return;
  const day = localDay();
  const filled = await Promise.all(boxes.map((b) => fillToday(main, b, day)));
  if (filled.some(Boolean)) initFilters(main);
}

let hashBound = false;
/** C2: open the groups around the URL's target; "Expand all"; today's grid cell. */
function initSections(main: HTMLElement): void {
  const reveal = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    let el = id ? document.getElementById(id) : null;
    const t = el;
    for (; el; el = el.parentElement) if (el instanceof HTMLDetailsElement) el.open = true;
    t?.scrollIntoView();
  };
  if (location.hash) reveal();
  if (!hashBound) addEventListener('hashchange', reveal);
  hashBound = true;
  const groups = () => Array.from(main.querySelectorAll<HTMLDetailsElement>('details[data-sec]'));
  for (const b of Array.from(main.querySelectorAll<HTMLButtonElement>('[data-sec-all]'))) {
    const sync = () => b.setAttribute('aria-pressed', String(groups().every((g) => g.open)));
    b.hidden = false;
    sync();
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-pressed') !== 'true';
      for (const g of groups()) g.open = open;
      sync();
    });
  }
  // Today (html[data-cal], [data-month] from site.json `local_date`): the grid cell and the
  // outline entries of today's month and day.
  const cal = document.documentElement.getAttribute('data-cal');
  const month = document.documentElement.getAttribute('data-month');
  if (cal) main.querySelector(`[data-grid] li[data-d="${cal}"]`)?.setAttribute('aria-current', 'date');
  for (const [lvl, k] of [['month', month], ['day', cal]] as const) {
    if (!k) continue;
    const a = main.querySelector(`.ms-outline-list[data-level="${lvl}"] > li[data-k="${CSS.escape(k)}"] > a`);
    if (a) markOutlineLink(a, 'date');
  }
}

export function initPage(main: HTMLElement, currentId: string | null): void {
  initSections(main);
  initFilters(main);
  initPrefs(main);
  initContinue(main);
  initMarks(main, refreshHeard);
  markHeard(main);
  void initNext(main);
  initIO(main);
  initTables(main);
  initCountdowns(main, localDay());
  markCurrent(currentId);
  void initToday(main);
}
