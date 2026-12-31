/**
 * Size budgets of the archive's client scripts (concept-static.md, "JavaScript on the page"),
 * gzip -9 of the built files. A feature's size is its chunk plus every chunk it imports
 * statically (shared code included); boot.js is already on the page and not counted again.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Metafile } from 'esbuild';
import { buildClient, type ClientBuild } from '../build';

const KB = 1024;
const BUDGET: Record<string, number> = {
  'boot.ts': 0.5 * KB, // not in the doc's table: the loader every page carries
  'nav.ts': 3 * KB,
  'filter.ts': 3 * KB,
  // the doc's 6 KB, plus 200 bytes for one status line with the search inside classes, in two languages (docs/transcript-features.md#search)
  'search.ts+worker': 6.2 * KB,
  // the doc's 1 KB, plus 50 bytes to read hebcal's flags (`LuachEvent.kinds`) instead of matching event text,
  // plus 150 for Tanya Yomi's portion and the whole chapters it is part of (pipeline d1-10; the words are in the page, `#today-l`)
  'today.ts': 1.2 * KB,
  'sections.ts': 0.6 * KB, // open the group a link points at, "Expand all"
  'seek.ts': 0.3 * KB, // a part's time link plays the page's player from there (zichronos installments)
  'live.ts': 0.8 * KB, // marks the part of a class being heard (docs/transcript-features.md)
  'inside.ts': 7 * KB, // moments inside classes, on /search only (with search.ts, which it stands in); 6 before partial matches and the search by meaning
  'ai.ts': 1.6 * KB, // the "AI notes" setting, on every page (docs/ai-notes-ux.md)
  'wa.ts': 48 * KB, // stack.md: "about 41 KB for the first component" (the drawer is 43 KB)
};

let dir: string;
let b: ClientBuild;
const gz = (f: string) => gzipSync(readFileSync(join(dir, basename(f))), { level: 9 }).length;

/** gzip bytes of the output whose entry point is `name` and of its static imports. */
function closure(mf: Metafile, name: string): number {
  const outs = mf.outputs;
  const start = Object.keys(outs).find((f) => outs[f]!.entryPoint?.endsWith('/' + name));
  if (!start) throw new Error(`no output for ${name}`);
  const seen = new Set<string>();
  const walk = (f: string) => {
    if (seen.has(f)) return;
    seen.add(f);
    for (const i of outs[f]!.imports) if (i.kind === 'import-statement' && outs[i.path]) walk(i.path);
  };
  walk(start);
  return [...seen].reduce((s, f) => s + gz(f), 0);
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'a3-size-'));
  b = await buildClient({ outdir: dir });
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('client script budgets (gzip -9)', () => {
  it('each feature stays inside its budget', () => {
    const size: Record<string, number> = {
      'boot.ts': closure(b.meta.main, 'boot.ts') - 0,
      'nav.ts': closure(b.meta.main, 'nav.ts'),
      'filter.ts': closure(b.meta.main, 'filter.ts'),
      'search.ts+worker': closure(b.meta.main, 'search.ts') + closure(b.meta.worker, 'search.worker.ts'),
      'today.ts': closure(b.meta.main, 'today.ts'),
      'sections.ts': closure(b.meta.main, 'sections.ts'),
      'seek.ts': closure(b.meta.main, 'seek.ts'),
      'live.ts': closure(b.meta.main, 'live.ts'),
      'inside.ts': closure(b.meta.main, 'inside.ts'),
      'ai.ts': closure(b.meta.main, 'ai.ts'),
      'wa.ts': closure(b.meta.main, 'wa.ts'),
    };
    console.table(Object.fromEntries(Object.entries(size).map(([k, v]) => [k, { bytes: v, budget: BUDGET[k] }])));
    for (const [k, v] of Object.entries(size)) expect(v, k).toBeLessThanOrEqual(BUDGET[k]!);
  });

  it('boot.js imports nothing statically, so a plain page view runs only it', () => {
    const outs = b.meta.main.outputs;
    const boot = Object.keys(outs).find((f) => outs[f]!.entryPoint?.endsWith('/boot.ts'))!;
    expect(outs[boot]!.imports.filter((i) => i.kind === 'import-statement')).toEqual([]);
  });

  it('names the files A1 links and hashes them', () => {
    expect(b.files['boot.js']).toMatch(/^\/assets\/boot\.[A-Z0-9]{8}\.js$/);
    expect(b.files['search.worker.js']).toMatch(/^\/assets\/search\.worker\.[A-Z0-9]{8}\.js$/);
    // The worker URL is baked into the search chunk.
    const search = Object.keys(b.meta.main.outputs).find((f) => b.meta.main.outputs[f]!.entryPoint?.endsWith('/search.ts'))!;
    expect(readFileSync(join(dir, basename(search)), 'utf8')).toContain(b.files['search.worker.js']);
  });

  it('no bundle refers to a remote host it could fetch from', () => {
    for (const f of b.written) {
      const js = readFileSync(join(dir, f), 'utf8');
      // Web Awesome's icon library code names the Font Awesome kit host; registerLocalIcons
      // replaces the default library and the CSP forbids other hosts. Our own code has none.
      if (/^c\./.test(f) && js.includes('wa-drawer')) continue;
      expect(js, f).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    }
  });
});
