/**
 * @tlt/ui, browser side. See README.md for the API. Node-side build helpers (CSS layers,
 * fonts, icons, the language snippet's CSP hash) are in `@tlt/ui/node`.
 *
 * This entry does not import Web Awesome; `@tlt/ui/icons` does (registerLocalIcons).
 */
export { PlayerCore, timeFromUrl, formatTime } from './player/core';
export type { AudioFile, Track, TrackLink, TrackRef, PlayerState, PlayerOptions, LoadOptions } from './player/core';
export { PositionStore } from './player/store';
export type { KeyValueStorage } from './player/store';
export { TltPlayer, defineTltPlayer } from './player/element';
export { langSnippet, setUiLang, uiLang, langSwitchHtml } from './lang';
export type { LangPolicy, UiLang } from './lang';
export { STATS_ORIGIN, STATS_SNIPPET } from './stats';
