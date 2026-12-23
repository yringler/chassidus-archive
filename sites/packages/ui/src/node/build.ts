/**
 * Node-side build helpers of @tlt/ui (`import … from '@tlt/ui/node'`):
 * the per-site CSS layer, the self-hosted font subsets, the local icons, the player
 * bundle and the language snippet with its CSP hash. `buildUi()` writes all of them into
 * one folder that a site copies under its assets path:
 *
 *   <out>/css/<site>.css   <out>/fonts/*.woff2   <out>/icons/*.svg
 *   <out>/player.js        <out>/lang.json  ({ snippet, hash })
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild, transform } from 'esbuild';
import { langSnippet, type LangPolicy } from '../lang';
import { STATS_ORIGIN, STATS_SNIPPET } from '../stats';

const require = createRequire(import.meta.url);
/** packages/ui/ */
export const UI_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** sites/ */
export const SITES_ROOT = resolve(UI_ROOT, '../..');
const WA_STYLES = join(dirname(require.resolve('@awesome.me/webawesome/package.json')), 'dist/styles');

export type MainSite = 'archive' | 'explore' | 'home';
export const MAIN_SITES: readonly MainSite[] = ['archive', 'explore', 'home'];

interface SiteStyle {
  theme: 'default' | 'awesome';
  /** Add Web Awesome's CSS utilities (layout, gap, text …). */
  utilities: boolean;
  /** Hues kept in the palette; the others' tokens and variant classes are removed. */
  hues: string[];
  /** The classes the site's `<html>` carries (stack.md#identities). */
  html: string;
}

const DEFAULT_HUES = ['blue', 'gray', 'green', 'yellow', 'red']; // the :root defaults of the five roles
export const SITE_STYLES: Record<MainSite, SiteStyle> = {
  archive: {
    theme: 'default',
    utilities: false,
    hues: [...DEFAULT_HUES, 'indigo'],
    html: 'wa-theme-default wa-palette-default wa-brand-indigo wa-neutral-gray shiurim-archive',
  },
  explore: {
    theme: 'awesome',
    utilities: true,
    // purple brand, indigo neutral, and the chart hues (rebbes and selection)
    hues: [...DEFAULT_HUES, 'purple', 'indigo', 'orange', 'cyan', 'pink'],
    html: 'wa-theme-awesome wa-palette-bright wa-brand-purple wa-neutral-indigo wa-warning-yellow shiurim-explore',
  },
  home: {
    theme: 'default',
    utilities: false,
    hues: [...DEFAULT_HUES],
    html: 'wa-theme-default wa-palette-default wa-brand-blue shiurim-home',
  },
};
const ALL_HUES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'gray'];

/** The one remote line in Web Awesome 3.16.0's styles: the Awesome theme's font import. */
const REMOTE_FONT_IMPORT = /@import url\('https:\/\/fonts\.bunny\.net\/[^']*'\);\n?/;

/**
 * Removes the Awesome theme's remote font `@import`. Throws if the line is not there, so a
 * Web Awesome upgrade that moves or renames it fails the build instead of silently bringing
 * a remote request back (stack.md#how-it-is-installed-and-loaded).
 */
export function stripRemoteFontImport(css: string): string {
  if (!REMOTE_FONT_IMPORT.test(css)) {
    throw new Error('@tlt/ui: the Awesome theme no longer has its fonts.bunny.net @import; check the font strip');
  }
  return css.replace(REMOTE_FONT_IMPORT, '');
}

/** Inlines relative `@import url('…')` recursively, each file once; throws on any remote import left. */
export function inlineImports(file: string, seen = new Set<string>()): string {
  if (seen.has(file)) return '';
  seen.add(file);
  let css = readFileSync(file, 'utf8');
  if (file.replaceAll('\\', '/').endsWith('themes/awesome.css')) css = stripRemoteFontImport(css);
  return css.replace(/@import url\('([^']+)'\);[^\n]*\n?/g, (_m, url: string) => {
    if (/^[a-z]+:|^\/\//i.test(url)) throw new Error(`@tlt/ui: remote @import in ${file}: ${url}`);
    return inlineImports(resolve(dirname(file), url), seen) + '\n';
  });
}

