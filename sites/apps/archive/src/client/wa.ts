/**
 * The on-demand Web Awesome bundle (stack.md, "Web Awesome"): the archive loads no component
 * on a normal page view; this chunk is imported only when a reader opens the mobile filter
 * drawer. Icons resolve to the site's own SVGs, so nothing leaves the origin: the `default`
 * library through `@tlt/ui/icons`, and Web Awesome's built-in `system` library (the drawer's
 * close button), whose `data:` URLs the archive's CSP (`connect-src` from `default-src
 * 'self'`) would refuse, mapped onto the same files.
 */
import '@awesome.me/webawesome/dist/components/drawer/drawer.js';
import { registerIconLibrary } from '@awesome.me/webawesome/dist/components/icon/library.js';
import { registerLocalIcons } from '@tlt/ui/icons';

/** The icon SVGs' URL folder: `html[data-icons]`, else where @tlt/ui's build output goes (packages/ui/README.md). */
const ICONS = document.documentElement.dataset['icons'] ?? '/assets/ui/icons';
registerLocalIcons(ICONS);
const SYSTEM: Record<string, string> = { xmark: 'close', 'chevron-down': 'chevron-down', 'chevron-left': 'chevron-left', 'chevron-right': 'chevron-right', check: 'check' };
registerIconLibrary('system', {
  resolver: (name: string) => `${ICONS}/${SYSTEM[name] ?? 'info'}.svg`,
  mutator: (svg: SVGElement) => svg.setAttribute('fill', 'none'),
});

/** Wraps `content` in a `<wa-drawer>` (end side) and returns a function that opens it. */
export function drawer(label: string, content: Node): () => void {
  const d = document.createElement('wa-drawer') as HTMLElement & { open: boolean };
  d.setAttribute('label', label);
  d.setAttribute('placement', 'end');
  d.append(content);
  document.body.append(d);
  return () => (d.open = true);
}
