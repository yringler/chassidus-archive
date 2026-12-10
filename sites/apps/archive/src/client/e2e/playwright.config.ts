/**
 * A3 browser tests: `npx playwright test -c apps/archive/src/client/e2e/playwright.config.ts`
 * (from `sites/`). Needs `dist/data/v1/` (`npm run build:data`, or `-- --fixture`); set
 * `A3_DATA` to test another data folder.
 */
import { chromium, defineConfig } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Playwright's own Chromium when installed, else `TLT_CHROMIUM`, else the newest preinstalled headless shell (as packages/ui does). */
function chromiumPath(): string | undefined {
  if (process.env['TLT_CHROMIUM']) return process.env['TLT_CHROMIUM'];
  if (existsSync(chromium.executablePath())) return undefined;
  const root = process.env['PLAYWRIGHT_BROWSERS_PATH'];
  if (!root || !existsSync(root)) return undefined;
  const dir = readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
  const exe = dir && join(root, dir, 'chrome-headless-shell-linux64/chrome-headless-shell');
  return exe && existsSync(exe) ? exe : undefined;
}
const executablePath = chromiumPath();

const SERVE = fileURLToPath(new URL('./serve.ts', import.meta.url));

const PORT = 8791;
export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    ...(executablePath && { launchOptions: { executablePath } }),
  },
  outputDir: join(process.env['TMPDIR'] ?? '/tmp', 'a3-test-results'),
  webServer: {
    command: `npx tsx ${SERVE} ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
