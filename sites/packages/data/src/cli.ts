/**
 * `npm run build:data [-- --fixture]` and `npm run verify`.
 *
 * P0 scaffold: `build --fixture` copies the hand-made fixture to `dist/data/v1/`.
 * Package D1 replaces the real build and verify with the pipeline.
 */
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sitesRoot = resolve(here, '../../..');
const fixture = resolve(here, '../fixtures/v1');
const out = resolve(sitesRoot, 'dist/data/v1');

function copyFixture(): void {
  if (existsSync(out)) rmSync(out, { recursive: true });
  cpSync(fixture, out, { recursive: true });
  console.log(`fixture copied to ${out}`);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'build' && args.includes('--fixture')) {
  copyFixture();
} else if (command === 'build' || command === 'verify') {
  console.error(`@tlt/data: "${command}" on the real data is not implemented yet (package D1). Use: npm run build:data -- --fixture`);
  process.exit(1);
} else {
  console.error('usage: cli.ts build [--fixture] | verify');
  process.exit(2);
}
