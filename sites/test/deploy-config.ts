/**
 * Deploy readiness (I1): each Worker's Wrangler config names the Worker and attaches the host
 * that `config/site.json` gives it, as a Custom Domain (owner decision 7), and points at its built
 * `dist/` folder, which exists and holds fewer than 100,000 files (Workers Paid) with none over
 * 25 MiB; over 95,000 files it warns. Reads the configs only; contacts nothing.
 *
 *   npm run check:deploy [-- --only <site>]   (after `npm run build`: explore and home write their config then)
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { APPS, configFile, readConfig, ROOT, siteArg, WORKERS, type Site } from './wrangler-config';

/** `--only <site>`: that site alone (the deploy jobs, which hold one site each). */
const only = process.argv.indexOf('--only');
const checked: Site[] = only > 0 ? [siteArg(process.argv[only + 1])] : (Object.keys(APPS) as Site[]);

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

/** What is in a built folder that has no pages. */
const INDEX: Partial<Record<Site, string>> = { texts: 'index.json', app: 'v2/manifest.json' };

const bad: string[] = [];
for (const k of checked) {
  const app = APPS[k];
  const f = configFile(k);
  if (!f) { bad.push(`${app}: no wrangler config (explore and home write theirs during the build)`); continue; }
  const w = readConfig(f);
  const s = WORKERS[k];
  const hosts = [s.host, ...s.aliases];
  if (w.name !== s.worker) bad.push(`${app}: name ${w.name}, config/site.json says ${s.worker}`);
  const routes = w.routes ?? [];
  for (const h of hosts) if (!routes.some((r) => r.pattern === h && r.custom_domain === true)) bad.push(`${app}: ${h} is not a Custom Domain route`);
  for (const r of routes) {
    if (!hosts.includes(r.pattern)) bad.push(`${app}: route ${r.pattern} is not a host of config/site.json`);
    if (r.custom_domain !== true) bad.push(`${app}: route ${r.pattern} is not a Custom Domain`);
  }
  const assets = resolve(dirname(f), w.assets.directory);
  if (assets !== join(ROOT, 'dist', k)) bad.push(`${app}: assets.directory ${w.assets.directory} is not dist/${k}`);
  if (!existsSync(join(assets, INDEX[k] ?? 'index.html'))) { bad.push(`${app}: ${assets} is not built`); continue; }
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
console.log(`deploy config: ${only > 0 ? `the Worker of ${checked[0]} matches` : 'the Workers match'} config/site.json`);
