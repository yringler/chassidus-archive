/**
 * nav.js: audio survives navigation (concept-static.md, "Audio player"). Loaded by boot.js on
 * the first play. While a `<tlt-player>` is playing (or paused in the player bar), same-site
 * link clicks, GET form submissions and the back/forward buttons fetch the next page and swap
 * `<main>`, every `[data-swap][id]` element (breadcrumbs, the footer's "Explore this" link) and
 * `<title>`, with the History API. The playing player is first moved into a bar at the bottom
 * of the page (`#tlt-bar`, created when the page has none), so its `<audio>` is never removed
 * from the document. When nothing is playing, links are ordinary page loads.
 *
 * Talks to `<tlt-player>` (package U1) only through what its element documents: the `core`
 * property (`state`, `track.id`, `pause()`), the `data-track` JSON, the `data-autoplay`
 * attribute and the bubbling, cancelable `tlt-next` event.
 */

interface Core {
  state: string;
  track: { id: string } | null;
  pause(): void;
}
type Player = HTMLElement & { core?: Core | null };

let bar: HTMLElement;
/** Path and query of the document now shown; a popstate to the same key is a hash change. */
let here = '';
let ctrl: AbortController | null = null;

const key = (u: { pathname: string; search: string }) => u.pathname + u.search;
const state = (p: Player) => p.core?.state ?? 'idle';
const players = () => [...document.querySelectorAll<Player>('tlt-player')];
const busy = (p: Player) => state(p) === 'playing' || state(p) === 'loading';

/** The track id of a player, upgraded or not (`data-track` JSON, else the audio src). */
function trackId(p: Element): string | null {
  const c = (p as Player).core;
  if (c?.track) return c.track.id;
  try {
    return (JSON.parse(p.getAttribute('data-track') ?? '') as { id?: string }).id ?? null;
  } catch {
    return p.querySelector('audio')?.getAttribute('src') ?? null;
  }
}

/** The player to keep across a page change: one that plays, else one paused in the bar. */
function active(): Player | null {
  const ps = players();
  return ps.find(busy) ?? ps.find((p) => bar.contains(p) && state(p) === 'paused') ?? null;
}

function move(p: Element, parent: Element, before: Element | null = null): void {
  const m = (parent as Element & { moveBefore?: (n: Node, r: Node | null) => void }).moveBefore;
  if (m) m.call(parent, p, before); // keeps the media element's state (Chrome 133+)
  else parent.insertBefore(p, before); // a synchronous move: the media element keeps playing
}

function showBar(): void {
  bar.hidden = !bar.querySelector('tlt-player');
}

/** Moves the player into the bar, dropping whatever the bar held. */
function dock(p: Player | null): void {
  if (!p || bar.contains(p)) return;
  for (const old of bar.querySelectorAll('tlt-player')) old.remove();
  move(p, bar);
  showBar();
}

function swappable(u: URL): boolean {
  return (
    u.origin === location.origin &&
    !/^\/(data|assets)\//.test(u.pathname) &&
    !/\.(?!html?$)[a-z0-9]+$/i.test(u.pathname) &&
    !(key(u) === here && u.hash)
  );
}

function onClick(e: MouseEvent): void {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-no-swap')) return;
  const u = new URL(a.href);
  if (!swappable(u) || !active()) return;
  e.preventDefault();
  void go(u, true);
}

function onSubmit(e: SubmitEvent): void {
  const f = e.target as HTMLFormElement;
  if (e.defaultPrevented || f.method.toLowerCase() !== 'get' || (f.target && f.target !== '_self')) return;
  const u = new URL(f.action);
  u.search = new URLSearchParams(new FormData(f) as unknown as Record<string, string>).toString();
  if (!swappable(u) || !active()) return;
  e.preventDefault();
  void go(u, true);
}

/** The next part after the end of a track that has no in-page `next.track`: swap instead of a full load. */
function onNext(e: Event): void {
  const ref = (e as CustomEvent<{ id: string; href?: string; track?: unknown }>).detail;
  if (e.defaultPrevented || ref.track || !ref.href) return;
  const u = new URL(ref.href, location.href);
  if (!swappable(u)) return;
  e.preventDefault();
  void go(u, true, ref.id, e.target as Player);
}

/** Only one player sounds at a time (`play` of an `<audio>`, seen while capturing). */
function onPlay(e: Event): void {
  const me = (e.target as Element).closest?.('tlt-player');
  for (const p of players()) if (p !== me && busy(p)) p.core?.pause();
}

