import { defineConfig } from 'vitest/config';

// Unit tests run in happy-dom; the browser tests (test/e2e/*.pw.ts) run under Playwright.
export default defineConfig({
  test: {
    name: '@tlt/ui',
    environment: 'happy-dom',
    include: ['test/unit/**/*.test.ts'],
  },
});