/** Removes palette tokens and `.wa-<role>-<hue>` classes of hues the site does not use. */
export function pruneHues(css: string, keep: string[]): string {
  const drop = ALL_HUES.filter((h) => !keep.includes(h));
  if (!drop.length) return css;
  const hues = drop.join('|');
  const out: string[] = [];
  const lines = css.split('\n');
  const block = new RegExp(`^\\s*\\.wa-(brand|neutral|success|warning|danger)-(${hues})\\s*\\{\\s*$`);
  const token = new RegExp(`^\\s*--wa-color-(${hues})(-[\\w-]*)?\\s*:`);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (block.test(l)) {
      let depth = 0;
      for (; i < lines.length; i++) {
        depth += (lines[i]!.match(/\{/g) ?? []).length - (lines[i]!.match(/\}/g) ?? []).length;
        if (depth <= 0) break;
      }
      continue;
    }
    if (token.test(l)) {
      // a declaration may span lines (`color-mix(\n …)`): skip to its `;`
      while (i < lines.length && !lines[i]!.includes(';')) i++;
      continue;
    }
    out.push(l);
  }
  return out.join('\n');
}

const FONTS = [
  // family, fontsource package, file stem
  ['Frank Ruhl Libre', '@fontsource-variable/frank-ruhl-libre', 'frank-ruhl-libre'],
  ['Rubik', '@fontsource-variable/rubik', 'rubik'],
] as const;
const SUBSETS = {
  hebrew: 'U+0307-0308,U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F',
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};

/** File names of the self-hosted subsets: Hebrew and basic Latin of both families, variable weight. */
export function fontFiles(): { family: string; file: string; from: string; range: string }[] {
  const out = [];
  for (const [family, pkg, stem] of FONTS) {
    const dir = join(dirname(require.resolve(`${pkg}/package.json`)), 'files');
    for (const [subset, range] of Object.entries(SUBSETS)) {
      const file = `${stem}-${subset}-wght-normal.woff2`;
      out.push({ family, file, from: join(dir, file), range });
    }
  }
  return out;
}

/** `@font-face` rules for the subsets, `font-display: swap`, URLs under `fontBase`. */
export function fontFaceCss(fontBase = '../fonts'): string {
  return fontFiles()
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";font-style:normal;font-display:swap;font-weight:300 900;` +
        `src:url(${fontBase}/${f.file}) format("woff2");unicode-range:${f.range}}`,
    )
    .join('\n');
}

