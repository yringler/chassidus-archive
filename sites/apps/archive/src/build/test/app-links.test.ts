import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { loadModel } from '../model';
import { writeAppLinks } from '../app-links';
import { writeHeaders } from '../site-files';

const SITES = join(import.meta.dirname, '../../../../..');

it('says which app opens the recording pages, as JSON', () => {
  const out = mkdtempSync(join(tmpdir(), 'app-links-'));
  try {
    writeAppLinks(out);
    writeHeaders(out, loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config')), '');
    const read = (name: string) => JSON.parse(readFileSync(join(out, '.well-known', name), 'utf8'));
    const [android] = read('assetlinks.json');
    expect(android.relation).toEqual(['delegate_permission/common.handle_all_urls']);
    for (const key of android.target.sha256_cert_fingerprints) expect(key).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    expect(read('apple-app-site-association').applinks.details[0].components).toEqual([{ '/': '/r/*' }]);
    expect(readFileSync(join(out, '_headers'), 'utf8')).toContain('/.well-known/apple-app-site-association\n  Content-Type: application/json\n');
  } finally {
    rmSync(out, { recursive: true });
  }
});
