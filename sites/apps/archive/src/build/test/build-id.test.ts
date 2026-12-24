/**
 * No page carries the data build id: a page that changes with every build is uploaded again on every deploy, and in the
 * footer that was all 85,000 of them (docs/deploy.md#uploads). Every route of the fixture is rendered here.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import type { PageModule } from '../contract';
import { createCtx } from '../ctx';
import { loadModel } from '../model';

const SITES = join(import.meta.dirname, '../../../../..');
const PAGES = join(import.meta.dirname, '../../pages');
/** One page each: the data page states the build; the search page passes it to `inside.ts`, whose files on explore are cached by it. */
const MAY = ['/about/data', '/search'];

it('no page but the data and search pages holds the build id', async () => {
  const model = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
  const urls = { get: (n: string) => `/assets/${n}`, has: () => true } as unknown as Map<string, string>;
  const ctx = createCtx(model, { urls, snippet: '', htmlClass: '', icon: () => '', langSwitch: '' });
  const found: string[] = [];
  let pages = 0;
  for (const f of readdirSync(PAGES).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) {
    const { default: mod } = (await import(pathToFileURL(join(PAGES, f)).href)) as { default: PageModule };
    for (const route of mod.routes(model)) {
      pages++;
      if (mod.render(route, model, ctx).includes(model.manifest.build)) found.push(route.path);
    }
  }
  expect(model.manifest.build).toMatch(/^[0-9a-f]{16}$/);
  expect(pages).toBeGreaterThan(100);
  expect(found.filter((p) => !MAY.includes(p))).toEqual([]);
  expect(found).toContain('/about/data');
});
