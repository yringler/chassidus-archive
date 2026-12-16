/**
 * The thin adapter over `@tlt/ui` (package U1): every import of the UI kit goes through this
 * file, so a change in its interface is fixed in one place. Only the documented subpaths are
 * used (`@tlt/ui/player`, `@tlt/ui/download`, `@tlt/ui/lang`, `@tlt/ui/icons`); the root entry is not imported
 * because it also defines `<tlt-player>`, which the explorer does not use (its player bar is
 * its own markup over the same core).
 */
export { PlayerCore, formatTime } from '@tlt/ui/player';
export type { Track, TrackRef, AudioFile, PlayerState } from '@tlt/ui/player';
/** `<tlt-download>`: offline downloads inside the family app (hidden elsewhere). */
export { defineTltDownload } from '@tlt/ui/download';
export { setUiLang, uiLang } from '@tlt/ui/lang';
export type { UiLang } from '@tlt/ui/lang';

/** Registers the local icon set for `<wa-icon>`; loads Web Awesome's icon library code on first call. */
let icons: Promise<void> | undefined;
export function registerIcons(): Promise<void> {
  icons ??= import('@tlt/ui/icons').then((m) => m.registerLocalIcons(`${__TLT_UI_BASE__}/icons`));
  return icons;
}
