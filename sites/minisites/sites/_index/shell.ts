/**
 * What the index's pages share (`/`, `/study-aids/`): the head, the bar at the top and the footer, in both languages.
 */
import { STUDY_AIDS_NAME, STUDY_AIDS_PATH, type StudyAids } from '@tlt/data/aids';
import { STATS_SNIPPET } from '@tlt/ui/node';
import { notesSettingHtml } from '@tlt/ui/notes-setting';
import { SCHEME_SCRIPT } from '../../build/layout';

export type Bi = { en: string; he: string };
export interface Hosts { home: string; archive: string; explore: string; mini: Bi }

export interface Shell {
  css: string; js: string; icon: string; lang: string; meta: string; hosts: Hosts; sources?: Bi;
  /** What the study aids page holds; none, or no parts: no link to it. */
  study?: StudyAids;
}

export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const num = (n: number): string => n.toLocaleString('en-US');
/** Chrome text in both languages: the shared CSS shows the one matching html[data-ui]. */
export const bi = (b: Bi, tag = 'span', attrs = ''): string =>
  `<${tag} class="ui-en"${attrs}>${esc(b.en)}</${tag}><${tag} class="ui-he" lang="he" dir="rtl"${attrs}>${esc(b.he)}</${tag}>`;
export const pair = (w: readonly [string, string]): Bi => ({ en: w[0], he: w[1] });

/** From the doctype to the opening of `<main>`. */
export function shellTop(o: Shell, p: { title: Bi; desc: Bi; skip: Bi; skipTo: string; head?: string }): string {
  const { hosts } = o;
  const explore = `https://${esc(hosts.explore)}`;
  return `<!doctype html>
<html lang="en" dir="ltr" data-ui="en" data-site="_index" class="ix">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title.en)}</title>
<meta name="description" content="${esc(p.desc.en)}">
<meta name="color-scheme" content="light dark">
<meta name="tlt-ui" content="${esc(o.meta)}">
<script>${o.lang}</script>
<script>${STATS_SNIPPET}</script>
<script>${SCHEME_SCRIPT}</script>
<link rel="stylesheet" href="/_index/${o.css}">
<script type="module" src="/_index/${o.js}"></script>
<link rel="icon" href="/_index/${o.icon}" type="image/svg+xml">
${p.head ?? ''}</head>
<body>
<a class="ix-skip" href="${esc(p.skipTo)}">${bi(p.skip)}</a>
<header class="ix-top">
<a class="ix-home" href="https://${esc(hosts.home)}/">${bi({ en: 'Chassidus Shiurim', he: 'שיעורי חסידות' })}</a>
<nav class="ix-tools" aria-label="Site">
<a class="ix-wide" href="https://${esc(hosts.archive)}/">${bi({ en: 'Archive', he: 'הארכיון' })}</a>
<a href="${explore}/">${bi({ en: 'Search', he: 'חיפוש' })}</a>
<a class="ix-btn" href="?lang=he" data-ix-lang hreflang="he"><span class="ui-en" lang="he" dir="rtl">עברית</span><span class="ui-he" lang="en" dir="ltr">English</span></a>
<button type="button" class="ix-btn" data-ix-scheme aria-label="Dark / light" data-he-label="כהה / בהיר"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18V3z"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
</nav>
</header>
<main id="main" data-title-en="${esc(p.title.en)}" data-title-he="${esc(p.title.he)}">`;
}

/** From the close of `<main>` to the end. `setting: false` when the page has the menu for the AI notes itself. */
export function shellEnd(o: Shell, p: { setting?: boolean } = {}): string {
  const { hosts } = o;
  const explore = `https://${esc(hosts.explore)}`;
  const ai = !!o.study?.parts.length;
  return `</main>
<footer class="ix-foot-page">
<p>${o.sources?.en ? bi({ en: `The recordings come from ${o.sources.en}; every recording links to its source, except those from Otzer HaChassidus.`, he: `ההקלטות מגיעות מ${o.sources.he}; כל הקלטה מקשרת למקורה, חוץ מההקלטות מאוצר החסידות.` }) : bi({ en: 'Every recording links to its source.', he: 'כל הקלטה מקשרת למקורה.' })} <a href="https://${esc(hosts.archive)}/sources">${bi({ en: 'Where the recordings come from', he: 'מאין ההקלטות' })}</a></p>
<p><a href="https://${esc(hosts.home)}/">${esc(hosts.home)}</a> · <a href="https://${esc(hosts.archive)}/">${bi({ en: 'Archive', he: 'הארכיון' })}</a> · <a href="${explore}/">${bi({ en: 'Explore', he: 'סייר' })}</a>${ai ? ` · <a href="${STUDY_AIDS_PATH}">${bi(pair(STUDY_AIDS_NAME))}</a>` : ''}${ai && p.setting !== false ? ` ${notesSettingHtml()}` : ''}</p>
</footer>
</body>
</html>
`;
}
