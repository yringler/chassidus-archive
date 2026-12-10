/**
 * The contract between the shell and a view (`src/views/<name>/index.ts`).
 *
 * A view module default-exports a Svelte component that takes `{ route }`, and may export
 * `title` and `canonical`. The shell mounts the component when a route of the view matches,
 * passes the current `Route` (it changes in place on query-string updates, so derive from
 * it), sets `document.title`, and points `<link rel="canonical">` at the archive page.
 */
import type { Component } from 'svelte';
import type { Bilingual } from '@tlt/data/types';
import type { Route } from './router.svelte';

export interface ViewProps {
  route: Route;
}

/** A view's page title for a route (the shell appends the site name). */
export type TitleFn = (route: Route) => Bilingual | null;
/** The archive path a route mirrors, or null. */
export type CanonicalFn = (route: Route) => string | null;

export interface ViewModule {
  default: Component<ViewProps>;
  /** The page title for a route (the shell appends the site name). Default: the nav label. */
  title?: TitleFn | undefined;
  /**
   * The archive path this screen mirrors (`/speakers/73-…`, `/seforim/w/tanya`), or null.
   * The shell turns it into an absolute archive URL for `<link rel="canonical">`.
   */
  canonical?: CanonicalFn | undefined;
}
