/**
 * The explorer's Vite configuration, as a function (run through tsx by scripts/build.ts and
 * scripts/dev.ts, because @tlt/ui/node is TypeScript in the workspace).
 *
 * The `tlt` plugin:
 * - injects config/site.json as `__TLT_SITE__` (no hostname is written in the code);
 * - puts the @tlt/ui explore stylesheet, fonts and icons under `/assets/ui/<hash>/`
 *   (content-hashed, so the immutable cache rule holds) and links the stylesheet;
 * - inlines the interface-language snippet at the top of `<head>` (its hash goes into the CSP);
 * - in dev, serves `/data/v1/` from `sites/dist/data/v1/` and the UI assets from memory.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { InlineConfig, Plugin } from 'vite';
import { NOTES_OFF_CSS } from '@tlt/ui/notes-setting';
import { STATS_SNIPPET, UI_ROOT, fontFiles, langSnippetFromConfig, siteCss } from '@tlt/ui/node';

export const APP_ROOT = resolve(fileURLToPath(import.meta.url), '../..');
export const SITES_ROOT = resolve(APP_ROOT, '../..');
/** `dist/data/v1/`, or `TLT_DATA_DIR` (another build of it, e.g. `build:data -- --out DIR`). */
export const DATA_SRC = process.env['TLT_DATA_DIR'] ? resolve(process.env['TLT_DATA_DIR']) : join(SITES_ROOT, 'dist/data/v1');
/** The class notes lie beside the data they were built with. */
export const NOTES_SRC = join(DATA_SRC, '../../notes/v1');
export const OUT_DIR = join(SITES_ROOT, 'dist/explore');

export function readSite(): unknown {
  return JSON.parse(readFileSync(join(SITES_ROOT, 'config/site.json'), 'utf8'));
}

export interface UiAssets {
  base: string;
  /** path under base → bytes */
  files: Map<string, Buffer>;
  snippet: string;
  hash: string;
}

export async function uiAssets(): Promise<UiAssets> {
  const css = Buffer.from((await siteCss('explore', { fontBase: '../fonts' })) + NOTES_OFF_CSS);
  const files = new Map<string, Buffer>([['css/explore.css', css]]);
  for (const f of fontFiles()) files.set(`fonts/${f.file}`, readFileSync(f.from));
  const icons = join(UI_ROOT, 'icons');
  for (const f of readdirSync(icons).sort()) if (f.endsWith('.svg')) files.set(`icons/${f}`, readFileSync(join(icons, f)));
  const h = createHash('sha256');
  for (const [k, v] of [...files].sort(([a], [b]) => a.localeCompare(b))) h.update(k).update(v);
  const { snippet, hash } = langSnippetFromConfig(join(SITES_ROOT, 'config/site.json'));
  return { base: `/assets/ui/${h.digest('hex').slice(0, 10)}`, files, snippet, hash };
}

const MIME: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

function tltPlugin(ui: UiAssets): Plugin {
  return {
    name: 'tlt',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html
          .replace('<!--tlt:lang-->', `<script>${ui.snippet}</script>\n    <script>${STATS_SNIPPET}</script>`)
          .replace(
            '<!--tlt:css-->',
            `<link rel="stylesheet" href="${ui.base}/css/explore.css">\n    ` +
              `<link rel="preload" href="${ui.base}/fonts/rubik-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>`,
          ),
    },
    generateBundle() {
      for (const [p, b] of ui.files) this.emitFile({ type: 'asset', fileName: `${ui.base.slice(1)}/${p}`, source: b });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!;
        if (url.startsWith(ui.base + '/')) {
          const b = ui.files.get(url.slice(ui.base.length + 1));
          if (!b) return next();
          res.setHeader('Content-Type', MIME[extname(url)] ?? 'application/octet-stream');
          res.end(b);
          return;
        }
        if (url.startsWith('/notes/v1/')) {
          const f = join(NOTES_SRC, decodeURIComponent(url.slice('/notes/v1/'.length)));
          if (!f.startsWith(NOTES_SRC) || !existsSync(f) || !statSync(f).isFile()) return next();
          res.setHeader('Content-Type', 'application/json');
          res.end(readFileSync(f));
          return;
        }
        if (url.startsWith('/data/v1/')) {
          const f = join(DATA_SRC, decodeURIComponent(url.slice('/data/v1/'.length)));
          if (!f.startsWith(DATA_SRC) || !existsSync(f) || !statSync(f).isFile()) return next();
          res.setHeader('Content-Type', MIME[extname(f)] ?? 'application/octet-stream');
          res.end(readFileSync(f));
          return;
        }
        next();
      });
    },
  };
}

export async function viteConfig(mode: 'production' | 'development'): Promise<{ config: InlineConfig; ui: UiAssets }> {
  const ui = await uiAssets();
  const config: InlineConfig = {
    configFile: false,
    root: APP_ROOT,
    mode,
    appType: 'spa',
    publicDir: false,
    logLevel: 'warn',
    plugins: [svelte(), tltPlugin(ui)],
    define: {
      __TLT_SITE__: JSON.stringify(readSite()),
      __TLT_UI_BASE__: JSON.stringify(ui.base),
    },
    resolve: { conditions: ['browser'] },
    worker: { format: 'es' },
    build: {
      outDir: OUT_DIR,
      emptyOutDir: true,
      target: 'es2022',
      assetsDir: 'assets',
      modulePreload: { polyfill: false },
      reportCompressedSize: false,
      manifest: true,
      chunkSizeWarningLimit: 600,
    },
    server: { port: 5173, strictPort: false },
  };
  return { config, ui };
}
