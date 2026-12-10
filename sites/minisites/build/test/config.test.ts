import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG_DIR, MINI_ROOT } from '../paths';

describe('wrangler.jsonc matches config/site.json', () => {
  it('has the worker name and custom-domain host from sites.mini', () => {
    const raw = readFileSync(join(MINI_ROOT, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    const w = JSON.parse(raw) as { name: string; routes: { pattern: string; custom_domain?: boolean }[] };
    const mini = (JSON.parse(readFileSync(join(CONFIG_DIR, 'site.json'), 'utf8')) as { sites: { mini: { worker: string; host: string; aliases: string[] } } }).sites.mini;
    expect(w.name).toBe(mini.worker);
    expect(w.routes.map((r) => r.pattern).sort()).toEqual([mini.host, ...mini.aliases].sort());
    for (const r of w.routes) expect(r.custom_domain).toBe(true);
  });
});
