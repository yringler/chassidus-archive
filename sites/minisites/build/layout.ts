/**
 * The page chrome around every module: <head> with the inline language/scheme script,
 * the header (site name, nav, "all collections", language and scheme toggles), <main>,
 * the footer (the site's own outbound links, source credits), and the docked <ms-player>.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, SiteConfig, Src } from '@tlt/data/types';
import { notesSettingHtml } from '@tlt/ui/notes-setting';
import { STATS_SNIPPET } from '@tlt/ui/stats';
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

/**
 * Before first paint, for sites with site.json `local_date: true`: the visitor's Hebrew date from
 * their own clock (rolling to the next day at 18:00, as the today pages do), through the browser's
 * Hebrew calendar (Intl), as `<html data-month="MM" data-cal="MM-DD">` in the data's numbering
 * (Tishrei 01 … Elul 12; Adar and Adar II 06, Adar I 13). Sites colour by it in theme.css
 * (`html[data-month="03"] { … }`). Same text on every page, so one CSP hash covers it.
 */
export const DATE_SCRIPT =
  "(function(h){try{var d=new Date();if(d.getHours()>=18)d.setDate(d.getDate()+1);" +
  "var m='',n='';new Intl.DateTimeFormat('en-u-ca-hebrew',{month:'long',day:'numeric'}).formatToParts(d).forEach(function(x){if(x.type=='month')m=x.value;if(x.type=='day')n=x.value});" +
  "var k=m=='Adar I'?'13':{tis:'01',hes:'02',che:'02',kis:'03',tev:'04',she:'05',ada:'06',nis:'07',iya:'08',siv:'09',tam:'10',av:'11',elu:'12'}[m.slice(0,3).toLowerCase()];" +
  "if(k&&n){h.setAttribute('data-month',k);h.setAttribute('data-cal',k+'-'+('0'+n).slice(-2))}}catch(e){}})(document.documentElement)";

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
  /** Where the files of class notes are served (explore's Worker), when there are any. */
  notes?: string | null;
  /** URL of the index that says where recordings can be followed in the text (build/texts.ts), or null. */
  follow?: string | null;
  /** `<link rel="alternate">` entries (ctx.alternate), e.g. feeds. */
  alternates?: { href: string; type: string; title: Bilingual }[];
}

export const SRC_KEY: Record<Src, keyof typeof STRINGS> = { hm: 'srcHm', otzer: 'srcOtzer', gurari: 'srcGurari', baras: 'srcBaras', zichronos: 'srcZichronos', mgourarie: 'srcMgourarie', chasidut: 'srcChasidut', ytchassidus: 'srcYtchassidus', yoelchazara: 'srcYoelchazara', mayonei: 'srcMayonei', heichalmonsey: 'srcHeichalmonsey', alperowitz: 'srcAlperowitz', klyne: 'srcKlyne', greenwald: 'srcGreenwald', kaplan: 'srcKaplan', dalfin: 'srcDalfin', emunas: 'srcEmunas', shaarhayichud: 'srcShaarhayichud' };

/**
 * site.json `footer_links`: a line of outbound links at the top of the footer, on every page. Each opens in
 * a new tab with `rel="noopener"` (as row source links do, so the docked player keeps playing); the label is
 * bilingual (`bi`, the Hebrew in its own rtl isolate) and the host follows it in an ltr isolate.
 */
export function footerLinksHtml(links: SiteJson['footer_links']): string {
  if (!links?.length) return '';
  const li = links.map((l) => {
    const host = new URL(l.href).hostname.replace(/^www\./, '');
    return `<li><a href="${esc(l.href)}" rel="noopener" target="_blank">${bi(l.label.en, l.label.he)} <span class="ms-footer-host" dir="ltr">${esc(host)}</span> <span class="ms-footer-ext" aria-hidden="true">↗</span></a></li>`;
  }).join('');
  return `<ul class="ms-footer-out">${li}</ul>\n`;
}

/**
 * The speaker's own websites (`SiteJson.speaker_sites`) for his site's home, right under his name: every site of one
 * speaker calls it in its hero, and the build warns of one that doesn't. `''` when none is known.
 */
export function speakerSitesHtml(site: SiteJson): string {
  const sites = site.speaker_sites ?? [];
  if (!sites.length) return '';
  const li = sites.map((s) => {
    const host = s.kind === 'youtube' ? '' : ` <span class="ms-footer-host" dir="ltr">${esc(new URL(s.url).hostname.replace(/^www\./, ''))}</span>`;
    return `<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${bi(s.name.en, s.name.he)}${host} <span aria-hidden="true">↗</span></a></li>`;
  }).join('');
  const lead = sites.length > 1 ? bi('His own sites:', 'האתרים שלו:') : bi('His own site:', 'האתר שלו:');
  return `<div class="ms-own-sites"><span>${lead}</span><ul>${li}</ul></div>`;
}

