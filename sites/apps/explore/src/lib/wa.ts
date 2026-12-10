/**
 * Web Awesome components on demand (stack.md: the explorer imports components one by one;
 * concept-interactive.md: about 95 KB gzip, "loaded when first needed"). The shell uses none,
 * so the first view pays nothing for them. A view calls `await loadWa('select', 'slider')`
 * before drawing them (or just uses the tags: they upgrade when the code arrives). The first
 * call also registers the local icon set and the Hebrew strings of the components.
 * Free components only (owner decision 1).
 */
import { registerIcons } from './ui-kit';

const LOADERS = {
  button: () => import('@awesome.me/webawesome/dist/components/button/button.js'),
  dialog: () => import('@awesome.me/webawesome/dist/components/dialog/dialog.js'),
  drawer: () => import('@awesome.me/webawesome/dist/components/drawer/drawer.js'),
  icon: () => import('@awesome.me/webawesome/dist/components/icon/icon.js'),
  input: () => import('@awesome.me/webawesome/dist/components/input/input.js'),
  option: () => import('@awesome.me/webawesome/dist/components/option/option.js'),
  'progress-ring': () => import('@awesome.me/webawesome/dist/components/progress-ring/progress-ring.js'),
  select: () => import('@awesome.me/webawesome/dist/components/select/select.js'),
  slider: () => import('@awesome.me/webawesome/dist/components/slider/slider.js'),
  switch: () => import('@awesome.me/webawesome/dist/components/switch/switch.js'),
  tab: () => import('@awesome.me/webawesome/dist/components/tab/tab.js'),
  'tab-group': () => import('@awesome.me/webawesome/dist/components/tab-group/tab-group.js'),
  'tab-panel': () => import('@awesome.me/webawesome/dist/components/tab-panel/tab-panel.js'),
  tag: () => import('@awesome.me/webawesome/dist/components/tag/tag.js'),
  tooltip: () => import('@awesome.me/webawesome/dist/components/tooltip/tooltip.js'),
  tree: () => import('@awesome.me/webawesome/dist/components/tree/tree.js'),
  'tree-item': () => import('@awesome.me/webawesome/dist/components/tree-item/tree-item.js'),
  details: () => import('@awesome.me/webawesome/dist/components/details/details.js'),
  checkbox: () => import('@awesome.me/webawesome/dist/components/checkbox/checkbox.js'),
  'radio-group': () => import('@awesome.me/webawesome/dist/components/radio-group/radio-group.js'),
  radio: () => import('@awesome.me/webawesome/dist/components/radio/radio.js'),
} as const;

export type WaComponent = keyof typeof LOADERS;

let base: Promise<unknown> | undefined;

/** Loads Web Awesome components (each once). */
export async function loadWa(...names: WaComponent[]): Promise<void> {
  base ??= Promise.all([registerIcons(), import('@awesome.me/webawesome/dist/translations/he.js')]);
  await Promise.all([base, ...names.map((n) => LOADERS[n]())]);
}
