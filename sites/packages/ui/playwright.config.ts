import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, defineConfig } from '@playwright/test';

/**
 * The Chromium to use: Playwright's own build when it is installed, else `TLT_CHROMIUM`, else
 * the newest headless shell under PLAYWRIGHT_BROWSERS_PATH (a preinstalled browser of another
 * Playwright build; nothing here downloads one).
 */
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

// Browser tests of @tlt/ui against the built demo (the web server builds it first).
export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '*.pw.ts',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    browserName: 'chromium',
    launchOptions: {
      args: ['--autoplay-policy=no-user-gesture-required'],
      ...(executablePath && { executablePath }),
    },
  },
  webServer: {
    command: 'npx tsx scripts/build.ts && npx tsx scripts/serve.ts',
    url: 'http://localhost:4173/demo/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
