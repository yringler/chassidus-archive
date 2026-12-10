/**
 * D2 acceptance: the whole package bundles to under 8 KB gzip. Also measures what typical
 * consumers load, against concept-static.md's budget of 6 KB for `search.js` + its worker.
 * esbuild comes from the workspace (installed for @tlt/ui, the archive and the mini-sites);
 * the test skips if it is not installed.
 */
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = resolve(import.meta.dirname, '../src');

type Build = (o: object) => Promise<{ outputFiles: { contents: Uint8Array }[] }>;
let build: Build | null = null;
try {
  build = ((await import('esbuild')) as unknown as { build: Build }).build;
} catch {
  build = null;
}

async function gz(contents: string): Promise<{ min: number; gzip: number }> {
  const r = await build!({
    stdin: { contents, resolveDir: src, loader: 'ts' },
    bundle: true, minify: true, format: 'esm', platform: 'neutral', target: 'es2022', write: false,
  });
  const code = r.outputFiles[0]!.contents;
  return { min: code.length, gzip: gzipSync(code, { level: 9 }).length };
}

describe.skipIf(!build)('bundle size (minified, gzip -9)', () => {
  it('whole package under 8 KB', async () => {
    const all = await gz(`export * from './index';`);
    console.log(`whole package: ${all.min} B min, ${all.gzip} B gzip`);
    expect(all.gzip).toBeLessThan(8 * 1024);
  });

  it('what pages load', async () => {
    const cases: Record<string, [string, number]> = {
      // A search worker: loader, normalizer, both searches, facets.
      'search worker': [`export { openData } from './load'; export * from './search'; export * from './facets';`, 6 * 1024],
      // A player page: playback resolution only.
      'player': [`export * from './play';`, 1024],
      // The explorer's Browse store: loader and facets.
      'browse store': [`export { openData } from './load'; export * from './facets'; export { normalize } from './normalize';`, 6 * 1024],
    };
    for (const [name, [code, budget]] of Object.entries(cases)) {
      const s = await gz(code);
      console.log(`${name}: ${s.min} B min, ${s.gzip} B gzip`);
      expect(s.gzip).toBeLessThan(budget);
    }
  });
});

describe('no Node or DOM-only APIs in src', () => {
  it('src imports nothing from node: and uses no process, Buffer, window or document', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    for (const f of readdirSync(src)) {
      const t = readFileSync(resolve(src, f), 'utf8');
      expect(t, f).not.toMatch(/from 'node:|\bprocess\.|\bBuffer\b|\bwindow\.|\bdocument\./);
    }
  });
});
