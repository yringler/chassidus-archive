/**
 * Deploy readiness (I1): each Worker's Wrangler config names the Worker and attaches the host
 * that `config/site.json` gives it, as a Custom Domain (owner decision 7), and points at its built
 * `dist/` folder, which exists and holds fewer than 100,000 files (Workers Paid) with none over
 * 25 MiB; over 95,000 files it warns. Reads the configs only; contacts nothing.
 *
 *   npm run check:deploy        (after `npm run build`: explore and home write their config then)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { SiteConfig } from '@tlt/data/types';

const ROOT = resolve(import.meta.dirname, '..');
const SITE = JSON.parse(readFileSync(join(ROOT, 'config/site.json'), 'utf8')) as SiteConfig;
const APPS: Record<keyof SiteConfig['sites'], string> = { archive: 'apps/archive', explore: 'apps/explore', home: 'apps/home', mini: 'minisites' };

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

function count(dir: string): { files: number; big: string[] } {
  let files = 0;
  const big: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (!['_headers', '_redirects', '.assetsignore'].includes(e.name)) {
        files++;
        if (statSync(p).size > 25 * 2 ** 20) big.push(p);
      }
    }
  };
  walk(dir);
  return { files, big };
}

interface Wrangler { name: string; assets: { directory: string }; routes?: { pattern: string; custom_domain?: boolean; zone_name?: string }[]; main?: string }
const bad: string[] = [];
for (const [k, app] of Object.entries(APPS) as [keyof SiteConfig['sites'], string][]) {
  const dir = join(ROOT, app);
  const f = ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml'].map((n) => join(dir, n)).find(existsSync);
  if (!f) { bad.push(`${app}: no wrangler config (explore and home write theirs during the build)`); continue; }
  const w = jsonc(readFileSync(f, 'utf8')) as Wrangler;
  const s = SITE.sites[k];
  const hosts = [s.host, ...s.aliases];
  if (w.name !== s.worker) bad.push(`${app}: name ${w.name}, config/site.json says ${s.worker}`);
  const routes = w.routes ?? [];
  for (const h of hosts) if (!routes.some((r) => r.pattern === h && r.custom_domain === true)) bad.push(`${app}: ${h} is not a Custom Domain route`);
  for (const r of routes) {
    if (!hosts.includes(r.pattern)) bad.push(`${app}: route ${r.pattern} is not a host of config/site.json`);
    if (r.custom_domain !== true) bad.push(`${app}: route ${r.pattern} is not a Custom Domain`);
  }
  const assets = resolve(dirname(f), w.assets.directory);
  if (assets !== join(ROOT, 'dist', k === 'mini' ? 'mini' : k)) bad.push(`${app}: assets.directory ${w.assets.directory} is not dist/${k}`);
  if (!existsSync(join(assets, 'index.html'))) { bad.push(`${app}: ${assets} is not built`); continue; }
  const c = count(assets);
  if (c.files >= 100_000) bad.push(`${app}: ${c.files} files, over the Workers Paid limit`);
  else if (c.files > 95_000) console.warn(`WARNING ${app}: ${c.files} files, ${100_000 - c.files} under the Workers Paid limit of 100,000`);
  for (const b of c.big) bad.push(`${app}: ${b} is over 25 MiB`);
  console.log(`${s.worker.padEnd(20)} ${hosts.join(', ').padEnd(44)} custom domain, ${String(c.files).padStart(6)} files${w.main ? `, script ${w.main}` : ', no script'}`);
}
if (bad.length) {
  for (const b of bad) console.error(`FAIL ${b}`);
  process.exit(1);
}
console.log('deploy config: the four Workers match config/site.json');
