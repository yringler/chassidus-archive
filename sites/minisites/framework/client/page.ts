/**
 * Behaviour of the page inside <main>, run on load and after every <main> swap:
 * chips and the title filter, heard marks and course progress, "continue listening",
 * the today page, the current-row highlight.
 */
import { renderRow } from '../shared/row';
import { toDom } from '../shared/vnode';
import { STRINGS } from '../shared/i18n';
import type { RowData } from '../shared/row';
import { normalize } from '@tlt/data-client';
import { recent, store, type RowLite } from './store';
import { tr } from './i18n';
import { initPrefs, langChip, updateProgress } from './prefs';
import { inRange, initCountdowns, initIO, initMarks, initNext, initTables, updateCounters } from './hooks';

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
  }
  const d = Number(li.getAttribute('data-d'));
  return {
    id,
    t: li.querySelector('.ms-row-t')?.textContent ?? '',
    s,
    d: Number.isFinite(d) && d > 0 ? d : null,
    p: au.p ? full(au.p) : null,
    a: (au.a ?? []).map(full),
    k: li.querySelector<HTMLAnchorElement>('.ms-row-src, .ms-play-link')?.getAttribute('href') ?? null,
  };
}

export function markHeard(root: ParentNode): void {
  updateProgress();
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

interface FilterState { l: string; sp: string; d: string; q: string }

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
  for (const box of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-filterable]'))) {
    for (const li of Array.from(box.querySelectorAll<HTMLElement>('.ms-row'))) {
      let ok = (!st.l || li.dataset['l'] === st.l) && (!st.sp || li.dataset['sp'] === st.sp) && inRange(li.dataset['d'], st.d);
      if (ok && words.length) {
        const t = normalize(li.querySelector('.ms-row-t')?.textContent ?? '');
        ok = words.every((w) => t.includes(w));
      }
      li.hidden = !ok;
    }
    for (const g of Array.from(box.querySelectorAll<HTMLElement>('.ms-group, .ms-sub, .ms-card'))) {
      const rows = g.querySelectorAll('.ms-row');
      if (!rows.length) continue;
      g.hidden = !Array.from(rows).some((r) => !(r as HTMLElement).hidden);
      // A filter opens the groups that hold its matches.
      if (g instanceof HTMLDetailsElement && !g.hidden && (st.l || st.sp || st.d || q)) g.open = true;
    }
  }
}

function initFilters(main: HTMLElement): void {
  const st: FilterState = { l: '', sp: '', d: '', q: '' };
  const active = () => !!(st.l || st.sp || st.d || st.q);
  const run = async () => {
    if (active()) for (const b of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-shard]'))) await loadShard(b);
    apply(main, st);
  };
  for (const g of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-chips]'))) {
    const key = g.dataset['msChips'] as 'l' | 'sp' | 'd';
    if (key !== 'l' && key !== 'sp' && key !== 'd') continue;
    g.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('.ms-chip');
      if (!b) return;
      for (const x of Array.from(g.querySelectorAll('.ms-chip'))) x.setAttribute('aria-pressed', String(x === b));
      st[key] = b.dataset['v'] ?? '';
      if (key === 'l') langChip.set(st.l);
      void run();
    });
    // The language chip choice carries over between pages (when this page offers it).
    const saved = key === 'l' ? langChip.get() : null;
    const chip = saved ? g.querySelector<HTMLButtonElement>(`.ms-chip[data-v="${CSS.escape(saved)}"]`) : null;
    if (chip) {
      for (const x of Array.from(g.querySelectorAll('.ms-chip'))) x.setAttribute('aria-pressed', String(x === chip));
      st.l = saved as string;
    }
  }
  if (st.l) void run();
  const input = main.querySelector<HTMLInputElement>('[data-ms-textfilter]');
  if (input) {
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

async function initToday(main: HTMLElement): Promise<void> {
  const box = main.querySelector<HTMLElement>('[data-ms-today]');
  if (!box) return;
  try {
    const t = (await (await fetch(box.getAttribute('data-ms-today') as string)).json()) as { from: string; p: string[]; p_il?: string[] };
    const day = localDay();
    const i = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${t.from}T00:00:00Z`)) / 86400000);
    // Israel's schedule (today.json p_il) for a visitor whose clock is on Israel time, as the Worker does.
    const il = Array.isArray(t.p_il) && /^Asia\/(Jerusalem|Tel_Aviv)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
    const target = (il ? t.p_il?.[i] : undefined) ?? t.p[i];
    if (!target) throw new Error('out of range');
    const html = await (await fetch(target)).text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const content = doc.querySelector('[data-ms-today-content]');
    if (!content) throw new Error('no content');
    box.replaceChildren(document.importNode(content, true));
    const a = document.createElement('p');
    const link = document.createElement('a');
    link.href = target;
    link.textContent = tr('openToday');
    a.appendChild(link);
    box.appendChild(a);
    markHeard(box);
    initFilters(main);
    initPrefs(box);
    initCountdowns(box, day);
  } catch {
    box.querySelector('.ms-today-wait')?.remove();
  }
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
  const cal = document.documentElement.getAttribute('data-cal');
  if (cal) main.querySelector(`[data-grid] li[data-d="${cal}"]`)?.setAttribute('aria-current', 'date');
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
