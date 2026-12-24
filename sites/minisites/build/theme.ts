/**
 * Per-site CSS: the free Web Awesome theme (imports inlined, the Awesome theme's remote
 * font @import stripped), the site's palette, native styles, @font-face rules, the
 * framework CSS, the expanded brand scale, then the site's own theme.css.
 * Also the card token subset for the index and the landing page, and the contrast checks.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { CardTokens } from '@tlt/data/types';
import { NOTES_OFF_CSS } from '@tlt/ui/notes-setting';
import { transformSync } from 'esbuild';
import { brandScale, contrast } from './brand-scale.mjs';
import type { SiteJson } from './config';
import { fontFaces, fontRegistry } from './fonts';
import { FRAMEWORK_DIR, WA_ROOT } from './paths';

const STYLES = join(WA_ROOT, 'dist/styles');
const REMOTE_IMPORT = /@import\s+url\(\s*['"]?https?:[^)]*\)\s*;?[^\n]*\n?/g;

/** Inlines relative @imports once each; strips remote ones. Returns the text and whether a remote import was removed. */
export function inlineCss(file: string, seen = new Set<string>()): { css: string; strippedRemote: boolean } {
  const abs = resolve(file);
  if (seen.has(abs)) return { css: '', strippedRemote: false };
  seen.add(abs);
  let stripped = false;
  let src = readFileSync(abs, 'utf8');
  src = src.replace(REMOTE_IMPORT, () => {
    stripped = true;
    return '';
  });
  const css = src.replace(/@import\s+url\(\s*['"]?([^'")]+)['"]?\s*\)\s*;?[^\n]*/g, (_m, rel: string) => {
    const r = inlineCss(join(dirname(abs), rel), seen);
    stripped ||= r.strippedRemote;
    return r.css;
  });
  return { css, strippedRemote: stripped };
}

