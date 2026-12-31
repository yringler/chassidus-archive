/// <reference lib="webworker" />
/**
 * The service worker (concept-interactive.md: "caches the shell and the data files by their
 * hashed names, so a second visit starts from cache"). Built by scripts/build.ts into
 * `/sw.js`; the build replaces `__PRECACHE__` with the shell's files and `__VERSION__` with
 * their hash.
 *
 * - Navigations: network first, else the cached shell (offline, and any route). A public answer's page (`/a/`) isn't kept
 *   as the shell: its head is that answer's.
 * - `/assets/*` (hashed names): cache first.
 * - `/data/v1/*?b=<build>`: cache first (a build id makes the URL immutable); `manifest.json`
 *   (no `b`): network first, cache as fallback. Old builds' data is dropped on activate.
 * - Anything else (audio, other origins): not handled.
 */
declare const self: ServiceWorkerGlobalScope;
declare const __PRECACHE__: string[];
declare const __VERSION__: string;

const SHELL = `tlt-explore-shell-${__VERSION__}`;
const DATA = 'tlt-explore-data';

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(__PRECACHE__))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('tlt-explore-shell-') && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(req: Request, name: string): Promise<Response> {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await c.put(req, res.clone());
  return res;
}

async function networkFirst(req: Request, name: string, fallback?: string, keep = true): Promise<Response> {
  const c = await caches.open(name);
  try {
    const res = await fetch(req);
    if (res.ok && keep) await c.put(fallback ?? req, res.clone());
    return res;
  } catch {
    return (await c.match(fallback ?? req)) ?? (await caches.match(fallback ?? req)) ?? Response.error();
  }
}

let pruned = '';
/** Keeps only the current build's data entries (once per build seen). */
async function pruneData(build: string): Promise<void> {
  if (pruned === build) return;
  pruned = build;
  const c = await caches.open(DATA);
  for (const req of await c.keys()) {
    const b = new URL(req.url).searchParams.get('b');
    if (b && b !== build) await c.delete(req);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, SHELL, '/', !url.pathname.startsWith('/a/')));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(cacheFirst(req, SHELL));
    return;
  }
  if (url.pathname.startsWith('/data/v1/')) {
    const b = url.searchParams.get('b');
    if (b) {
      e.respondWith(cacheFirst(req, DATA));
      e.waitUntil(pruneData(b));
    } else e.respondWith(networkFirst(req, DATA));
  }
});

export {};