/** The full stylesheet of one site: layers, theme + palette, (utilities), native styles, fonts, tokens, shared and site layers. */
export async function siteCss(site: MainSite, opts: { fontBase?: string; minify?: boolean } = {}): Promise<string> {
  const s = SITE_STYLES[site];
  const seen = new Set<string>();
  const parts = [
    inlineImports(join(WA_STYLES, 'layers.css'), seen),
    '@layer tlt;',
    inlineImports(join(WA_STYLES, `themes/${s.theme}.css`), seen),
    s.utilities ? inlineImports(join(WA_STYLES, 'utilities.css'), seen) : '',
    inlineImports(join(WA_STYLES, 'native.css'), seen),
    fontFaceCss(opts.fontBase),
    readFileSync(join(UI_ROOT, `tokens/${site}.css`), 'utf8'),
    readFileSync(join(UI_ROOT, 'styles/shared.css'), 'utf8'),
    readFileSync(join(UI_ROOT, `styles/${site}.css`), 'utf8'),
  ];
  const css = pruneHues(parts.join('\n'), s.hues);
  if (/url\(\s*['"]?(https?:)?\/\//i.test(css.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) {
    throw new Error(`@tlt/ui: ${site}.css refers to a remote URL`);
  }
  if (opts.minify === false) return css;
  return (await transform(css, { loader: 'css', minify: true, legalComments: 'none' })).code;
}

/** The inline `<svg>` of a local icon, for static pages (adds `aria-hidden` and a class). */
export function iconSvg(name: string, cls = 'tlt-icon'): string {
  const svg = readFileSync(join(UI_ROOT, 'icons', `${name}.svg`), 'utf8').trim();
  return svg.replace('<svg ', `<svg class="${cls}" aria-hidden="true" focusable="false" width="1em" height="1em" `);
}

/** config/site.json `ui`. */
export function readLangPolicy(configPath = join(SITES_ROOT, 'config/site.json')): LangPolicy {
  return (JSON.parse(readFileSync(configPath, 'utf8')) as { ui: LangPolicy }).ui;
}

/** The `'sha256-…'` source for a CSP `script-src` allowing an inline script. */
export function cspHash(script: string): string {
  return `'sha256-${createHash('sha256').update(script, 'utf8').digest('base64')}'`;
}

export { STATS_ORIGIN, STATS_SNIPPET };

/** The CSP `script-src` hash of `STATS_SNIPPET` (src/stats.ts: page views for stats.torahlearningtools.com). */
export function statsCspHash(): string {
  return cspHash(STATS_SNIPPET);
}

/** The language snippet for config/site.json and its CSP hash. */
export function langSnippetFromConfig(configPath?: string): { snippet: string; hash: string } {
  const snippet = langSnippet(readLangPolicy(configPath));
  return { snippet, hash: cspHash(snippet) };
}

/** Bundles `<tlt-player>` (core included) as one minified ES module; returns its code. */
export async function bundlePlayer(): Promise<string> {
  return (await bundlePlayerFiles()).main;
}

/**
 * `player.js` and its chunks: the code the player loads only inside the Torah Learning Tools family app
 * (`src/player/app.ts`: native audio and downloads), imported by `player.js` as `./<name>`. Serve every chunk under
 * its own name (it carries a content hash) in the same folder as `player.js`.
 */
export async function bundlePlayerFiles(): Promise<{ main: string; chunks: { name: string; text: string }[] }> {
  const r = await esbuild({
    entryPoints: { player: join(UI_ROOT, 'src/player/index.ts') },
    bundle: true,
    minify: true,
    format: 'esm',
    splitting: true,
    outdir: '/player',
    chunkNames: 'player-[name]-[hash]',
    target: 'es2022',
    write: false,
    legalComments: 'none',
  });
  const name = (f: { path: string }) => f.path.replace(/\\/g, '/').slice(f.path.replace(/\\/g, '/').lastIndexOf('/') + 1);
  const main = r.outputFiles.find((f) => name(f) === 'player.js');
  if (!main) throw new Error('esbuild produced no player.js');
  return { main: main.text, chunks: r.outputFiles.filter((f) => f !== main).map((f) => ({ name: name(f), text: f.text })) };
}

/** Writes css/, fonts/, icons/, player.js and lang.json for the given sites into `out`. */
export async function buildUi(out: string, sites: readonly MainSite[] = MAIN_SITES): Promise<void> {
  for (const d of ['css', 'fonts', 'icons']) mkdirSync(join(out, d), { recursive: true });
  for (const site of sites) writeFileSync(join(out, `css/${site}.css`), await siteCss(site));
  for (const f of fontFiles()) copyFileSync(f.from, join(out, 'fonts', f.file));
  for (const f of readdirSync(join(UI_ROOT, 'icons'))) copyFileSync(join(UI_ROOT, 'icons', f), join(out, 'icons', f));
  const player = await bundlePlayerFiles();
  writeFileSync(join(out, 'player.js'), player.main);
  for (const c of player.chunks) writeFileSync(join(out, c.name), c.text);
  writeFileSync(join(out, 'lang.json'), JSON.stringify(langSnippetFromConfig(), null, 1) + '\n');
}
