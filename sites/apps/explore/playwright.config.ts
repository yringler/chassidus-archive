import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, defineConfig } from '@playwright/test';

/**
 * Browser tests of the built explorer, served by `wrangler dev` (the real asset handling,
 * SPA fallback included). Build first: `npm run build:explore` (TLT_DATA_DIR picks another
 * data build). Port: TLT_EXPLORE_PORT, default 8794.
 * The Chromium: Playwright's own when installed, else TLT_CHROMIUM, else the newest under
 * PLAYWRIGHT_BROWSERS_PATH (nothing is downloaded).
 */
function chromiumPath(): string | undefined {
  if (process.env['TLT_CHROMIUM']) return process.env['TLT_CHROMIUM'];
  if (existsSync(chromium.executablePath())) return undefined;
  const root = process.env['PLAYWRIGHT_BROWSERS_PATH'];
  if (!root || !existsSync(root)) return undefined;
  const dir = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
  const exe = dir && join(root, dir, 'chrome-linux64/chrome');
  return exe && existsSync(exe) ? exe : undefined;
}
const executablePath = chromiumPath();
const port = Number(process.env['TLT_EXPLORE_PORT'] ?? 8794);

export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '*.pw.ts',
  reporter: 'list',
  timeout: 60_000,
  workers: 2,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
    serviceWorkers: 'block',
    launchOptions: {
      args: ['--autoplay-policy=no-user-gesture-required'],
      ...(executablePath && { executablePath }),
    },
  },
  webServer: {
    command: `test -f ../../dist/explore/index.html || npx tsx scripts/build.ts; npx wrangler dev --port ${port} --ip 127.0.0.1`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
