/**
 * Where the archive build meets @tlt/ui (package U1, packages/ui/README.md): the archive
 * stylesheet (`siteCss`), the self-hosted fonts (`fontFiles`), `<tlt-player>` (`bundlePlayer`),
 * inline icons (`iconSvg`), the `<head>` language snippet with its CSP hash (`langSnippet`,
 * `cspHash`), the language switch (`langSwitchHtml`) and the `<html>` classes (`SITE_STYLES`).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { UiLanguagePolicy } from '@tlt/data/types';
import { langSnippet, langSwitchHtml } from '@tlt/ui/lang';
import { NOTES_OFF_CSS } from '@tlt/ui/notes-setting';
import { join } from 'node:path';
import { SITE_STYLES, UI_ROOT, bundlePlayerFiles, cspHash, fontFiles, iconSvg, siteCss } from '@tlt/ui/node';

export interface UiAssets {
  css: string;
  fonts: { file: string; from: string }[];
  player: string;
  /** Chunks `player.js` imports by name, only inside the family app: served next to it, unrenamed. */
  playerChunks: { name: string; text: string }[];
  snippet: string;
  snippetHash: string;
  htmlClass: string;
  icon(name: string): string;
  langSwitch: string;
  /** Folder of U1's SVG icons, copied to /assets/ui/icons (A3's wa.ts default). */
  iconDir: string;
}

/** `fontBase` is called with the font files and returns the URL folder they will be served from. */
export async function loadUi(policy: UiLanguagePolicy, fontBase: (fonts: { file: string; from: string }[]) => string): Promise<UiAssets> {
  const fonts = fontFiles().map((f) => ({ file: f.file, from: f.from }));
  const css = await siteCss('archive', { fontBase: fontBase(fonts) });
  const snippet = langSnippet(policy);
  const player = await bundlePlayerFiles();
  return {
    css: `${css}\n${NOTES_OFF_CSS}`,
    fonts,
    player: player.main,
    playerChunks: player.chunks,
    snippet,
    snippetHash: cspHash(snippet),
    htmlClass: SITE_STYLES.archive.html,
    icon: (name) => iconSvg(name),
    langSwitch: langSwitchHtml(policy.query_param),
    iconDir: join(UI_ROOT, 'icons'),
  };
}

/** Short content hash for asset file names. */
export function contentHash(data: string | Buffer | readonly (string | Buffer)[]): string {
  const h = createHash('sha256');
  for (const d of typeof data === 'string' || Buffer.isBuffer(data) ? [data] : data) h.update(d);
  return h.digest('hex').slice(0, 10);
}

export function fileHash(files: readonly string[]): string {
  return contentHash(files.map((f) => readFileSync(f)));
}
