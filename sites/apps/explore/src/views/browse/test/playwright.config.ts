/**
 * The Browse view's browser tests (X3), on X1's setup (`apps/explore/playwright.config.ts`:
 * wrangler dev over dist/explore). With `TLT_BROWSE_BASE` (e.g. http://127.0.0.1:8847, any
 * server of a build of the app with /data/v1/ from the real data) no server is started.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import base from '../../../../playwright.config';

const external = process.env['TLT_BROWSE_BASE'];
const { webServer, ...rest } = base;

export default defineConfig({
  ...rest,
  testDir: '.',
  testMatch: '*.pw.ts',
  workers: 1,
  outputDir: join(tmpdir(), 'tlt-browse-results'),
  use: { ...base.use, ...(external ? { baseURL: external } : {}) },
  ...(external || !webServer ? {} : { webServer }),
});
