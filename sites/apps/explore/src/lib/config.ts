/**
 * Site configuration from `config/site.json` (injected at build time; no hostname is written
 * in the code) and the links to the archive, which holds every canonical page.
 */
import type { RecordingId, SiteConfig } from '@tlt/data/types';

export const SITE: SiteConfig = __TLT_SITE__;

/** URL folder of `dist/data/v1/` as copied into this site's assets. */
export const DATA_BASE = '/data/v1/';

/** Class notes, one file a recording (`dist/notes/v1/` as copied into this site's assets). */
export const NOTES_BASE = '/notes/v1/';

/** `https://<archive host><path>`; `path` starts with `/` (the archive paths in the data do). */
export function archiveUrl(path: string): string {
  return `https://${SITE.sites.archive.host}${path.startsWith('/') ? path : '/' + path}`;
}

/** The archive page of a recording, `…/r/<id>`, with `?t=<seconds>` when a position is given. */
export function recordingPage(id: RecordingId, t?: number | null): string {
  const s = t && t > 0 ? `?t=${Math.floor(t)}` : '';
  return archiveUrl(`/r/${encodeURIComponent(id)}${s}`);
}

/** `https://<collections host><path>`; `path` starts with `/`, or is empty for the origin. */
export function collectionsUrl(path: string): string {
  return `https://${SITE.sites.mini.host}${path}`;
}

/** The page that gathers what AI made from the classes (docs/ai-notes-ux.md F). */
export const STUDY_AIDS = { href: collectionsUrl('/study-aids/'), label: { en: 'Study aids (AI)', he: 'עזרי לימוד (AI)' } };

/** How to connect the archive to one's own AI (apps/home `/ai`). */
export const OWN_AI = `https://${SITE.sites.home.host}/ai`;

/** The app, in a browser: a visitor's saved playlists are there. */
export const WEB_APP_PLAYLISTS = 'https://app.shiurim.torahlearningtools.com/#/search/playlists';

/** Where to write about the sites, as on the archive's About page. */
export const CONTACT = 'admin@torahlearningtools.com';

/** Absolute URL of another of the four sites' home pages. */
export function siteUrl(key: keyof SiteConfig['sites']): string {
  return `https://${SITE.sites[key].host}/`;
}
