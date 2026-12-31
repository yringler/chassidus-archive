/**
 * The shell's inline icons: the shared set from `@tlt/ui` (packages/ui/icons), bundled as
 * strings so the first view needs no icon request and no Web Awesome. These are the repo's
 * own SVG files, not data, so `{@html}` is safe for them (and only for them).
 */
import back from '@tlt/ui/icons/back.svg?raw';
import close from '@tlt/ui/icons/close.svg?raw';
import external from '@tlt/ui/icons/external.svg?raw';
import language from '@tlt/ui/icons/language.svg?raw';
import moon from '@tlt/ui/icons/moon.svg?raw';
import next from '@tlt/ui/icons/next.svg?raw';
import pause from '@tlt/ui/icons/pause.svg?raw';
import play from '@tlt/ui/icons/play.svg?raw';
import previous from '@tlt/ui/icons/previous.svg?raw';
import queue from '@tlt/ui/icons/queue.svg?raw';
import search from '@tlt/ui/icons/search.svg?raw';
import share from '@tlt/ui/icons/share.svg?raw';
import sun from '@tlt/ui/icons/sun.svg?raw';
import trash from '@tlt/ui/icons/trash.svg?raw';
import check from '@tlt/ui/icons/check.svg?raw';
import chevronDown from '@tlt/ui/icons/chevron-down.svg?raw';

const fix = (svg: string) => svg.replace('<svg ', '<svg aria-hidden="true" focusable="false" width="1em" height="1em" ');
// The phone menu's three bars: not in @tlt/ui's set, so it is written here in the same style (stroke, currentColor).
const menu = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

export const ICON = {
  back: fix(back),
  close: fix(close),
  menu: fix(menu),
  external: fix(external),
  language: fix(language),
  moon: fix(moon),
  next: fix(next),
  pause: fix(pause),
  play: fix(play),
  previous: fix(previous),
  queue: fix(queue),
  search: fix(search),
  share: fix(share),
  sun: fix(sun),
  trash: fix(trash),
  check: fix(check),
  chevronDown: fix(chevronDown),
} as const;
export type IconName = keyof typeof ICON;
