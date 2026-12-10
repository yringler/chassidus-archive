import { defineConfig } from 'vitest/config';

// One test run over every workspace package. A package that needs its own
// environment (happy-dom, the Svelte plugin) adds a vitest.config.ts in its folder.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/*', 'minisites'],
    passWithNoTests: true,
  },
});
