/**
 * Does a site have to be deployed? (docs/deploy.md#changed; the `deploy` jobs of .github/workflows/sites.yml)
 *
 *   npm run deploy:changed -- --site archive|explore|mini|home|texts|app [--force]
 *
 * Compares what was built with what is live, never which source files a commit touched: the sites share packages and data.
 *
 * - `content` is one hash over every file of `dist/<site>`, the Wrangler config, the bundled Worker script when the site
 *   has one, and Wrangler's version.
 * - Every deploy publishes `/deploy.json` (`Stamp`): the content and the workflow run and attempt that deployed it. It goes
 *   live in the same Worker version as the files, so it can't claim files that are not there, and a rollback brings back
 *   the old one.
 * - Wrangler can still fail after the version is live (attaching a domain), so a live stamp counts only when GitHub says
 *   the job that wrote it succeeded.
 *
 * The site is skipped only when both hold, or when a newer run has already seen to it (an old run started again must not
 * put old files over new ones). Everything else, any error included, deploys. Writes `deploy=true|false` to $GITHUB_OUTPUT, and `dist/<site>/deploy.json` when it is to be deployed.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { APPS, configFile, readConfig, ROOT, siteArg, WORKERS, type Site } from './wrangler-config';

export const STAMP_FILE = 'deploy.json';
/** The deploy job's name in sites.yml, which `jobSucceeded` looks up. */
export const jobName = (site: Site): string => `deploy ${site}`;

export interface Stamp {
  content: string;
  /** `github.run_number`: grows with every run of the workflow. A rerun keeps its number. */
  run: number;
  /** `github.run_id` and `github.run_attempt`: which job to ask GitHub about. */
  run_id: number;
  attempt: number;
  commit: string;
}

export interface Decision {
  deploy: boolean;
  why: string;
}

export interface Ask {
  /** Did the job that wrote the stamp end well? True, or why not. Asked only when the answer depends on it. */
  jobOk(s: Stamp): Promise<true | string>;
  /** A run after this one whose job for the site succeeded (it deployed, or found nothing to deploy), or null. */
  newerRun(run: number): Promise<number | null>;
}

/** `live`: the published stamp, or why it could not be read. */
export async function decide(built: Stamp, live: Stamp | { error: string }, force: boolean, ask: Ask): Promise<Decision> {
  // First, and forced or not. The live stamp alone would miss a newer run that found nothing to deploy.
  const newer = 'run' in live && live.run > built.run ? live.run : await ask.newerRun(built.run).catch(() => null);
  if (newer !== null) return { deploy: false, why: `the newer run ${newer} has already seen to it (this is run ${built.run})` };
  if (force) return { deploy: true, why: 'forced' };
  if ('error' in live) return { deploy: true, why: `what is live is not known: ${live.error}` };
  if (live.content !== built.content) return { deploy: true, why: `the built files differ from those of run ${live.run}` };
  const ok = await ask.jobOk(live).catch((e: unknown) => message(e));
  if (ok !== true) return { deploy: true, why: `the same files are live, but the deploy of run ${live.run} is not known to have finished: ${ok}` };
  return { deploy: false, why: `the same files are live since run ${live.run}` };
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** One hash over the files of `dir` (paths and bytes) and the named extras. The stamp itself is left out. */
export function contentHash(dir: string, extras: Record<string, string | Buffer>): string {
  const sha = (b: string | Buffer): string => createHash('sha256').update(b).digest('hex');
  const lines = Object.entries(extras).map(([k, v]) => `extra ${k} ${sha(v)}`);
  let files = 0;
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    const abs = join(e.parentPath, e.name);
    const path = relative(dir, abs).split(sep).join('/');
    if (path === STAMP_FILE) continue;
    lines.push(`file ${path} ${sha(readFileSync(abs))}`);
    files++;
  }
  if (!files) throw new Error(`${dir} has no files`);
  return sha(lines.sort().join('\n'));
}

export function parseStamp(text: string): Stamp | { error: string } {
  let x: Partial<Stamp> | null;
  try {
    x = JSON.parse(text) as Partial<Stamp> | null;
  } catch {
    return { error: `/${STAMP_FILE} is not JSON` }; // e.g. explore answers a missing file with its page
  }
  const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) > 0;
  if (!x || typeof x.content !== 'string' || !/^[0-9a-f]{64}$/.test(x.content) || !count(x.run) || !count(x.run_id) || !count(x.attempt))
    return { error: `/${STAMP_FILE} is not a deploy stamp` };
  return { content: x.content, run: x.run, run_id: x.run_id, attempt: x.attempt, commit: String(x.commit ?? '') };
}

