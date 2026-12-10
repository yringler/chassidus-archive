/**
 * The adapter over @tlt/ui (package U1): the only file of the landing page that imports it,
 * so a change in U1's interface is fixed here. What the page takes from U1:
 *
 * - Web Awesome's style sheets, inlined, with the Awesome theme's remote font import
 *   stripped (`inlineImports`) and unused palette hues removed (`pruneHues`);
 * - the token files of the three main sites and the shared and home layers;
 * - the self-hosted font subsets (`fontFiles`, `fontFaceCss`);
 * - the language snippet and switch (`langSnippet`, `langSwitchHtml`, `cspHash`).
 *
 * The landing page composes its own sheet instead of using `siteCss('home')`, because its
 * cards are drawn in other identities: the archive's and the explorer's tokens, and every
 * theme, palette and brand hue the mini-site registry's cards name (stack.md#identities).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { transform } from 'esbuild';
import { cspHash, fontFiles, inlineImports, pruneHues, UI_ROOT } from '@tlt/ui/node';
import { langSnippet, langSwitchHtml, type LangPolicy } from '@tlt/ui/lang';
import type { RegistryEntry } from '@tlt/data/types';

export { cspHash, fontFiles, langSnippet, langSwitchHtml };
export type { LangPolicy };

const require = createRequire(import.meta.url);
const WA_STYLES = join(dirname(require.resolve('@awesome.me/webawesome/package.json')), 'dist/styles');

/** `<html>` classes (stack.md#identities). */
export const HOME_CLASSES = 'wa-theme-default wa-palette-default wa-brand-blue shiurim-home';
/** The two site cards, each in its site's identity. */
export const ARCHIVE_CARD_CLASSES = 'wa-theme-default wa-palette-default wa-brand-indigo wa-neutral-gray shiurim-archive';
export const EXPLORE_CARD_CLASSES =
  'wa-theme-awesome wa-palette-bright wa-brand-purple wa-neutral-indigo wa-warning-yellow wa-dark shiurim-explore';

const BASE_HUES = ['blue', 'gray', 'green', 'yellow', 'red', 'indigo', 'purple'];

function tokens(site: 'home' | 'archive' | 'explore'): string {
  const css = readFileSync(join(UI_ROOT, `tokens/${site}.css`), 'utf8');
  // A site card follows the page into dark mode: `.shiurim-archive.wa-dark` also applies
  // to a card inside a dark page.
  return site === 'archive' ? css.replace(/\.shiurim-archive\.wa-dark\b/g, '.shiurim-archive.wa-dark, .wa-dark .shiurim-archive') : css;
}

/**
 * The page's one style sheet, minified: Web Awesome (layers, the themes and palettes in
 * use, native styles), fonts, the three token files, U1's shared and home layers, then
 * the landing page's own layer.
 */
export interface FontAsset {
  family: string;
  /** Source file. */
  from: string;
  /** Served path, with a content hash in the name. */
  path: string;
  range: string;
}

/** `@font-face` rules for the self-hosted subsets at their hashed paths, `font-display: swap`. */
export function fontFaceRules(fonts: FontAsset[]): string {
  return fonts
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";font-style:normal;font-display:swap;font-weight:300 900;` +
        `src:url(${f.path}) format("woff2");unicode-range:${f.range}}`,
    )
    .join('\n');
}

export async function pageCss(cards: RegistryEntry[], ownCss: string, fonts: FontAsset[]): Promise<string> {
  const themes = new Set<string>(['default', 'awesome', ...cards.map((c) => c.card.wa.theme)]);
  const palettes = new Set<string>(cards.map((c) => c.card.wa.palette));
  const hues = new Set<string>([...BASE_HUES, ...cards.map((c) => c.card.wa.brand)]);
  const seen = new Set<string>();
  const parts = [inlineImports(join(WA_STYLES, 'layers.css'), seen), '@layer tlt;'];
  for (const th of ['default', 'awesome', 'shoelace']) if (themes.has(th)) parts.push(inlineImports(join(WA_STYLES, `themes/${th}.css`), seen));
  for (const pa of ['default', 'bright', 'shoelace']) if (palettes.has(pa)) parts.push(inlineImports(join(WA_STYLES, `color/palettes/${pa}.css`), seen));
  parts.push(
    inlineImports(join(WA_STYLES, 'native.css'), seen),
    fontFaceRules(fonts),
    tokens('home'),
    tokens('archive'),
    tokens('explore'),
    readFileSync(join(UI_ROOT, 'styles/shared.css'), 'utf8'),
    readFileSync(join(UI_ROOT, 'styles/home.css'), 'utf8'),
    ownCss,
  );
  const css = pruneHues(parts.join('\n'), [...hues]);
  if (/url\(\s*['"]?(https?:)?\/\//i.test(css.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) {
    throw new Error('@tlt/home: the style sheet refers to a remote URL');
  }
  return (await transform(css, { loader: 'css', minify: true, legalComments: 'none' })).code;
}

/** Bundles and minifies a browser entry into one IIFE (for an inline `<script>`). */
export async function bundleScript(entry: string): Promise<string> {
  const { build } = await import('esbuild');
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    legalComments: 'none',
  });
  return r.outputFiles[0]!.text.trim();
}
