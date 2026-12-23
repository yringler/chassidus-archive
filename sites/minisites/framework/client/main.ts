/**
 * The mini-site framework's browser entry (/_shared/ms.<hash>.js): Web Awesome, the
 * player, the <main>-swap router, the language and scheme toggles, page behaviours.
 */
import './wa';
import { setUiLang, type LangPolicy } from '@tlt/ui/lang';
import { timeFromUrl } from '@tlt/ui/player';
import { definePlayer, type MsPlayer } from './player';
import { initPage, markCurrent, refreshHeard, rowLite } from './page';
import { markLive } from './live';
import { pickRandom, randomHref, shuffleRuns } from './hooks';
import { setScheme, slug, type RowLite } from './store';
import { uiLang } from './i18n';
import type { FollowIndex } from '../shared/follow';

definePlayer();
const html = document.documentElement;
const player = document.querySelector('ms-player') as MsPlayer;
const base = `/${slug}/`;

// --- language and scheme -------------------------------------------------------

function policy(): LangPolicy | null {
  try {
    return JSON.parse(document.querySelector('meta[name="tlt-ui"]')?.getAttribute('content') ?? 'null') as LangPolicy;
  } catch {
    return null;
  }
}

function relabel(): void {
  const he = uiLang() === 'he';
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-he-label]'))) {
    if (!el.dataset['enLabel']) el.dataset['enLabel'] = el.getAttribute('aria-label') ?? '';
    el.setAttribute('aria-label', he ? (el.dataset['heLabel'] ?? '') : (el.dataset['enLabel'] ?? ''));
  }
  for (const el of Array.from(document.querySelectorAll<HTMLInputElement>('[data-he-placeholder]'))) {
    if (!el.dataset['enPlaceholder']) el.dataset['enPlaceholder'] = el.placeholder;
    el.placeholder = he ? (el.dataset['hePlaceholder'] ?? '') : (el.dataset['enPlaceholder'] ?? '');
  }
  const m = document.querySelector('main');
  const t = he ? m?.dataset['titleHe'] : m?.dataset['titleEn'];
  if (t) document.title = t;
  document.dispatchEvent(new Event('ms-lang'));
}

document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (t.closest('[data-ms-lang]')) {
    const p = policy();
    const next = uiLang() === 'he' ? 'en' : 'he';
    if (p) setUiLang(next, p);
    const u = new URL(location.href);
    if (p && u.searchParams.has(p.query_param)) {
      u.searchParams.delete(p.query_param);
      history.replaceState(history.state, '', u);
    }
    relabel();
  } else if (t.closest('[data-ms-scheme]')) {
    const dark = !html.classList.contains('wa-dark');
    html.classList.toggle('wa-dark', dark);
    html.classList.toggle('wa-light', !dark);
    setScheme(dark ? 'dark' : 'light');
  }
});

// --- playing ------------------------------------------------------------------

/** Visible playable rows in the queue scope of an element, in order. Rows in a `[data-ms-aside]` (the other teachers of a day) play only from inside it. */
function queueOf(el: Element): Element[] {
  const scope = el.closest('[data-ms-queue]') ?? el.closest('.ms-listwrap') ?? el.closest('[data-ms-list]') ?? document.querySelector('main');
  if (!scope) return [];
  return Array.from(scope.querySelectorAll<HTMLElement>('.ms-row:not(.ms-row-linkonly)')).filter((r) => !r.hidden && !r.closest('[hidden]') && (r.closest('[data-ms-aside]')?.contains(el) ?? true));
}

function start(rows: Element[], i: number, opts: { start?: number; autoplay?: boolean } = {}): void {
  const q = rows.map(rowLite).filter((x): x is RowLite => x !== null);
  if (!q.length) return;
  player.playQueue(q, Math.max(0, Math.min(i, q.length - 1)), opts);
}