export function page(ch: Chrome, o: { title: Bilingual; main: string; module: string; path: string; long?: 'ordered' | 'text'; head?: string }): string {
  const s = ch.site;
  const t = (k: keyof typeof STRINGS) => bi(STRINGS[k][0], STRINGS[k][1]);
  const titleEn = o.path === '/' ? `${s.name.en} · ${ch.config.sites.mini.name.en}` : `${o.title.en} · ${s.name.en}`;
  const titleHe = o.path === '/' ? `${s.name.he} · ${ch.config.sites.mini.name.he}` : `${o.title.he} · ${s.name.he}`;
  const here = ch.base + o.path;
  // The nav item with the longest path that prefixes this page's ("page" on an exact match);
  // the site home only on itself.
  let cur = ch.nav.find((n) => n.href === here)?.href ?? null;
  if (!cur) for (const n of ch.nav) if (n.href !== `${ch.base}/` && here.startsWith(n.href) && (!cur || n.href.length > cur.length)) cur = n.href;
  const navCur = (h: string) => (h !== cur ? '' : h === here ? ' aria-current="page"' : ' aria-current="true"');
  const nav = ch.nav.length
    ? `<nav class="ms-nav" aria-label="${esc(s.name.en)}"><ul>${ch.nav.map((n) => `<li><a href="${esc(n.href)}"${navCur(n.href)}>${bi(n.label.en, n.label.he)}</a></li>`).join('')}</ul></nav>`
    : '';
  const langBtn = s.ui_langs.length > 1
    ? `<button type="button" class="ms-tool" data-ms-lang aria-label="${esc(STRINGS.langToggleLabel[0])}" data-he-label="${esc(STRINGS.langToggleLabel[1])}"><span class="ui-en" lang="he" dir="rtl">${STRINGS.langToggle[0]}</span><span class="ui-he" lang="en" dir="ltr">${STRINGS.langToggle[1]}</span></button>`
    : '';
  const schemeBtn = `<button type="button" class="ms-tool" data-ms-scheme aria-label="${esc(STRINGS.schemeToggle[0])}" data-he-label="${esc(STRINGS.schemeToggle[1])}"><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18V3z"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor"/></svg></button>`;
  const credits = ch.sources.map((x) => `<li>${t(SRC_KEY[x])}</li>`).join('');
  const archive = `https://${ch.config.sites.archive.host}/`;
  const wa = s.wa;
  return `<!doctype html>
<html lang="en" dir="ltr" data-ui="en" data-site="${esc(s.slug)}" data-archive="${esc(archive)}"${ch.notes ? ` data-notes="${esc(ch.notes)}"${ch.config.report_url ? ` data-report="${esc(ch.config.report_url)}"` : ''}` : ''}${ch.follow ? ` data-follow="${esc(ch.follow)}"` : ''} class="wa-theme-${wa.theme} wa-palette-${wa.palette} wa-brand-${wa.brand} wa-${wa.scheme} ms-site ms-${esc(s.slug)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titleEn)}</title>
<meta name="tlt-ui" content="${esc(JSON.stringify(ch.config.ui))}">
<script>${ch.langSnippet}</script>
<script>${SCHEME_SCRIPT}</script>
<script>${STATS_SNIPPET}</script>
${s.local_date === true ? `<script>${DATE_SCRIPT}</script>\n` : ''}${ch.preload.map((f) => `<link rel="preload" href="/_shared/fonts/${esc(f)}" as="font" type="font/woff2" crossorigin>`).join('\n')}
${(ch.alternates ?? []).map((a) => `<link rel="alternate" type="${esc(a.type)}" href="${esc(a.href)}" title="${esc(a.title.en)}">\n`).join('')}${o.head ?? ''}<link rel="stylesheet" href="${esc(ch.css)}">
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
<main id="main" data-module="${esc(o.module)}"${o.long ? ` data-long="${o.long}"` : ''} data-title-he="${esc(titleHe)}" data-title-en="${esc(titleEn)}">
${o.main}
</main>
<footer class="ms-footer">
${footerLinksHtml(s.footer_links)}<div class="ms-footer-row">${credits ? `<p>${t('credits')}:</p><ul>${credits}</ul>` : ''}
<p class="ms-footer-links"><a href="${esc(archive)}">${t('archiveLink')}</a> · <a href="/">${t('allSites')}</a>${ch.notes ? ` · <a href="/study-aids/">${t('studyAids')}</a>` : ''}</p>${ch.notes ? notesSettingHtml() : ''}</div>
</footer>
<ms-player hidden></ms-player>
</body>
</html>
`;
}
