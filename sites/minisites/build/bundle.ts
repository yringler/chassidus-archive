/** Bundles the framework's browser code with Web Awesome into /_shared/ms.<hash>.js. */
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { basename, join } from 'node:path';
import { FRAMEWORK_DIR } from './paths';

export async function bundleClient(): Promise<{ name: string; code: Uint8Array; chunks: { name: string; code: Uint8Array }[] }> {
  // Code splitting: code loaded by a dynamic import (the family-app player bridge, which only runs
  // inside the family app) goes to its own `ms.<name>-<hash>.js` chunk, not into the shared bundle.
  const r = await build({
    entryPoints: [join(FRAMEWORK_DIR, 'client/main.ts')],
    bundle: true,
    splitting: true,
    outdir: '/_shared',
    chunkNames: 'ms.[name]-[hash]',
    minify: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    legalComments: 'none',
    logLevel: 'warning',
  });
  const main = r.outputFiles.find((f) => basename(f.path) === 'main.js');
  if (!main) throw new Error('esbuild produced nothing');
  const chunks = r.outputFiles.filter((f) => f !== main).map((f) => ({ name: basename(f.path), code: f.contents }));
  const h = createHash('sha256').update(main.contents).digest('hex').slice(0, 10);
  return { name: `ms.${h}.js`, code: main.contents, chunks };
}

/** The framework alone (without Web Awesome), for the size report. */
export async function bundleFrameworkOnly(): Promise<number> {
  const r = await build({
    entryPoints: [join(FRAMEWORK_DIR, 'client/main.ts')],
    bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, logLevel: 'silent',
    plugins: [{ name: 'no-wa', setup(b) { b.onResolve({ filter: /^@awesome\.me\/webawesome|\/wa$|^@tlt\/ui\/icons$/ }, (a) => ({ path: a.path, external: true })); } }],
  });
  return r.outputFiles[0]?.contents.length ?? 0;
}
