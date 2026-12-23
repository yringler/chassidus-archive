/**
 * Builds the archive's client scripts with esbuild (package A3). Called by the generator
 * (A1) once per build:
 *
 *   const assets = await buildClient({ outdir: 'dist/archive/assets' });
 *   assets.files['boot.js'] // → '/assets/boot.3F9C1A2B.js', the one tag every page carries
 *
 * Output: `boot.<hash>.js` (the entry), chunks `c.<hash>.js` it imports on demand (filter,
 * sections, today, search, nav, the Web Awesome drawer and their shared code), and the classic worker
 * `search.worker.<hash>.js`. File names are content-hashed, so they can be served
 * `immutable` (stack.md `_headers`). Nothing else is written.
 */
import { build, type Metafile } from 'esbuild';
import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SiteConfig } from '@tlt/data/types';

const HERE = dirname(fileURLToPath(import.meta.url));

export interface ClientBuildOptions {
  /** Folder to write into (created if missing). */
  outdir: string;
  /** URL path of `outdir` on the site. Default `/assets/`. */
  publicPath?: string;
  /** Default true. */
  minify?: boolean;
}

export interface ClientBuild {
  /** Logical name → URL path: `boot.js` and `search.worker.js`. */
  files: Record<string, string>;
  /** Every file written, relative to `outdir`. */
  written: string[];
  /** esbuild's metafiles (main build, worker build), for the size test. */
  meta: { main: Metafile; worker: Metafile };
}

/** The source modules, for tests: `client/<name>.ts`. */
export const SOURCES = ['boot', 'nav', 'filter', 'search', 'search.worker', 'today', 'wa', 'sections', 'seek', 'live', 'inside', 'ai'] as const;

export async function buildClient(opts: ClientBuildOptions): Promise<ClientBuild> {
  const pub = (opts.publicPath ?? '/assets/').replace(/\/?$/, '/');
  const common = {
    bundle: true,
    minify: opts.minify ?? true,
    write: true as const,
    metafile: true as const,
    outdir: opts.outdir,
    target: ['es2022', 'chrome111', 'firefox115', 'safari16.4'],
    legalComments: 'none' as const,
    logLevel: 'warning' as const,
    charset: 'utf8' as const,
  };
  // Where the language and the "AI notes" setting are kept (client/ai.ts).
  const { ui } = JSON.parse(readFileSync(join(HERE, '../../../../config/site.json'), 'utf8')) as SiteConfig;
  const w = await build({
    ...common,
    entryPoints: { 'search.worker': join(HERE, 'search.worker.ts') },
    entryNames: '[name].[hash]',
    format: 'iife',
  });
  const workerFile = basename(Object.keys(w.metafile.outputs).find((f) => f.endsWith('.js'))!);
  const m = await build({
    ...common,
    entryPoints: { boot: join(HERE, 'boot.ts') },
    entryNames: '[name].[hash]',
    chunkNames: 'c.[hash]',
    format: 'esm',
    splitting: true,
    define: { __WORKER_URL__: JSON.stringify(pub + workerFile), __UI_POLICY__: JSON.stringify(JSON.stringify(ui)) },
  });
  const outs = (mf: Metafile) => Object.keys(mf.outputs).filter((f) => !f.endsWith('.map'));
  const boot = outs(m.metafile).find((f) => m.metafile.outputs[f]!.entryPoint?.endsWith('boot.ts'))!;
  return {
    files: { 'boot.js': pub + basename(boot), 'search.worker.js': pub + workerFile },
    written: [...outs(m.metafile), ...outs(w.metafile)].map((f) => basename(f)),
    meta: { main: m.metafile, worker: w.metafile },
  };
}
