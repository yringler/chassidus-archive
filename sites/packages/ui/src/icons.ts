/**
 * The local icon library: the SVGs in packages/ui/icons/, copied by the build to
 * `<assets>/icons/<name>.svg`. `registerLocalIcons()` points Web Awesome's `default`
 * library at them, so `<wa-icon name="play">` never fetches from a remote host.
 * Static pages inline the SVG instead (`iconSvg()` in `@tlt/ui/node`).
 */
import { registerIconLibrary } from '@awesome.me/webawesome/dist/components/icon/library.js';

export const ICONS = [
  'alert', 'back', 'book', 'calendar', 'check', 'chevron-down', 'chevron-left', 'chevron-right',
  'clock', 'close', 'download', 'external', 'filter', 'forward', 'home', 'info', 'language', 'menu',
  'moon', 'mute', 'next', 'pause', 'play', 'previous', 'queue', 'search', 'speaker', 'speed', 'sun',
  'volume',
] as const;
export type IconName = (typeof ICONS)[number];

/**
 * Registers the local set as Web Awesome's `default` icon library (and as `tlt`).
 * `base` is the URL folder holding the SVGs, same origin. Unknown names resolve to
 * `info`, so a typo never leaves the origin either.
 */
export function registerLocalIcons(base = '/assets/icons'): void {
  const known = new Set<string>(ICONS);
  const resolver = (name: string) => `${base}/${known.has(name) ? name : 'info'}.svg`;
  const mutator = (svg: SVGElement) => svg.setAttribute('fill', 'none');
  registerIconLibrary('default', { resolver, mutator });
  registerIconLibrary('tlt', { resolver, mutator });
}
