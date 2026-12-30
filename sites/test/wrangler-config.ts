/** Where each site's Wrangler config is, and how to read it. Used by `deploy-config.ts` and `deploy-changed.ts`. */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { SiteConfig } from '@tlt/data/types';

export const ROOT = resolve(import.meta.dirname, '..');
export const SITE = JSON.parse(readFileSync(join(ROOT, 'config/site.json'), 'utf8')) as SiteConfig;
/** The sites, and the Workers with the texts and with the phone app's data, which have files to deploy but no pages. */
export type Site = keyof SiteConfig['sites'] | 'texts' | 'app';
export const WORKERS: Record<Site, { worker: string; host: string; aliases: string[] }> = { ...SITE.sites, texts: SITE.texts, app: SITE.app_data };
/** The folder Wrangler runs in, per site. The built files are in `dist/<site>`. */
export const APPS: Record<Site, string> = { archive: 'apps/archive', explore: 'apps/explore', home: 'apps/home', mini: 'minisites', texts: 'apps/texts', app: 'packages/app-data' };

export function siteArg(value: string | undefined): Site {
  if (value === undefined || !Object.hasOwn(APPS, value)) throw new Error(`the site must be one of ${Object.keys(APPS).join(', ')}, not ${value}`);
  return value as Site;
}

export interface Wrangler { name: string; assets: { directory: string }; routes?: { pattern: string; custom_domain?: boolean; zone_name?: string }[]; main?: string }

/** The site's config file, or undefined (explore and home write theirs during the build). */
export const configFile = (site: Site): string | undefined =>
  ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml'].map((n) => join(ROOT, APPS[site], n)).find(existsSync);

export const readConfig = (file: string): Wrangler => jsonc(readFileSync(file, 'utf8')) as Wrangler;

/** JSONC → JSON: drops `//` and block comments outside strings, then trailing commas. */
function jsonc(text: string): unknown {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      const m = /^"(?:[^"\\]|\\.)*"/.exec(text.slice(i))!;
      out += m[0];
      i += m[0].length - 1;
    } else if (c === '/' && text[i + 1] === '/') i = text.indexOf('\n', i) - 1;
    else if (c === '/' && text[i + 1] === '*') i = text.indexOf('*/', i) + 1;
    else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
}
