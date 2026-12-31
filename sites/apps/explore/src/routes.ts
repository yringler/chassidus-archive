/**
 * The router table (owned by X1). Each entry maps a path pattern to a view; the views live in
 * `src/views/<view>/index.ts` and are loaded on first use, so each one is its own chunk.
 *
 * Patterns: literal segments, `:name` (one segment) and `*name` (the rest of the path, at
 * least one segment). The first matching entry wins. Every path here must also resolve on a
 * hard reload: the Worker serves the shell for any path (wrangler `not_found_handling:
 * "single-page-application"`), and the e2e test reloads one URL per entry (`SAMPLE_URLS`).
 *
 * A view that needs a new path adds a row here (ask X1, or add it in the same style).
 */
import type { ViewModule } from './lib/view';

export type ViewName = 'today' | 'browse' | 'seforim' | 'voices' | 'speaker' | 'timeline' | 'stories' | 'search' | 'ask' | 'shared' | 'playlist' | 'queue';

export interface RouteDef {
  view: ViewName;
  pattern: string;
}

export const ROUTES: readonly RouteDef[] = [
  { view: 'today', pattern: '/' },
  { view: 'today', pattern: '/today' },
  { view: 'today', pattern: '/day/:day' }, // `MM-DD` of the data's `cal:` sids, e.g. /day/09-19, or a month `MM` (/day/03)
  { view: 'browse', pattern: '/browse' }, // the filter is the query string (lib/browse.ts)
  { view: 'seforim', pattern: '/seforim' },
  { view: 'seforim', pattern: '/seforim/*path' }, // a work slug path, /seforim/tanya/likkutei_amarim
  { view: 'voices', pattern: '/voices/*slug' }, // a section or piece slug
  { view: 'speaker', pattern: '/speakers' },
  { view: 'speaker', pattern: '/speakers/:id' },
  { view: 'timeline', pattern: '/timeline' },
  { view: 'timeline', pattern: '/timeline/:year' },
  { view: 'stories', pattern: '/stories' },
  { view: 'stories', pattern: '/stories/:kind' }, // a kind of Rabbi Seligson's index: dates, occasions, months, years, topics
  { view: 'stories', pattern: '/stories/:kind/:key' }, // one index subject (`ZichronosSubject.key`)
  { view: 'search', pattern: '/search' }, // the state is the query string (views/search)
  { view: 'ask', pattern: '/ask' }, // `?q=` fills in the question and sends nothing (views/ask)
  { view: 'shared', pattern: '/a/:slug' }, // a public answer; the Worker writes its head (shared-worker.ts)
  { view: 'playlist', pattern: '/p/:slug' }, // a public playlist; the same
  { view: 'queue', pattern: '/queue' },
];

/** One concrete URL per route, for the hard-reload (SPA fallback) test. */
export const SAMPLE_URLS: readonly string[] = [
  '/',
  '/today',
  '/day/09-19',
  '/day/03', // a month
  '/browse?work=tanya/likkutei_amarim&language=yi',
  '/seforim',
  '/seforim/tanya/likkutei_amarim',
  '/voices/tanya/likkutei_amarim/27',
  '/speakers',
  '/speakers/73',
  '/timeline',
  '/timeline/5729',
  '/stories',
  '/stories/topics',
  '/search?q=bittul',
  '/ask?q=bittul',
  '/a/abcdefgh2345',
  '/p/abcdefgh2345',
  '/queue',
];

/**
 * Loaders, one per view. Literal `import()` calls so Vite gives every view its own chunk.
 * `queue` is part of the shell (src/shell/QueuePage.svelte), not a view folder.
 */
export const VIEWS: Record<ViewName, () => Promise<ViewModule>> = {
  today: () => import('./views/today/index'),
  browse: () => import('./views/browse/index'),
  seforim: () => import('./views/seforim/index'),
  voices: () => import('./views/voices/index'),
  speaker: () => import('./views/speaker/index'),
  timeline: () => import('./views/timeline/index'),
  stories: () => import('./views/stories/index'),
  search: () => import('./views/search/index'),
  ask: () => import('./views/ask/index'),
  shared: () => import('./views/shared/index'),
  playlist: () => import('./views/playlist/index'),
  queue: () => import('./shell/queue-view'),
};
