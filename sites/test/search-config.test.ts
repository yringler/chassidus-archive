import { expect, it } from 'vitest';
import { join } from 'node:path';
import { readConfig, ROOT, SITE } from './wrangler-config';

it('the Worker has the name and the host of config/site.json', () => {
  const w = readConfig(join(ROOT, 'apps/search/wrangler.jsonc'));
  expect(w.name).toBe(SITE.search?.worker);
  expect(w.routes).toEqual([{ pattern: SITE.search?.host, custom_domain: true }]);
});
