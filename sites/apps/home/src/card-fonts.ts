/**
 * The fonts that mini-site cards name in their tokens (`--wa-font-family-heading: "Suez One", serif`).
 * They are self-hosted from the same @fontsource packages the mini-sites use (the list is
 * `minisites/shared/fonts/fonts.json`, read only): one woff2 per subset (Hebrew, Latin), so a file
 * downloads only when a card that uses it is drawn with a glyph in its range. A family the list
 * does not have is left to the card's generic fallback (`serif`, `sans-serif`), which every token
 * value carries (`isSafeCssValue` in render.ts), and named in the build log.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { RegistryEntry } from '@tlt/data/types';

interface FontEntry {
  family: string;
  package: string;
  css: string[];
}

export interface CardFont {
  family: string;
  file: string;
  from: string;
  range: string;
}

const require = createRequire(import.meta.url);
const BLOCK_RE = /\/\*\s*([^*]+?)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;

/** The first family named in a card's font custom properties. */
export function cardFamilies(cards: RegistryEntry[]): string[] {
  const out = new Set<string>();
  for (const c of cards)
    for (const [k, v] of Object.entries(c.card.vars)) {
      if (!/font-family|font/.test(k)) continue;
      const m = /^\s*["']?([^"',]+?)["']?\s*(,|$)/.exec(v);
      if (m && !/^(serif|sans-serif|monospace|system-ui|cursive|inherit|var\()/.test(m[1]!)) out.add(m[1]!);
    }
  return [...out];
}

/**
 * The Hebrew and Latin files of each family (the variable file, else the heaviest static
 * weight up to 700: card headings are bold). `have` lists families the page already loads.
 */
export function cardFonts(families: string[], registryPath: string, have: Set<string>): { fonts: CardFont[]; missing: string[] } {
  const fonts: CardFont[] = [];
  const missing: string[] = [];
  const reg = existsSync(registryPath) ? (JSON.parse(readFileSync(registryPath, 'utf8')) as Record<string, FontEntry | string>) : {};
  const byFamily = new Map(Object.values(reg).flatMap((v) => (typeof v === 'object' ? [[v.family, v] as const] : [])));
  for (const family of families) {
    if (have.has(family)) continue;
    const e = byFamily.get(family);
    let dir: string | null = null;
    try {
      dir = e ? dirname(require.resolve(`${e.package}/package.json`)) : null;
    } catch {
      dir = null;
    }
    if (!e || !dir) {
      missing.push(family);
      continue;
    }
    const sheet = e.css.includes('wght.css') ? 'wght.css' : [...e.css].filter((s) => Number.parseInt(s, 10) <= 700).sort().pop() ?? e.css[0]!;
    const src = readFileSync(join(dir, sheet), 'utf8');
    for (const m of src.matchAll(BLOCK_RE)) {
      const name = m[1]!;
      if (!/-(hebrew|latin)-/.test(name) || /latin-ext/.test(name)) continue;
      const file = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(m[2]!)?.[1];
      const range = /unicode-range:\s*([^;]+);/.exec(m[2]!)?.[1]?.trim();
      if (file && range) fonts.push({ family, file, from: join(dir, 'files', file), range });
    }
  }
  return { fonts, missing };
}