/** The live stamp. The query keeps any cache on the way from answering with an old one. */
export async function fetchStamp(origin: string, nonce: string): Promise<Stamp | { error: string }> {
  try {
    const r = await fetch(`${origin}/${STAMP_FILE}?at=${encodeURIComponent(nonce)}`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30_000) });
    if (r.status !== 200) return { error: `/${STAMP_FILE} answers ${r.status}` };
    return parseStamp(await r.text());
  } catch (e) {
    return { error: message(e) };
  }
}

export interface GitHub {
  api: string;
  repo: string;
  token: string;
}

async function actions<T>(gh: GitHub, path: string): Promise<T> {
  const r = await fetch(`${gh.api}/repos/${gh.repo}/actions/${path}`, {
    headers: { accept: 'application/vnd.github+json', ...(gh.token ? { authorization: `Bearer ${gh.token}` } : {}) },
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`GitHub answers ${r.status}`);
  return (await r.json()) as T;
}

/** The site's deploy job in a run (`runs/<id>` for its latest attempt, `runs/<id>/attempts/<n>` for one of them): true when it succeeded, or why not. */
export async function jobSucceeded(gh: GitHub, run: string, site: Site): Promise<true | string> {
  const { jobs } = await actions<{ jobs: { name: string; conclusion: string | null }[] }>(gh, `${run}/jobs?per_page=100`);
  const job = jobs.find((j) => j.name === jobName(site));
  if (!job) return `the run has no job "${jobName(site)}"`;
  return job.conclusion === 'success' || `its job ended as ${job.conclusion ?? 'unfinished'}`;
}

export async function newerRun(gh: GitHub, run: number, site: Site): Promise<number | null> {
  const { workflow_runs: runs } = await actions<{ workflow_runs: { id: number; run_number: number; event: string }[] }>(gh, 'workflows/sites.yml/runs?branch=main&per_page=30');
  for (const r of runs)
    if (r.run_number > run && r.event !== 'pull_request' && (await jobSucceeded(gh, `runs/${r.id}`, site)) === true) return r.run_number;
  return null;
}

/** The Worker script exactly as Wrangler would upload it, or null for a site of static files alone. */
function bundledWorker(site: Site, config: string): Buffer | null {
  if (!readConfig(config).main) return null;
  const dir = mkdtempSync(join(tmpdir(), 'worker-'));
  try {
    execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '--outdir', dir], { cwd: join(ROOT, APPS[site]), stdio: ['ignore', 'ignore', 'inherit'] });
    const js = readdirSync(dir).filter((f) => f !== 'README.md' && !f.endsWith('.map')).sort(); // the README holds the time
    if (!js.length) throw new Error(`${site}: the dry run wrote no script`);
    return Buffer.concat(js.flatMap((f) => [Buffer.from(`${f}\n`), readFileSync(join(dir, f))]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const env = (k: string): string => {
    const v = process.env[k];
    if (!v) throw new Error(`${k} is not set`);
    return v;
  };
  const site = siteArg(process.argv[process.argv.indexOf('--site') + 1]);
  const dist = join(ROOT, 'dist', site);
  const config = configFile(site);
  if (!config) throw new Error(`${site}: no Wrangler config`);
  const worker = bundledWorker(site, config);
  const wrangler = (JSON.parse(readFileSync(join(ROOT, 'node_modules/wrangler/package.json'), 'utf8')) as { version: string }).version;
  const built: Stamp = {
    content: contentHash(dist, { config: readFileSync(config), wrangler, ...(worker ? { worker } : {}) }),
    run: Number(env('GITHUB_RUN_NUMBER')),
    run_id: Number(env('GITHUB_RUN_ID')),
    attempt: Number(env('GITHUB_RUN_ATTEMPT')),
    commit: env('GITHUB_SHA'),
  };
  const live = await fetchStamp(`https://${WORKERS[site].host}`, `${built.run_id}-${built.attempt}`);
  const gh: GitHub = { api: process.env['GITHUB_API_URL'] ?? 'https://api.github.com', repo: env('GITHUB_REPOSITORY'), token: process.env['GITHUB_TOKEN'] ?? '' };
  const { deploy, why } = await decide(built, live, process.argv.includes('--force'), {
    jobOk: (s) => jobSucceeded(gh, `runs/${s.run_id}/attempts/${s.attempt}`, site),
    newerRun: (run) => newerRun(gh, run, site),
  });

  if (deploy) writeFileSync(join(dist, STAMP_FILE), JSON.stringify(built) + '\n');
  const line = `${WORKERS[site].worker}: ${deploy ? 'deploy' : 'skip'}, ${why}`;
  console.log(process.env['GITHUB_ACTIONS'] ? `::notice::${line}` : line);
  console.log(`content ${built.content}`);
  if (process.env['GITHUB_STEP_SUMMARY']) appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `${line}\n`);
  if (process.env['GITHUB_OUTPUT']) appendFileSync(process.env['GITHUB_OUTPUT'], `deploy=${deploy}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
