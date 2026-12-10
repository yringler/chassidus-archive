import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  define: {
    __TLT_SITE__: readFileSync(join(__dirname, '../../config/site.json'), 'utf8'),
    __TLT_UI_BASE__: JSON.stringify('/assets/ui/test'),
  },
  resolve: { conditions: ['browser'] },
  test: {
    name: '@tlt/explore',
    environment: 'happy-dom',
    include: ['test/unit/**/*.test.ts'],
  },
});
