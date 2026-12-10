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

const LABELS = {
  play: [...STRINGS.play] as [string, string],
  source: [...STRINGS.source] as [string, string],
  listenAtSource: [...STRINGS.listenAtSource] as [string, string],
  details: [...STRINGS.details] as [string, string],
  download: [...STRINGS.download] as [string, string],
  lang: { he: [...STRINGS.he] as [string, string], yi: [...STRINGS.yi] as [string, string], en: [...STRINGS.en] as [string, string] },
};

export function rowLite(li: Element): RowLite | null {
  try {
    return JSON.parse(li.getAttribute('data-row') ?? 'null') as RowLite | null;
  } catch {
    return null;
  }
}

export function markHeard(root: ParentNode): void {
  for (const li of Array.from(root.querySelectorAll('.ms-row[data-id]'))) {
    li.classList.toggle('is-heard', store.isDone(li.getAttribute('data-id') ?? ''));
  }
  for (const c of Array.from(root.querySelectorAll('[data-ms-course]'))) {
    const rows = Array.from(c.querySelectorAll('.ms-row[data-id]'));
    const n = rows.filter((r) => r.classList.contains('is-heard')).length;
    const p = c.querySelector('progress');
    if (p) p.value = n;
    const t = c.querySelector('[data-ms-heard]');
    if (t) t.textContent = String(n);
  }
}

export function markCurrent(id: string | null): void {
  for (const li of Array.from(document.querySelectorAll('.ms-row.is-current'))) li.classList.remove('is-current');
  if (id) for (const li of Array.from(document.querySelectorAll(`.ms-row[data-id="${CSS.escape(id)}"]`))) li.classList.add('is-current');
}

// --- filters ---------------------------------------------------------------

interface FilterState { l: string; sp: string; q: string }

async function loadShard(box: HTMLElement): Promise<void> {
  const url = box.getAttribute('data-ms-shard');
  if (!url || box.dataset['loaded']) return;
  box.dataset['loaded'] = '1';
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const rows = (await res.json()) as RowData[];
    const ul = box.querySelector('[data-ms-list]');
    if (!ul) return;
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
      let ok = (!st.l || li.dataset['l'] === st.l) && (!st.sp || li.dataset['sp'] === st.sp);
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
    }
  }
}

function initFilters(main: HTMLElement): void {
  const st: FilterState = { l: '', sp: '', q: '' };
  const active = () => !!(st.l || st.sp || st.q);
  const run = async () => {
    if (active()) for (const b of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-shard]'))) await loadShard(b);
    apply(main, st);
  };
  for (const g of Array.from(main.querySelectorAll<HTMLElement>('[data-ms-chips]'))) {
    const key = g.dataset['msChips'] as 'l' | 'sp';
    g.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('.ms-chip');
      if (!b) return;
      for (const x of Array.from(g.querySelectorAll('.ms-chip'))) x.setAttribute('aria-pressed', String(x === b));
      st[key] = b.dataset['v'] ?? '';
      void run();
    });
  }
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
    const t = (await (await fetch(box.getAttribute('data-ms-today') as string)).json()) as { from: string; p: string[] };
    const day = localDay();
    const i = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${t.from}T00:00:00Z`)) / 86400000);
    const target = t.p[i];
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
  } catch {
    box.querySelector('.ms-today-wait')?.remove();
  }
}

export function initPage(main: HTMLElement, currentId: string | null): void {
  initFilters(main);
  initContinue(main);
  markHeard(main);
  markCurrent(currentId);
  void initToday(main);
}
