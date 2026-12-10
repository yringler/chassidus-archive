/** Bundles the framework's browser code with Web Awesome into /_shared/ms.<hash>.js. */
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { join } from 'node:path';
import { FRAMEWORK_DIR } from './paths';

export async function bundleClient(): Promise<{ name: string; code: Uint8Array }> {
  const r = await build({
    entryPoints: [join(FRAMEWORK_DIR, 'client/main.ts')],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    legalComments: 'none',
    logLevel: 'warning',
  });
  const out = r.outputFiles[0];
  if (!out) throw new Error('esbuild produced nothing');
  const h = createHash('sha256').update(out.contents).digest('hex').slice(0, 10);
  return { name: `ms.${h}.js`, code: out.contents };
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
