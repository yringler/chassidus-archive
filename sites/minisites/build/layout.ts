/**
 * The page chrome around every module: <head> with the inline language/scheme script,
 * the header (site name, nav, "all collections", language and scheme toggles), <main>,
 * the footer with source credits, and the docked <ms-player>.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, SiteConfig, Src } from '@tlt/data/types';
import { STRINGS } from '../framework/shared/i18n';
import { esc } from '../framework/shared/vnode';
import type { SiteJson } from './config';
import { bi } from './context';

/**
 * Before first paint: the language comes from @tlt/ui's shared snippet (owner decision 9:
 * `?lang=`, then the `tlt_lang` cookie, then English; made from config/site.json `ui`), and
 * this script applies `?scheme=` or the site's stored scheme. It reads the slug from
 * <html data-site>, so its text and CSP hash are the same on every page.
 */
export const SCHEME_SCRIPT =
  "(function(d,s){s=new URLSearchParams(location.search).get('scheme');" +
  "try{s=s||localStorage.getItem('tlt:ms:'+d.getAttribute('data-site')+':scheme')}catch(e){}" +
  "if(s=='light'||s=='dark'){d.classList.remove('wa-light','wa-dark');d.classList.add('wa-'+s)}})(document.documentElement)";

export function cspHash(script: string): string {
  return `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
}

export interface Chrome {
  site: SiteJson;
  config: SiteConfig;
  css: string;
  js: string;
  preload: string[];
  nav: { href: string; label: Bilingual }[];
  sources: Src[];
  /** Prefix for the site's own links (`/tanya`, or `/_dev/<module>` in stories). */
  base: string;
  /** @tlt/ui langSnippet() for config/site.json `ui`. */
  langSnippet: string;
  /** URL of the header progress shard (site.json `progress`), or null. */
  progress?: string | null;
}

const SRC_KEY: Record<Src, keyof typeof STRINGS> = { hm: 'srcHm', otzer: 'srcOtzer', gurari: 'srcGurari', baras: 'srcBaras' };

export function page(ch: Chrome, o: { title: Bilingual; main: string; module: string; path: string }): string {
  const s = ch.site;
  const t = (k: keyof typeof STRINGS) => bi(STRINGS[k][0], STRINGS[k][1]);
  const titleEn = o.path === '/' ? `${s.name.en} · ${ch.config.sites.mini.name.en}` : `${o.title.en} · ${s.name.en}`;
  const titleHe = o.path === '/' ? `${s.name.he} · ${ch.config.sites.mini.name.he}` : `${o.title.he} · ${s.name.he}`;
  const here = ch.base + o.path;
  const nav = ch.nav.length
    ? `<nav class="ms-nav" aria-label="${esc(s.name.en)}"><ul>${ch.nav.map((n) => `<li><a href="${esc(n.href)}"${n.href === here ? ' aria-current="page"' : ''}>${bi(n.label.en, n.label.he)}</a></li>`).join('')}</ul></nav>`
    : '';
  const langBtn = s.ui_langs.length > 1
    ? `<button type="button" class="ms-tool" data-ms-lang aria-label="${esc(STRINGS.langToggleLabel[0])}" data-he-label="${esc(STRINGS.langToggleLabel[1])}"><span class="ui-en" lang="he" dir="rtl">${STRINGS.langToggle[0]}</span><span class="ui-he" lang="en" dir="ltr">${STRINGS.langToggle[1]}</span></button>`
    : '';
  const schemeBtn = `<button type="button" class="ms-tool" data-ms-scheme aria-label="${esc(STRINGS.schemeToggle[0])}" data-he-label="${esc(STRINGS.schemeToggle[1])}"><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18V3z"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor"/></svg></button>`;
  const credits = ch.sources.map((x) => `<li>${t(SRC_KEY[x])}</li>`).join('');
  const archive = `https://${ch.config.sites.archive.host}/`;
  const wa = s.wa;
  return `<!doctype html>
<html lang="en" dir="ltr" data-ui="en" data-site="${esc(s.slug)}" data-archive="${esc(archive)}" class="wa-theme-${wa.theme} wa-palette-${wa.palette} wa-brand-${wa.brand} wa-${wa.scheme} ms-site ms-${esc(s.slug)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titleEn)}</title>
<meta name="tlt-ui" content="${esc(JSON.stringify(ch.config.ui))}">
<script>${ch.langSnippet}</script>
<script>${SCHEME_SCRIPT}</script>
${ch.preload.map((f) => `<link rel="preload" href="/_shared/fonts/${esc(f)}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="${esc(ch.css)}">
<script type="module" src="${esc(ch.js)}"></script>
</head>
<body>
<a class="ms-skip" href="#main">${t('skip')}</a>
<header class="ms-header">
<a class="ms-brand" href="${esc(ch.base)}/">${bi(s.name.en, s.name.he)}</a>
${nav}
<div class="ms-tools"><a href="/">${t('allSites')}</a>${langBtn}${schemeBtn}</div>
${ch.progress ? `<div class="ms-hprogress" data-ms-hprogress="${esc(ch.progress)}" hidden><span class="ms-hprogress-bar"></span><span class="ms-vh" data-ms-hprogress-t></span></div>` : ''}
</header>
<main id="main" data-module="${esc(o.module)}" data-title-he="${esc(titleHe)}" data-title-en="${esc(titleEn)}">
${o.main}
</main>
<footer class="ms-footer">
${credits ? `<p>${t('credits')}:</p><ul>${credits}</ul>` : ''}
<p><a href="${esc(archive)}">${t('archiveLink')}</a> · <a href="/">${t('allSites')}</a></p>
</footer>
<ms-player hidden></ms-player>
</body>
</html>
`;
}
