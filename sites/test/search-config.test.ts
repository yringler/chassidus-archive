import { expect, it } from 'vitest';
import { join } from 'node:path';
import { readConfig, ROOT, SITE } from './wrangler-config';

it('the Worker has the name and the two hosts of config/site.json', () => {
  const w = readConfig(join(ROOT, 'apps/search/wrangler.jsonc'));
  expect(w.name).toBe(SITE.search?.worker);
  expect(w.routes).toEqual([SITE.search?.host, SITE.mcp_host].map((pattern) => ({ pattern, custom_domain: true })));
});