document.addEventListener('click', (e) => {
  const t = e.target as Element;
  const play = t.closest('button.ms-play');
  if (play) {
    const li = play.closest('.ms-row');
    if (!li) return;
    if (player.currentId === li.getAttribute('data-id')) {
      void player.core.toggle();
      return;
    }
    const q = queueOf(li);
    start(q, q.indexOf(li));
    return;
  }
  // A chapter of a recording (`data-ms-seek="<seconds>"` with `data-ms-for="<recording id>"`): play
  // that row from there; on the row already playing, seek. The queue is the row's own list.
  const sk = t.closest<HTMLElement>('[data-ms-seek]');
  if (sk) {
    const at = Number(sk.getAttribute('data-ms-seek'));
    const li = document.getElementById(`r${sk.getAttribute('data-ms-for') ?? ''}`);
    if (!li || !li.classList.contains('ms-row') || li.classList.contains('ms-row-linkonly') || !Number.isFinite(at)) return;
    e.preventDefault();
    // `data-ms-end="<seconds>"`: a clip, which stops there.
    const end = Number(sk.getAttribute('data-ms-end') ?? NaN);
    const row = Number.isFinite(end) ? rowLite(li) : null;
    if (row) {
      // The clip that is on: its link pauses it, and plays it on.
      if (sk.getAttribute('aria-current') === 'true') void player.core.toggle();
      else player.playClip(row, at, end);
      return;
    }
    if (player.currentId === li.getAttribute('data-id')) {
      player.core.seek(at);
      void player.core.play();
      return;
    }
    const q = queueOf(li);
    start(q, q.indexOf(li), { start: at, autoplay: true });
    return;
  }
  const all = t.closest('[data-ms-playall], [data-ms-shuffle]');
  if (all) {
    let q = queueOf(all);
    // Rows sharing data-ms-run (a story and its next parts) stay together, in page order.
    if (all.hasAttribute('data-ms-shuffle')) q = shuffleRuns(q);
    start(q, 0);
    return;
  }
  const go = t.closest('[data-ms-random-go]');
  const box = go?.closest('[data-ms-random]') ?? (go ? document.querySelector('[data-ms-random]') : null);
  if (go && box) {
    e.preventDefault();
    const url = box.getAttribute('data-ms-random');
    if (url) void openRandom(url, go.getAttribute('href'));
    else pickRandom(box, (rows) => start(rows, 0));
  }
});

/** `data-ms-random="<url>"`: go to a random page of the shard (else `fallback`) and start its row, or its first "Play all". */
async function openRandom(url: string, fallback: string | null): Promise<void> {
  const pick = await randomHref(url);
  if (!pick) {
    if (fallback) location.href = fallback;
    return;
  }
  const u = new URL(pick, location.href);
  await swap(u, true);
  if (location.pathname !== u.pathname) return;
  const li = u.hash ? document.getElementById(u.hash.slice(1)) : null;
  if (li?.matches('.ms-row:not(.ms-row-linkonly)')) start([li], 0);
  else if (!li) document.querySelector<HTMLElement>('main [data-ms-playall]')?.click();
}

/** The link of the clip that is on gets `aria-current` (also on a page opened meanwhile), and `data-playing` while it is not paused. */
let clip: { id: string; s: number; e: number } | null = null;
function markClip(): void {
  for (const a of Array.from(document.querySelectorAll('[data-ms-end]'))) {
    const on = clip !== null && a.getAttribute('data-ms-for') === clip.id && Number(a.getAttribute('data-ms-seek')) === clip.s && Number(a.getAttribute('data-ms-end')) === clip.e;
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
    a.toggleAttribute('data-playing', on && (player.core.state === 'playing' || player.core.state === 'loading'));
  }
}
player.addEventListener('ms-clip', (e) => {
  clip = (e as CustomEvent<typeof clip>).detail;
  markClip();
});

player.core.addEventListener('state', markClip);

// --- printing -------------------------------------------------------------------

// A `[data-ms-print]` page is printed whole: its closed sections open for the printer and close again after.
let folded: HTMLDetailsElement[] = [];
addEventListener('beforeprint', () => {
  folded = Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-ms-print] details:not([open])'));
  for (const d of folded) d.open = true;
});
addEventListener('afterprint', () => {
  for (const d of folded) d.open = false;
  folded = [];
});
document.addEventListener('click', (e) => {
  if ((e.target as Element).closest('[data-ms-print-go]')) print();
});

player.addEventListener('ms-track', (e) => markCurrent((e as CustomEvent<string>).detail));
player.addEventListener('ms-track', () => setTimeout(() => refreshHeard(), 0));
// A recording played to its end (also the last of a queue): refresh counters and next-up.
player.addEventListener('ms-heard', () => setTimeout(() => refreshHeard(), 0));

// --- "What's inside" ------------------------------------------------------------

player.core.addEventListener('time', (e) => markLive(document, player.currentId, (e as CustomEvent<{ time: number }>).detail.time));

/** The recording whose panel the address names (`?class=<id>`). */
const classOf = (u: URL): string | null => u.searchParams.get('class');
let shown: string | null = null;

/** Opens or closes the panel to match the address. */
async function syncInside(): Promise<void> {
  const id = classOf(new URL(location.href));
  if (id === shown) return;
  shown = id;
  const m = await import('./inside');
  if (id !== shown) return;
  if (id) await m.openInside(id, document.getElementById(`r${id}`), () => showInside(null));
  else m.closeInside();
}

