import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** `sites/minisites/` */
export const MINI_ROOT = resolve(here, '..');
/** `sites/` */
export const SITES_ROOT = resolve(MINI_ROOT, '..');
export const NODE_MODULES = resolve(SITES_ROOT, 'node_modules');
export const DEFAULT_DATA = resolve(SITES_ROOT, 'dist/data/v1');
/** The frozen fixture, read in place (never copied over the shared dist/data/v1). */
export const FIXTURE_DATA = resolve(SITES_ROOT, 'packages/data/fixtures/v1');
export const DEFAULT_OUT = resolve(SITES_ROOT, 'dist/mini');
export const SITES_DIR = resolve(MINI_ROOT, 'sites');
export const FRAMEWORK_DIR = resolve(MINI_ROOT, 'framework');
export const SHARED_DIR = resolve(MINI_ROOT, 'shared');
export const CONFIG_DIR = resolve(SITES_ROOT, 'config');
export const WA_ROOT = resolve(NODE_MODULES, '@awesome.me/webawesome');
