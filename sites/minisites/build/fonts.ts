/**
 * Self-hosted fonts: for each font id a site uses, the hebrew and latin @font-face rules
 * of its @fontsource package, renamed to the plain family name and pointed at
 * /_shared/fonts/<file>. The files are copied once for the whole collection.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NODE_MODULES, SHARED_DIR } from './paths';

export interface FontEntry { family: string; package: string; css: string[] }

export function fontRegistry(): Record<string, FontEntry> {
  const j = JSON.parse(readFileSync(join(SHARED_DIR, 'fonts/fonts.json'), 'utf8')) as Record<string, FontEntry | string>;
  const out: Record<string, FontEntry> = {};
  for (const [k, v] of Object.entries(j)) if (typeof v === 'object') out[k] = v;
  return out;
}

export interface FontFaces {
  css: string;
  /** woff2 files used: name → absolute source path. */
  files: Map<string, string>;
  /** The hebrew files (for preloading the heading font). */
  hebrew: string[];
}

const BLOCK_RE = /\/\*\s*([^*]+?)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;

export function fontFaces(ids: string[]): FontFaces {
  const reg = fontRegistry();
  const files = new Map<string, string>();
  const hebrew: string[] = [];
  let css = '';
  for (const id of ids) {
    const f = reg[id];
    if (!f) throw new Error(`font ${id} is not in shared/fonts/fonts.json`);
    const dir = join(NODE_MODULES, f.package);
    for (const sheet of f.css) {
      const path = join(dir, sheet);
      if (!existsSync(path)) throw new Error(`font ${id}: ${path} is missing`);
      const src = readFileSync(path, 'utf8');
      for (const m of src.matchAll(BLOCK_RE)) {
        const name = m[1] as string;
        if (!/-(hebrew|latin)-/.test(name) || /latin-ext/.test(name)) continue;
        let body = m[2] as string;
        const url = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(body);
        if (!url) continue;
        const file = url[1] as string;
        files.set(file, join(dir, 'files', file));
        if (name.includes('-hebrew-')) hebrew.push(file);
        body = body.replace(/font-family:[^;]+;/, `font-family: '${f.family}';`).replace(/url\(\.\/files\//, 'url(/_shared/fonts/');
        css += `@font-face {${body.replace(/\s+/g, ' ').trim()}}\n`;
      }
    }
  }
  return { css, files, hebrew };
}

export function copyFonts(files: Map<string, string>, outShared: string): void {
  const dir = join(outShared, 'fonts');
  mkdirSync(dir, { recursive: true });
  for (const [name, src] of files) copyFileSync(src, join(dir, name));
}