async function go(u: URL, push: boolean, autoplay?: string, ended?: Player, y?: number): Promise<void> {
  ctrl?.abort();
  const c = (ctrl = new AbortController());
  let doc: Document;
  let url: string;
  try {
    const r = await fetch(u.href, { signal: c.signal, headers: { accept: 'text/html' } });
    if (!/html/.test(r.headers.get('content-type') ?? '')) throw new Error('not html');
    url = r.redirected ? r.url + u.hash : u.href;
    doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  } catch {
    if (!c.signal.aborted) location.assign(u.href);
    return;
  }
  if (c !== ctrl || !doc.querySelector('main')) {
    if (c === ctrl) location.assign(u.href);
    return;
  }
  ctrl = null;
  dock(active());
  if (ended && bar.contains(ended)) ended.remove();
  if (push) {
    history.replaceState({ tlt: 1, y: scrollY }, '');
    history.pushState({ tlt: 1 }, '', url);
  }
  swap(doc, autoplay);
  here = key(location);
  const hash = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (y !== undefined) scrollTo(0, y);
  else if (hash) hash.scrollIntoView();
  else scrollTo(0, 0);
}

function swap(doc: Document, autoplay?: string): void {
  const main = doc.querySelector('main')!;
  // The page of the recording already playing in the bar gets the bar's player back.
  const docked = bar.querySelector<Player>('tlt-player');
  const id = docked && trackId(docked);
  for (const p of main.querySelectorAll('tlt-player')) {
    const pid = trackId(p);
    if (id && pid === id) {
      p.replaceWith(document.createElement('tlt-slot'));
    } else if (autoplay && pid === autoplay) p.setAttribute('data-autoplay', '');
  }
  document.title = doc.title;
  for (const sel of ['link[rel=canonical]', 'meta[name=description]']) {
    const n = doc.head.querySelector(sel);
    const o = document.head.querySelector(sel);
    if (n && o) o.replaceWith(document.adoptNode(n));
    else if (n) document.head.append(document.adoptNode(n));
    else o?.remove();
  }
  for (const o of document.querySelectorAll<HTMLElement>('[data-swap][id]')) {
    const n = doc.getElementById(o.id);
    if (n) o.replaceWith(document.adoptNode(n));
    else o.replaceChildren(), (o.hidden = true);
  }
  document.body.className = doc.body.className;
  const old = document.querySelector('main')!;
  old.replaceWith(document.adoptNode(main));
  const slot = main.querySelector('tlt-slot');
  if (slot && docked) {
    move(docked, slot.parentElement!, slot);
    slot.remove();
    showBar();
  }
  // Scripts the new page needs that this document has not loaded (module scripts run once).
  const have = new Set([...document.scripts].map((s) => s.src));
  for (const s of doc.querySelectorAll<HTMLScriptElement>('script[src]')) {
    if (have.has(s.src)) continue;
    const n = document.createElement('script');
    if (s.type) n.type = s.type;
    n.src = s.src;
    document.head.append(n);
  }
  // Inline classic head scripts run again. The one that reads `?lang=` is a file (lang.js), so ai.js does its part.
  for (const s of doc.head.querySelectorAll<HTMLScriptElement>('script:not([src])')) {
    if (s.type && !/javascript/.test(s.type)) continue;
    const n = document.createElement('script');
    n.textContent = s.textContent;
    document.head.append(n);
    n.remove();
  }
  main.dispatchEvent(new CustomEvent('tlt:swap', { bubbles: true }));
  const h1 = main.querySelector('h1');
  if (h1) {
    h1.tabIndex = -1;
    h1.focus({ preventScroll: true });
  }
}

let started = false;

/** Starts intercepting (idempotent). */
export function init(): void {
  if (started) return;
  started = true;
  bar = document.getElementById('tlt-bar') ?? document.body.appendChild(document.createElement('div'));
  if (!bar.id) {
    bar.id = 'tlt-bar';
    bar.className = 'tlt-bar';
    bar.style.cssText = 'position:sticky;bottom:0;z-index:10;background:var(--wa-color-surface-default,Canvas)';
    bar.setAttribute('role', 'region');
  }
  bar.setAttribute('aria-label', document.documentElement.dataset['ui'] === 'he' ? 'נגן' : 'Player');
  showBar();
  here = key(location);
  history.scrollRestoration = 'manual';
  history.replaceState({ tlt: 1 }, '');
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('tlt-next', onNext);
  document.addEventListener('play', onPlay, true);
  addEventListener('popstate', (e) => {
    if (key(location) === here) return;
    void go(new URL(location.href), false, undefined, undefined, (e.state as { y?: number } | null)?.y);
  });
}
