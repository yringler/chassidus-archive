/**
 * URL state (concept-interactive.md principle 3: state lives in the URL). History API paths;
 * every same-origin `<a href>` whose path matches a route is handled in-page by the shell's
 * click handler, so views just write ordinary links.
 *
 * Reserved query parameters: `lang` (interface language, owner decision 9: the inline
 * snippet reads it and stores the cookie; the shell then drops it from the URL) and `t`
 * (a start time). The recording-language filter is `language=`, not `lang=`.
 */
import { ROUTES, type RouteDef, type ViewName } from '../routes';

export interface Route {
  view: ViewName;
  /** The matched pattern, `/speakers/:id`. */
  pattern: string;
  /** `location.pathname`, decoded. */
  path: string;
  /** `:name` and `*name` captures, decoded. */
  params: Record<string, string>;
  /** The query string. Treat as read-only; change it with `updateQuery`. */
  query: URLSearchParams;
  /** `path` + `?query`, as in the address bar. */
  href: string;
}

/** Matches a path against one pattern; returns the params or null. */
export function matchPattern(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const seg = p[i]!;
    if (seg.startsWith('*')) {
      if (i >= s.length) return null;
      params[seg.slice(1)] = s.slice(i).join('/');
      return params;
    }
    const v = s[i];
    if (v === undefined) return null;
    if (seg.startsWith(':')) params[seg.slice(1)] = v;
    else if (seg !== v) return null;
  }
  return s.length === p.length ? params : null;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Resolves a path to a route, or null when no route matches (the shell shows "not found"). */
export function resolve(path: string, search = '', table: readonly RouteDef[] = ROUTES): Route | null {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const decoded = safeDecode(clean);
  for (const r of table) {
    const params = matchPattern(r.pattern, decoded);
    if (params) {
      const query = new URLSearchParams(search);
      const qs = query.toString();
      return { view: r.view, pattern: r.pattern, path: decoded, params, query, href: clean + (qs ? '?' + qs : '') };
    }
  }
  return null;
}

/** Builds `path?query` from a value map: arrays repeat the key, null/undefined/'' drop it. */
export function href(path: string, query?: QueryPatch | URLSearchParams): string {
  const q = query instanceof URLSearchParams ? new URLSearchParams(query) : applyPatch(new URLSearchParams(), query ?? {});
  const s = q.toString();
  return path + (s ? '?' + s : '');
}

export type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[];
export type QueryPatch = Record<string, QueryValue>;

/** Sets, replaces or removes keys of `q` (in place) and returns it. */
export function applyPatch(q: URLSearchParams, patch: QueryPatch): URLSearchParams {
  for (const [k, v] of Object.entries(patch)) {
    q.delete(k);
    if (v === null || v === undefined || v === '' || v === false) continue;
    if (Array.isArray(v)) for (const x of v as readonly (string | number)[]) q.append(k, String(x));
    else q.set(k, v === true ? '1' : String(v));
  }
  return q;
}

const RESERVED_UI = ['lang'];

class Router {
  /** The current route; null when the path matches no route. */
  route = $state.raw<Route | null>(null);
  /** Set when the path matched no route. */
  notFound = $state(false);

  /** Reads `location` (called by the shell at start and on `popstate`). */
  sync(): void {
    if (typeof location === 'undefined') return;
    const q = new URLSearchParams(location.search);
    let dropped = false;
    for (const k of RESERVED_UI) if (q.has(k)) (q.delete(k), (dropped = true));
    const r = resolve(location.pathname, q.toString());
    this.route = r;
    this.notFound = !r;
    // The language parameter has done its job (the head snippet stored the cookie).
    if (dropped && r) history.replaceState(history.state, '', r.href + location.hash);
  }

  /**
   * Goes to a same-origin URL. `replace` swaps the history entry (default false); `scroll`
   * resets the scroll position (default true for a new path, false for a query change).
   */
  navigate(to: string, opts: { replace?: boolean; scroll?: boolean } = {}): void {
    const url = new URL(to, location.href);
    if (url.origin !== location.origin) {
      location.assign(url.href);
      return;
    }
    const samePath = url.pathname === location.pathname;
    const target = url.pathname + url.search + url.hash;
    if (opts.replace) history.replaceState(null, '', target);
    else history.pushState(null, '', target);
    this.sync();
    if (opts.scroll ?? !samePath) scrollTo(0, 0);
  }

  /**
   * Changes query keys of the current URL: `updateQuery({ work: ['tanya'], q: null })`.
   * Default `replace: true`, so typing in a filter does not flood the history; pass
   * `replace: false` for a change the back button should undo (a new selection).
   */
  updateQuery(patch: QueryPatch, opts: { replace?: boolean } = {}): void {
    const q = applyPatch(new URLSearchParams(location.search), patch);
    this.navigate(href(location.pathname, q), { replace: opts.replace ?? true, scroll: false });
  }
}

export const router = new Router();

/** True when the click should be left to the browser (new tab, download, other origin, non-route path). */
export function shouldIntercept(e: MouseEvent, a: HTMLAnchorElement): boolean {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  if (a.target && a.target !== '_self') return false;
  if (a.hasAttribute('download') || a.getAttribute('rel')?.includes('external')) return false;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return false;
  if (url.pathname.startsWith('/data/') || url.pathname.startsWith('/assets/')) return false;
  return resolve(url.pathname) !== null;
}