function showInside(id: string | null): void {
  const u = new URL(location.href);
  if (id) u.searchParams.set('class', id);
  else u.searchParams.delete('class');
  // Opening is a step Back undoes; from one class to the next, and closing, are not.
  if (id && !shown) history.pushState({ ms: 1 }, '', u);
  else history.replaceState(history.state, '', u);
  void syncInside();
}

document.addEventListener('click', (e) => {
  const li = (e.target as Element).closest('.ms-row-in')?.closest('.ms-row');
  if (!li || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  showInside(li.getAttribute('data-id'));
});

// --- follow along with the text ---------------------------------------------------
// The text page's own code is a chunk of its own; the player's link asks an index which page a recording is on.

function follow(m: HTMLElement): void {
  const box = m.querySelector<HTMLElement>('[data-ms-follow]');
  if (box) void import('./follow').then((x) => x.initFollow(box, player));
  player.offerText();
}
let index: Promise<FollowIndex | null> | null = null;
player.addEventListener('ms-track', () => {
  const url = html.dataset['follow'];
  if (!url) return;
  index ??= fetch(url).then((r) => (r.ok ? (r.json() as Promise<FollowIndex>) : null)).catch(() => null);
  void index.then((x) => player.offerText(x));
});
player.addEventListener('ms-text', (e) => void swap(new URL((e as CustomEvent<string>).detail, location.href), true));

// --- router: swap <main>, keep the player ---------------------------------------

function internal(a: HTMLAnchorElement, e: MouseEvent): URL | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  if (a.target || a.hasAttribute('download')) return null;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !u.pathname.startsWith(base)) return null;
  if (u.pathname.includes('/_/')) return null;
  if (u.pathname === location.pathname && u.search === location.search && u.hash) return null;
  return u;
}

/** The address without the open panel: when only that changes, the page stays. */
function pageOf(u: URL): string {
  const x = new URL(u);
  x.searchParams.delete('class');
  return x.pathname + x.search;
}
let here = pageOf(new URL(location.href));

async function swap(u: URL, push: boolean): Promise<void> {
  let res: Response;
  try {
    res = await fetch(u.pathname + u.search, { headers: { accept: 'text/html' } });
  } catch {
    location.href = u.href;
    return;
  }
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) {
    location.href = u.href;
    return;
  }
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const next = doc.querySelector('main');
  const cur = document.querySelector('main');
  if (!next || !cur || doc.documentElement.getAttribute('data-site') !== slug) {
    location.href = u.href;
    return;
  }
  const apply = () => {
    cur.replaceWith(document.importNode(next, true));
    here = pageOf(u);
    // The header marks the current section (build/layout.ts): take the new page's nav as built.
    const nav = doc.querySelector('.ms-nav');
    if (nav) document.querySelector('.ms-nav')?.replaceWith(document.importNode(nav, true));
    if (push) history.pushState({ ms: 1 }, '', u);
    void syncInside();
    relabel();
    const m = document.querySelector('main') as HTMLElement;
    initPage(m, player.currentId);
    markClip();
    follow(m);
    if (u.hash) document.getElementById(decodeURIComponent(u.hash.slice(1)))?.scrollIntoView();
    else if (push) scrollTo(0, 0);
    m.setAttribute('tabindex', '-1');
    m.focus({ preventScroll: true });
  };
  const vt = (document as Document & { startViewTransition?: (f: () => void) => { updateCallbackDone: Promise<void> } }).startViewTransition;
  if (vt && !matchMedia('(prefers-reduced-motion: reduce)').matches) await vt.call(document, apply).updateCallbackDone;
  else apply();
}

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest('a[href]') as HTMLAnchorElement | null;
  if (!a) return;
  const u = internal(a, e);
  if (!u) return;
  e.preventDefault();
  void swap(u, true);
});
addEventListener('popstate', () => {
  const u = new URL(location.href);
  if (pageOf(u) === here) void syncInside();
  else void swap(u, false);
});

// --- first load -------------------------------------------------------------------

relabel();
initPage(document.querySelector('main') as HTMLElement, null);
follow(document.querySelector('main') as HTMLElement);
// A shared link to a row (`#r<id>?t=754`) loads that row at that time, paused.
const t = timeFromUrl();
if (location.hash.startsWith('#r')) {
  const li = document.getElementById(location.hash.slice(1));
  if (li?.classList.contains('ms-row') && !li.classList.contains('ms-row-linkonly')) {
    const q = queueOf(li);
    start(q, q.indexOf(li), t !== null ? { start: t, autoplay: false } : { autoplay: false });
  }
}
void syncInside();