export function waBase(theme: SiteJson['wa']['theme'], palette: SiteJson['wa']['palette']): string {
  const seen = new Set<string>();
  const t = inlineCss(join(STYLES, `themes/${theme}.css`), seen);
  // stack.md: fail if the Awesome theme no longer has its remote font import, so an upgrade
  // cannot silently change what is stripped.
  if (theme === 'awesome' && !t.strippedRemote) throw new Error('Web Awesome awesome.css no longer starts with a remote font @import; check the upgrade');
  const p = inlineCss(join(STYLES, `color/palettes/${palette}.css`), seen);
  const n = inlineCss(join(STYLES, 'native.css'), seen);
  const all = t.css + p.css + n.css;
  if (/@import\s+url\(\s*['"]?https?:/.test(all) || /url\(\s*['"]?(https?:)?\/\//.test(all) || /fonts\.bunny\.net/.test(all)) throw new Error('remote URL left in the Web Awesome CSS');
  return all;
}

export function frameworkCss(): string {
  return `${readFileSync(join(FRAMEWORK_DIR, 'styles/framework.css'), 'utf8')}\n${NOTES_OFF_CSS}\n`;
}

/** The text page's styles, for a site that has one (a `site:text` route). */
export function followCss(): string {
  return readFileSync(join(FRAMEWORK_DIR, 'styles/follow.css'), 'utf8');
}

/** The footer_links styles, for a site that sets site.json `footer_links` only. */
export function footerLinksCss(): string {
  return readFileSync(join(FRAMEWORK_DIR, 'styles/footer-links.css'), 'utf8');
}

/** Custom properties declared in a stylesheet, split into light/both and dark-only blocks. */
export function tokensOf(css: string): { light: Record<string, string>; dark: Record<string, string> } {
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = (m[1] as string).trim();
    const isDark = /\.wa-dark/.test(sel) && !/:root|\.wa-light(?![^,]*\.wa-dark)/.test(sel.split(',')[0] ?? '');
    for (const d of (m[2] as string).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      (isDark ? dark : light)[d[1] as string] = (d[2] as string).trim();
    }
  }
  return { light, dark };
}

export interface ThemeOut {
  css: string;
  card: CardTokens;
  cardCss: string;
  fontFiles: Map<string, string>;
  preload: string[];
  warnings: string[];
}

function resolveVar(v: string | undefined, tints: Record<string, string>): string | undefined {
  if (!v) return v;
  const m = /^var\(--wa-color-brand-(\d\d)\)$/.exec(v);
  return m ? tints[m[1] as string] : v;
}

/** AA checks of the site's text/surface pairs in both schemes. Throws on a failure. */
export function checkContrast(slug: string, t: { light: Record<string, string>; dark: Record<string, string> }): string[] {
  const warnings: string[] = [];
  const pairs: [string, string][] = [
    ['--wa-color-text-normal', '--wa-color-surface-default'],
    ['--wa-color-text-quiet', '--wa-color-surface-default'],
    ['--wa-color-text-link', '--wa-color-surface-default'],
    ['--wa-color-text-normal', '--wa-color-surface-raised'],
  ];
  for (const [scheme, toks] of [['light', t.light], ['dark', { ...t.light, ...t.dark }]] as const) {
    for (const [fg, bg] of pairs) {
      const a = toks[fg];
      const b = toks[bg];
      if (!a || !b || !/^#[0-9a-f]{3,8}$/i.test(a) || !/^#[0-9a-f]{3,8}$/i.test(b)) continue;
      const r = contrast(a, b);
      if (r < 4.5) throw new Error(`${slug}/theme.css: ${fg} ${a} on ${bg} ${b} is ${r.toFixed(2)}:1 in the ${scheme} scheme (AA needs 4.5:1)`);
    }
  }
  if (!t.light['--wa-color-surface-default']) warnings.push(`${slug}: theme.css sets no --wa-color-surface-default; the stock surface is used`);
  return warnings;
}

export function buildTheme(site: SiteJson, siteThemeCss: string): ThemeOut {
  const scale = brandScale(site.brand_key);
  const faces = fontFaces(site.fonts);
  const reg = fontRegistry();
  const siteTokens = tokensOf(siteThemeCss);
  const warnings = checkContrast(site.slug, siteTokens);
  // Default font stacks from the site's fonts (heading first); theme.css usually overrides them.
  const fams = site.fonts.map((f) => `"${reg[f]?.family ?? f}"`);
  const head = fams[0] ?? 'serif';
  const body = fams[1] ?? fams[0] ?? 'system-ui';
  const fontDefaults = `:where(:root) {\n  --wa-font-family-heading: ${head}, serif;\n  --wa-font-family-body: ${body}, system-ui, sans-serif;\n  --wa-font-family-longform: ${head}, serif;\n}\n`;
  // Spaces and comments cost a tenth and a quarter of the gzip bytes; the header and the /*! notices stay. Only spaces: the
  // rules are the ones written, in their order.
  const css = `/* ${site.slug}: Web Awesome ${site.wa.theme} theme, ${site.wa.palette} palette (free tier), native styles */\n${transformSync([
    waBase(site.wa.theme, site.wa.palette),
    faces.css,
    fontDefaults,
    frameworkCss(),
    ...(site.footer_links?.length ? [footerLinksCss()] : []),
    ...(site.routes.some((r) => r.module === 'site:text') ? [followCss()] : []),
    scale.css,
    siteThemeCss,
  ].join('\n'), { loader: 'css', minifyWhitespace: true, legalComments: 'inline', logLevel: 'error' }).code}`;

  // Card tokens in the site's default scheme (a dark site's card is dark in sites.json).
  const L = site.wa.scheme === 'dark'
    ? { ...scale.tokens.both, ...scale.tokens.light, ...siteTokens.light, ...scale.tokens.dark, ...siteTokens.dark }
    : { ...scale.tokens.both, ...scale.tokens.light, ...siteTokens.light };
  const pickVars = ['--wa-color-brand-fill-loud', '--wa-color-brand-on-loud', '--wa-color-surface-default', '--wa-color-surface-raised', '--wa-color-surface-border', '--wa-color-text-normal', '--wa-color-text-quiet', '--wa-font-family-heading', '--ms-accent'];
  const vars: Record<`--${string}`, string> = {};
  for (const k of pickVars) {
    const v = resolveVar(L[k], scale.tints);
    if (v) vars[k as `--${string}`] = v;
  }
  vars['--wa-color-brand-95'] = scale.tints['95'] as string;
  vars['--wa-color-brand-05'] = scale.tints['05'] as string;
  if (!vars['--wa-font-family-heading']) vars['--wa-font-family-heading'] = `${head}, serif`;
  const card: CardTokens = { wa: { ...site.wa }, vars };
  const headFaces = fontFaces(site.fonts.slice(0, 1));
  const cardCss = `${headFaces.css}.ms-card-${site.slug} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n`;
  return { css, card, cardCss, fontFiles: faces.files, preload: headFaces.hebrew.slice(0, 1), warnings };
}
