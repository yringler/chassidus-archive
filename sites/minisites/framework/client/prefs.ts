/**
 * Per-site preferences and the small views built on them (all in localStorage, no accounts):
 * - "my teacher" (course `my_teacher: true` shows the button; section pages put his group first),
 * - listening days for the streak row (today `streak: true`),
 * - the header progress line (site.json `progress`),
 * - the language chip choice, remembered across pages.
 */
import { store, ns } from './store';
import { STRINGS } from '../shared/i18n';

function get(k: string): string | null {
  try {
    return localStorage.getItem(ns + k);
  } catch {
    return null;
  }
}
function put(k: string, v: string | null): void {
  try {
    if (v === null) localStorage.removeItem(ns + k);
    else localStorage.setItem(ns + k, v);
  } catch {
    /* best effort */
  }
}

export const langChip = { get: () => get('chip-l'), set: (v: string) => put('chip-l', v || null) };

// --- streak ------------------------------------------------------------------

function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function days(): string[] {
  try {
    const v = JSON.parse(get('days') ?? '[]') as unknown;
    return Array.isArray(v) ? (v as string[]) : [];
  } catch {
    return [];
  }
}
/** Called when a recording plays to its end. */
export function addDay(now = new Date()): void {
  const d = ymd(now);
  const l = days();
  if (!l.includes(d)) put('days', JSON.stringify([...l, d].slice(-60)));
}

function initStreak(main: HTMLElement): void {
  const box = main.querySelector<HTMLElement>('[data-ms-streak]');
  if (!box) return;
  const have = new Set(days());
  const ol = box.querySelector('ol');
  if (!ol) return;
  ol.replaceChildren();
  let run = 0;
  let counting = true;
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const on = have.has(ymd(d));
    if (counting && on) run++;
    else if (i > 0) counting = false;
    const li = document.createElement('li');
    li.className = on ? 'on' : 'off';
    li.title = d.toLocaleDateString();
    ol.prepend(li);
  }
  const t = box.querySelector('[data-ms-streak-n]');
  if (t) t.textContent = String(run);
  box.hidden = false;
}

// --- my teacher ----------------------------------------------------------------

export const teacher = { get: () => get('teacher'), set: (v: string | null) => put('teacher', v) };

/**
 * `[data-ms-pick]`: one teacher of several in front (yomi's Hayom Yom, sites/_lib/hayomyom.ts). Of the blocks
 * `[data-pick-sp]` the visitor's teacher's, else the first (`data-n`), goes in `[data-pick-on]`, the others in
 * `[data-pick-rest]`; blocks whose rows a filter hides come last.
 */
export function pick(root: ParentNode): void {
  const mine = teacher.get();
  for (const box of Array.from(root.querySelectorAll('[data-ms-pick]'))) {
    const all = Array.from(box.querySelectorAll<HTMLElement>('[data-pick-sp]')).sort((a, b) => Number(a.dataset['n']) - Number(b.dataset['n']));
    const seen = all.filter((x) => x.querySelector('.ms-row:not([hidden])'));
    const his = (x: HTMLElement) => x.dataset['pickSp'] === mine;
    const on = seen.find(his) ?? seen[0] ?? all[0];
    for (const x of all) {
      box.querySelector(x === on ? '[data-pick-on]' : '[data-pick-rest]')?.append(x);
      x.toggleAttribute('data-ms-queue', x !== on);
    }
    const none = box.querySelector<HTMLElement>('[data-pick-none]');
    if (none) none.hidden = !mine || all.some(his);
  }
}

function initTeacher(main: HTMLElement): void {
  const mine = teacher.get();
  const syncs: (() => void)[] = [];
  for (const b of Array.from(main.querySelectorAll<HTMLButtonElement>('[data-ms-myteacher]'))) {
    const id = b.getAttribute('data-ms-myteacher') ?? '';
    const sync = () => {
      const on = teacher.get() === id;
      b.setAttribute('aria-pressed', String(on));
      const k = on ? 'myTeacherOn' : 'myTeacherSet';
      const en = document.createElement('span');
      en.className = 'ui-en';
      en.textContent = STRINGS[k][0];
      const he = document.createElement('span');
      he.className = 'ui-he';
      he.lang = 'he';
      he.dir = 'rtl';
      he.textContent = STRINGS[k][1];
      b.replaceChildren(en, he);
    };
    sync();
    syncs.push(sync);
    b.onclick = () => {
      teacher.set(teacher.get() === id ? null : id);
      for (const s of syncs) s();
      pick(main);
      b.focus();
    };
  }
  if (!mine) return;
  // Section pages: his group first and open, the others closed.
  const g = main.querySelector<HTMLDetailsElement>(`.ms-group-sp[data-sp="${CSS.escape(mine)}"]`);
  if (!g?.parentElement) return;
  const first = g.parentElement.querySelector('.ms-group-sp');
  if (first && first !== g) g.parentElement.insertBefore(g, first);
  for (const o of Array.from(g.parentElement.querySelectorAll<HTMLDetailsElement>('.ms-group-sp'))) o.open = o === g;
  g.classList.add('is-mine');
}

// --- header progress ---------------------------------------------------------------

let progressIds: Promise<string[][]> | null = null;
export function updateProgress(): void {
  const box = document.querySelector<HTMLElement>('[data-ms-hprogress]');
  const url = box?.getAttribute('data-ms-hprogress');
  if (!box || !url) return;
  progressIds ??= fetch(url).then((r) => (r.ok ? (r.json() as Promise<string[][]>) : [])).catch(() => []);
  void progressIds.then((secs) => {
    if (!secs.length) return;
    const n = secs.filter((ids) => ids.some((id) => store.isDone(id))).length;
    box.style.setProperty('--p', String(n / secs.length));
    const t = box.querySelector('[data-ms-hprogress-t]');
    if (t) t.textContent = `${n} / ${secs.length}`;
    box.title = `${n} / ${secs.length}`;
    box.hidden = n === 0;
  });
}

export function initPrefs(main: HTMLElement): void {
  initStreak(main);
  initTeacher(main);
  pick(main);
  updateProgress();
}
