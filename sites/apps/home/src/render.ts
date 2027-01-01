/**
 * The landing page's templates: `/` (index.html), `/about` (about.html), `/ai` (ai.html), `/download` (download.html), `/support` (support.html) and the 404.
 * Template strings with `esc()` on every data string (build-plan.md rules).
 */
import { STUDY_AIDS_NAME, STUDY_AIDS_PATH, STUDY_PARTS } from '@tlt/data/aids';
import { joinNames, sourceList, sourcesIn, supportable, type SourceInfo } from '@tlt/data/sources';
import type { MiniGroup, RegistryEntry, SiteKey } from '@tlt/data/types';
import { DOWNLOADER_FILES, DOWNLOADER_MANIFEST, DOWNLOADER_RELEASES, DOWNLOADER_SUMS, fileFor, type DlFile } from './downloader';
import { esc, num, t, tx, url } from './html';
import type { PageModel, Teacher } from './model';
import { ARCHIVE_CARD_CLASSES, EXPLORE_CARD_CLASSES, HOME_CLASSES } from './ui';

export interface Assets {
  /** Minified style sheet, inlined. */
  css: string;
  /** Inline `<head>` scripts (language, colour scheme), in order. */
  headScripts: string[];
  /** Inline script at the end of the index page's body (the Today strip). */
  todayScript: string;
  /** Inline script at the end of the download page's body (client/download.ts). */
  downloadScript: string;
  /** The language switch HTML (from @tlt/ui). */
  langSwitch: string;
  /** Path of the phone app's icon. */
  appIcon: string;
  /** Path of the Open Graph image. */
  ogImage: string;
}

/** The phone app on Google Play (lessons2, `apps/chassidus_archive`). */
export const APP_URL = 'https://play.google.com/store/apps/details?id=com.torahlearningtools.archive';
/** The same app in a browser (lessons2, `apps/chassidus_archive/cloudflare`): for a computer, say. */
export const WEB_APP_URL = 'https://app.shiurim.torahlearningtools.com/';

/**
 * Where support is sent: the owner's own accounts, the same as on rabbigoldsteinstories.torahlearningtools.com/support/
 * (`SUPPORT` in that repository's packages/config/src/sites.ts). Zelle has no link, only the address.
 */
export const SUPPORT = {
  paypal: 'https://www.paypal.com/paypalme/yehudaringler',
  cashapp: 'https://cash.app/$YehudaRingler',
  zelle: 'torahlearningtools@gmail.com',
  contact: 'admin@torahlearningtools.com',
} as const;

type Page = 'home' | 'about' | 'ai' | 'download' | 'support' | 'notfound';

const GROUPS: Record<MiniGroup, [string, string]> = {
  daily: ['Every day', 'לימוד יומי'],
  calendar: ['By the calendar', 'לפי הזמן'],
  sefarim: ['A sefer', 'ספרים'],
  rebbe: ['The Rebbe', 'הרבי'],
  voices: ['Teachers', 'מגידי שיעור'],
  table: ['At the table', 'התוועדות'],
  start: ['Start here', 'להתחלה'],
};

const LANGS: Record<string, [string, string]> = {
  yi: ['Yiddish', 'יידיש'],
  en: ['English', 'אנגלית'],
  he: ['Hebrew', 'לשון הקודש'],
};

function host(m: PageModel, k: SiteKey): string {
  return m.config.sites[k].host;
}
function siteName(m: PageModel, k: SiteKey): string {
  const n = m.config.sites[k].name;
  return tx(n.en, n.he);
}

/** `<svg><use>` of a symbol in the sprite. */
function icon(name: string, cls = ''): string {
  return `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
}

/** The sprite: the few icons the page uses, once (paths from @tlt/ui/icons, same 24-unit grid). */
const SPRITE =
  `<svg xmlns="http://www.w3.org/2000/svg" hidden><defs>` +
  `<symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></symbol>` +
  `<symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></symbol>` +
  `<symbol id="i-calendar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></symbol>` +
  `<symbol id="i-language" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></symbol>` +
  `<symbol id="i-speaker" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></symbol>` +
  `<symbol id="i-mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="currentColor"/><path fill="#fff" d="M16 5.5c.6 3.4 4.6 5.6 4.6 10.1a4.6 4.6 0 0 1-9.2 0c0-2 1-3.3 2-4.4.2 1.6 1 2.6 2 2.6-.7-3.1-.3-5.9.6-8.3z"/><rect x="10" y="22.5" width="12" height="2.2" rx="1.1" fill="#fff" opacity=".85"/></symbol>` +
  `</defs></svg>`;

/** The calendar wheel behind the hero: a ring of day ticks with today at the top (decorative). */
const WHEEL =
  `<svg class="wheel" viewBox="0 0 400 400" aria-hidden="true" focusable="false">` +
  `<circle cx="200" cy="200" r="190" fill="none" stroke="currentColor" stroke-width=".75" opacity=".5"/>` +
  `<circle cx="200" cy="200" r="168" fill="none" stroke="currentColor" stroke-width="16" stroke-dasharray="1.2 1.67" opacity=".55"/>` +
  `<circle cx="200" cy="200" r="140" fill="none" stroke="currentColor" stroke-width=".75" stroke-dasharray="2 6" opacity=".6"/>` +
  `<circle cx="200" cy="200" r="96" fill="none" stroke="currentColor" stroke-width=".75" opacity=".35"/>` +
  `<g stroke="currentColor" stroke-width="2" opacity=".5">` +
  Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const p = (r: number) => `${(200 + r * Math.sin(a)).toFixed(1)} ${(200 - r * Math.cos(a)).toFixed(1)}`;
    return `<path d="M${p(178)}L${p(196)}"/>`;
  }).join('') +
  `</g><rect class="now" x="197" y="16" width="6" height="40" rx="3"/></svg>`;

function head(m: PageModel, a: Assets, page: Page): string {
  const home = host(m, 'home');
  const name = m.config.sites.home.name;
  const path = page === 'about' ? '/about' : page === 'ai' ? '/ai' : page === 'download' ? '/download' : page === 'support' ? '/support' : '/';
  const canonical = url(home, path);
  const title =
    page === 'about'
      ? `About · ${name.en}`
      : page === 'ai'
        ? `Connect your own AI to the classes · ${name.en}`
        : page === 'download'
        ? `Chassidus Shiurim Downloader · ${name.en}`
        : page === 'support'
        ? `Support the archive · ${name.en}`
        : page === 'notfound'
          ? `Page not found · ${name.en}`
          : `${name.en} · ${name.he}`;
  const desc =
    page === 'download'
      ? 'A free program for Windows, Mac and Linux: find shiurim in the Chassidus archive by sefer, speaker, series or search, tick the ones you want and download them to your computer as MP3s.'
      : page === 'ai'
        ? 'Connect the Chassidus Shiurim Archive to Claude, ChatGPT or another AI. It searches inside the classes, opens their notes and links you to the minute. Free, with no account here.'
        : page === 'support'
        ? 'What it costs to keep the Chassidus Shiurim Archive running, and how to help pay for it if you would like to.'
        : `${num(m.counts.recordings)} recorded shiurim in Chassidus by ${num(m.counts.speakers)} speakers: search, browse by sefer, parsha and date, and listen. In English and Hebrew.`;
  const og = url(home, a.ogImage);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: name.en,
    alternateName: name.he,
    url: url(home),
    inLanguage: ['en', 'he'],
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${url(host(m, 'archive'), '/search')}?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
  return (
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    a.headScripts.map((s) => `<script>${s}</script>`).join('') +
    `<title>${esc(title)}</title>` +
    `<meta name="description" content="${esc(desc)}">` +
    `<meta name="color-scheme" content="light dark">` +
    `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">` +
    `<meta name="theme-color" content="#111418" media="(prefers-color-scheme: dark)">` +
    (page === 'notfound'
      ? `<meta name="robots" content="noindex">`
      : `<link rel="canonical" href="${esc(canonical)}">` +
        `<link rel="alternate" hreflang="en" href="${esc(canonical)}?lang=en">` +
        `<link rel="alternate" hreflang="he" href="${esc(canonical)}?lang=he">` +
        `<link rel="alternate" hreflang="x-default" href="${esc(canonical)}">`) +
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">` +
    `<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(name.en)}">` +
    `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">` +
    `<meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(og)}">` +
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` +
    `<meta property="og:locale" content="en_US"><meta property="og:locale:alternate" content="he_IL">` +
    `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}">` +
    `<meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(og)}">` +
    `<style>${a.css}</style>` +
    (page === 'home' ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : '') +
    `</head>`
  );
}

function header(m: PageModel, a: Assets): string {
  return (
    `<header class="top wrap">` +
    `<a class="brand" href="/">${icon('mark', 'mark')}<span>${siteName(m, 'home')}</span></a>` +
    a.langSwitch.replace(/(<a [^>]*>)/g, `$1${icon('language')}`) +
    `</header>`
  );
}

function searchForm(m: PageModel, id: string): string {
  return (
    `<form class="search" role="search" action="${esc(url(host(m, 'archive'), '/search'))}" method="get">` +
    `<label class="vh" for="${id}">${t('Search the archive', 'חיפוש בארכיון')}</label>` +
    `${icon('search', 'lead-i')}` +
    `<input id="${id}" name="q" type="search" autocomplete="off" enterkeyhint="search" dir="auto"` +
    ` placeholder="Tanya 27, a maamar, a speaker…" data-ph-he="תניא פרק כז, מאמר…">` +
    `<button type="submit">${t('Search', 'חיפוש')}</button></form>`
  );
}

/** The phone app, in the hero: beside the text, or under the heading on a narrow screen. Hidden inside our own apps (build.ts `APP_SNIPPET`). */
function appCard(a: Assets): string {
  return (
    `<aside class="app app-promo" aria-labelledby="h-app">` +
    `<img src="${esc(a.appIcon)}" width="64" height="64" alt="">` +
    `<div><h2 id="h-app">${t('Get the Chassidus Archive app', 'אפליקציית Chassidus Archive')}</h2>` +
    `<p>${t(
      'Listen with the screen off, download shiurim to hear without a connection, and learn the seforim inside. Free.',
      'האזנה גם כשהמסך כבוי, הורדת שיעורים להאזנה בלי חיבור, והספרים עצמם בפנים. בחינם.',
    )}</p></div>` +
    `<a class="app-get" href="${esc(APP_URL)}">${t('Get it on Google Play', 'להורדה ב-Google Play')}</a>` +
    `<a class="app-web" href="${esc(WEB_APP_URL)}">${t('Or use it in your browser', 'או ישירות בדפדפן')}</a></aside>`
  );
}

function hero(m: PageModel, a: Assets): string {
  const c = m.counts;
  const from = sourceList(m.manifest.counts.by_src);
  const fromHe = sourceList(m.manifest.counts.by_src, { hePrefix: 'מ' }).he;
  const stat = (n: number, en: string, he: string) => `<div><dt>${t(en, he)}</dt><dd>${num(n)}</dd></div>`;
  return (
    `<section class="hero" aria-labelledby="h-hero">${WHEEL}<div class="wrap">` +
    `<h1 id="h-hero">${t('Every shiur in Chassidus, in one place.', 'כל שיעורי החסידות, במקום אחד.')}</h1>` +
    appCard(a) +
    `<p class="lead">${t(
      `Recorded classes from ${from.en}, gathered into one library you can search, browse and listen to.`,
      `שיעורים מוקלטים ${fromHe}, מכונסים בספרייה אחת שאפשר לחפש בה, לעיין בה ולהאזין לה.`,
    )}</p>` +
    `<dl class="stats">` +
    stat(c.recordings, 'recordings', 'הקלטות') +
    stat(c.hours, 'hours', 'שעות') +
    stat(c.speakers, 'speakers', 'מגידי שיעור') +
    stat(c.sources, 'sources', 'מקורות') +
    `</dl>` +
    searchForm(m, 'q') +
    `</div></section>`
  );
}

function todayStrip(m: PageModel): string {
  const arch = url(host(m, 'archive'), '').replace(/\/$/, '');
  const mini = url(host(m, 'mini'), '').replace(/\/$/, '');
  // A cell links to its mini-site's `/<slug>/today` when the collection has one that fits (model.ts
  // TodayMini), else to the archive page. `data-mini` tells the Today script to pin the link to the
  // date it shows (`?date=`), so the Worker's redirect lands on the day the strip names.
  const target = (archPath: string, miniPath: string | undefined): { href: string; mini: boolean } =>
    miniPath ? { href: mini + miniPath, mini: true } : { href: arch + archPath, mini: false };
  const attrs = (cls: string, k: string, x: { href: string; mini: boolean }) =>
    `class="${cls}" data-k="${k}" href="${esc(x.href)}"${x.mini ? ' data-mini=""' : ''}`;
  const inner = (label: [string, string], fb: [string, string]) =>
    `<span class="k">${t(label[0], label[1])}</span><span class="v" dir="auto">${t(fb[0], fb[1])}</span>`;
  const cell = (k: string, label: [string, string], fb: [string, string], x: { href: string; mini: boolean }) =>
    `<a ${attrs('cell', k, x)}>${inner(label, fb)}</a>`;
  // The date cell: the whole cell opens the archive's calendar day; its third line, the day's named
  // days (Rosh Chodesh, Chanukah …, filled by the Today script), is its own link to `moadim`.
  const occ = m.mini.occasion;
  const nd = occ
    ? `<a ${attrs('nd', 'occasion', { href: mini + occ, mini: true })} hidden>${t('', '')}</a>`
    : `<span class="nd" hidden>${t('', '')}</span>`;
  const date =
    `<div class="cell cell-two"><a class="cell-a" data-k="date" href="${esc(arch + m.links.calendar)}">${inner(['Hebrew date', 'התאריך'], ['The calendar', 'לוח השנה'])}</a>` +
    nd +
    `</div>`;
  // The Tanya cell: the cell opens today's portion (its classes); its second line, filled by the
  // Today script from `TodayDay.tc`, links each chapter the portion is part of on the archive, the
  // whole chapter with its count (a superset of today's portion). Sibling links, as in the date cell.
  const tanya =
    m.links.tanya || m.mini.tanya
      ? `<div class="cell cell-two"><a ${attrs('cell-a', 'tanya', target(m.links.tanya ?? '', m.mini.tanya))}>${inner(['Tanya yomi', 'תניא יומי'], ['Tanya', 'תניא'])}</a>` +
        `<span class="tc" hidden>${t('', '')}</span></div>`
      : '';
  const rambam = m.links.rambam || m.mini.rambam ? cell('rambam', ['Rambam yomi', 'רמב״ם יומי'], ['Rambam', 'רמב״ם'], target(m.links.rambam ?? '', m.mini.rambam)) : '';
  const n = 2 + (tanya ? 1 : 0) + (rambam ? 1 : 0);
  return (
    `<section class="today wrap" id="today" data-archive="${esc(arch)}" aria-labelledby="h-today"><div class="today-in" style="--cells:${n}">` +
    `<h2 class="tag" id="h-today">${icon('calendar')}${t('Today', 'היום')}</h2>` +
    date +
    cell('parsha', ['This week', 'פרשת השבוע'], ['Every parsha', 'כל הפרשיות'], target(m.links.parsha, m.mini.parsha)) +
    tanya +
    rambam +
    `<a class="wheel-go" href="${esc(url(host(m, 'explore'), '/today'))}">${t('Open today’s wheel', 'לגלגל של היום')}${icon('arrow', 'fwd')}</a>` +
    `</div></section>`
  );
}

/** What AI made to help with the classes: the page that gathers it on the collections' host, and each part of it. */
function studyAids(m: PageModel): string {
  if (!m.study.parts.length) return '';
  const page = url(host(m, 'mini'), STUDY_AIDS_PATH);
  return (
    `<section class="aids wrap" aria-labelledby="h-aids"><div class="aids-in">` +
    `<div><h2 id="h-aids"><a href="${esc(page)}">${t(...STUDY_AIDS_NAME)}${icon('arrow', 'fwd')}</a></h2>` +
    `<p>${t('Made by AI from the recordings, to make a class easier to follow. The spoken shiur is the authority.', 'נעשו בבינה מלאכותית מתוך ההקלטות, כדי להקל על ההאזנה. הקובע הוא השיעור עצמו.')}</p></div>` +
    `<ul>${m.study.parts.map((p) => `<li><a href="${esc(`${page}#${p}`)}">${t(STUDY_PARTS[p][0], STUDY_PARTS[p][1])}</a></li>`).join('')}</ul>` +
    `</div></section>`
  );
}

const SUPPORT_NAME = ['Support the archive', 'תמיכה בארכיון'] as const;

const AI_NAME = ['Connect your own AI', 'חיבור ה-AI שלכם'] as const;

/** Questions a visitor can start from; explore's `/ask` fills them in and sends nothing. */
const ASK_FIRST: [string, string][] = [
  ['Why do I feel far from Hashem?', 'למה אני מרגיש רחוק מה׳?'],
  ['What is bittul, in simple words?', 'מהו ביטול, במילים פשוטות?'],
];

/** "Ask the classes" (explore's `/ask`), under the search box. No second box: two in a row make a visitor guess. */
function askBand(m: PageModel): string {
  const ask = url(host(m, 'explore'), '/ask');
  // Each language's question is a link of its own: the words are in the address.
  const first = (l: 0 | 1): string =>
    ASK_FIRST.map((q) => `<li><a href="${esc(`${ask}?q=${encodeURIComponent(q[l])}`)}">${esc(q[l])}</a></li>`).join('');
  return (
    `<section class="ask wrap" aria-labelledby="h-ask"><div class="ask-in">` +
    `<div><h2 id="h-ask">${t('Ask the classes', 'שאלו את השיעורים')}</h2>` +
    `<p>${t(
      'Ask a question and get a short answer written by AI, with numbers that play the class where it’s discussed.',
      'שאלו שאלה וקבלו תשובה קצרה שנכתבה בידי AI, עם מספרים שמשמיעים את השיעור במקום שבו מדובר בכך.',
    )}</p><p class="ask-note">${t('Free, with sign-in. A few answers a day.', 'ללא תשלום, בהתחברות. כמה תשובות ביום.')}</p></div>` +
    `<div class="ask-go"><a class="ask-main" href="${esc(ask)}">${t('Ask a question', 'לשאול שאלה')}</a>` +
    `<ul class="ui-en" lang="en">${first(0)}</ul><ul class="ui-he" lang="he">${first(1)}</ul></div>` +
    `</div></section>`
  );
}

/** The archive inside the AI a visitor already uses (`/ai`). Hidden inside our own apps, where the AI's site doesn't open. */
function ownAi(): string {
  return (
    `<section class="aids own-ai app-promo wrap" aria-labelledby="h-own-ai"><div class="aids-in">` +
    `<div><h2 id="h-own-ai"><a href="/ai">${t(...AI_NAME)}${icon('arrow', 'fwd')}</a></h2>` +
    `<p>${t(
      'Connect the archive to Claude or ChatGPT, and it can look inside the classes for you and link you to the minute.',
      'מחברים את הארכיון ל-Claude או ל-ChatGPT, והוא מחפש בשבילכם בתוך השיעורים ומקשר לדקה המדויקת.',
    )}</p></div>` +
    `<ul><li><a href="/ai#claude">Claude</a></li><li><a href="/ai#chatgpt">ChatGPT</a></li><li><a href="/ai#other">${t('Another AI', 'AI אחר')}</a></li><li><a href="/ai#ask">${t('What to ask', 'מה לשאול')}</a></li></ul>` +
    `</div></section>`
  );
}

function ways(m: PageModel): string {
  const a = url(host(m, 'archive'), '').replace(/\/$/, '');
  const x = url(host(m, 'explore'), '').replace(/\/$/, '');
  const li = (base: string, path: string, en: string, he: string) => `<li><a href="${esc(base + path)}">${t(en, he)}</a></li>`;
  return (
    `<section class="ways wrap" aria-labelledby="h-ways"><h2 class="vh" id="h-ways">${t('Two ways in', 'שני שערים')}</h2>` +
    `<article class="way way-archive ${ARCHIVE_CARD_CLASSES}">` +
    `<p class="kicker">${t('Read and listen', 'לקרוא ולהאזין')}</p>` +
    `<h3><a href="${esc(a + '/')}">${siteName(m, 'archive')}</a></h3>` +
    `<p class="desc">${t(
      'Every recording, on its own page. Browse by speaker, sefer, parsha, date.',
      'כל הקלטה בעמוד משלה. עיון לפי מגיד שיעור, ספר, פרשה ותאריך.',
    )}</p>` +
    `<ul class="idx">` +
    li(a, '/speakers', 'Speakers', 'מגידי שיעור') +
    li(a, '/seforim', 'Seforim', 'ספרים') +
    li(a, '/calendar', 'Calendar', 'לוח השנה') +
    li(a, '/topics', 'Topics', 'נושאים') +
    li(a, '/series', 'Series', 'סדרות') +
    li(a, '/sources', 'Sources', 'מקורות') +
    `</ul>` +
    `<p class="foot"><span>${t('Fast, printable, works everywhere.', 'מהיר, נוח להדפסה, עובד בכל מקום.')}</span>` +
    `<a class="go" href="${esc(a + '/')}" aria-hidden="true" tabindex="-1">${icon('arrow', 'fwd')}</a></p>` +
    `</article>` +
    `<article class="way way-explore ${EXPLORE_CARD_CLASSES}">` +
    `<p class="kicker">${t('Find your way', 'למצוא את הדרך')}</p>` +
    `<h3><a href="${esc(x + '/')}">${siteName(m, 'explore')}</a></h3>` +
    `<p class="desc">${t(
      'The same recordings as a map: today’s learning, a sefer chapter by chapter, a queue that remembers.',
      'אותן ההקלטות, כמפה: הלימוד של היום, ספר פרק אחר פרק, ותור שזוכר איפה עצרת.',
    )}</p>` +
    `<ul class="pills">` +
    li(x, '/today', 'Today', 'היום') +
    li(x, '/browse', 'Browse', 'עיון') +
    li(x, '/seforim', 'Seforim', 'ספרים') +
    li(x, '/speakers', 'Speakers', 'מגידי שיעור') +
    `</ul>` +
    `<p class="foot"><span>${t('Interactive, for long listening.', 'אינטראקטיבי, להאזנה ארוכה.')}</span>` +
    `<a class="go" href="${esc(x + '/')}" aria-hidden="true" tabindex="-1">${icon('arrow', 'fwd')}</a></p>` +
    `</article></section>`
  );
}

/** Classes and inline custom properties of a mini-site card (types.ts `CardTokens`). */
export function cardAttrs(e: RegistryEntry): { cls: string; style: string } {
  const w = e.card.wa;
  const word = /^[a-z]+$/;
  const cls = [`wa-theme-${w.theme}`, `wa-palette-${w.palette}`, `wa-brand-${w.brand}`]
    .filter((c) => word.test(c.split('-').pop()!))
    .concat(w.scheme === 'dark' ? ['wa-dark'] : [])
    .join(' ');
  const style = Object.entries(e.card.vars)
    .filter(([k, v]) => /^--[a-z][a-z0-9-]*$/.test(k) && isSafeCssValue(v))
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return { cls, style };
}

/** A token value from the registry may only be a colour, a length or a font list: no url(), no braces or semicolons. */
export function isSafeCssValue(v: string): boolean {
  return v.length <= 200 && /^[\w\s#%.,()"'+\-/*]+$/.test(v) && !/url\s*\(|expression|image|\\/i.test(v);
}

function miniCard(m: PageModel, e: RegistryEntry, rotate?: 'before_yom_tov' | 'otherwise'): string {
  const { cls, style } = cardAttrs(e);
  const g = GROUPS[e.group] ?? ['', ''];
  const badge = rotate
    ? `<span class="g g-now">${icon('calendar')}${rotate === 'before_yom_tov' ? t('Coming up', 'לקראת החג') : t('This week', 'השבוע')}</span>`
    : `<span class="g">${t(g[0], g[1])}</span>`;
  return (
    `<li${rotate ? ` data-rotate="${rotate}"${rotate === 'before_yom_tov' ? ' hidden' : ''}` : ''}>` +
    `<a class="mini ${cls}"${style ? ` style="${esc(style)}"` : ''} href="${esc(url(host(m, 'mini'), `/${encodeURIComponent(e.slug)}/`))}">` +
    badge +
    `<span class="nm"><span class="ui-en"><strong lang="en">${esc(e.name.en)}</strong><span class="alt" lang="he">${esc(e.name.he)}</span></span>` +
    `<span class="ui-he"><strong lang="he">${esc(e.name.he)}</strong><span class="alt" lang="en">${esc(e.name.en)}</span></span></span>` +
    `<span class="tl" dir="auto">${tx(e.tagline.en, e.tagline.he)}</span>` +
    `<span class="n">${t(`${num(e.recordings)} recordings · ${num(e.hours)} hours`, `${num(e.recordings)} שיעורים · ${num(e.hours)} שעות`)}${icon('arrow', 'fwd')}</span>` +
    `</a></li>`
  );
}

function minis(m: PageModel): string {
  const cal = m.rotate.otherwise ?? m.rotate.beforeYomTov;
  if (!m.featured.length && !cal) return '';
  const cards =
    m.featured.map((e) => miniCard(m, e)).join('') +
    (m.rotate.otherwise ? miniCard(m, m.rotate.otherwise, 'otherwise') : '') +
    (m.rotate.beforeYomTov ? miniCard(m, m.rotate.beforeYomTov, m.rotate.otherwise ? 'before_yom_tov' : undefined) : '');
  const n = m.featured.length + (cal ? 1 : 0);
  return (
    `<section class="minis wrap" aria-labelledby="h-minis">` +
    `<div class="sh"><div><h2 id="h-minis">${siteName(m, 'mini')}</h2>` +
    `<p>${t('Small sites, each built around one way of learning.', 'אתרים קטנים, כל אחד בנוי סביב דרך לימוד אחת.')}</p></div>` +
    `<a class="all" href="${esc(url(host(m, 'mini')))}">${t(`All collections (${m.miniCount})`, `כל האוספים (${m.miniCount})`)}${icon('arrow', 'fwd')}</a></div>` +
    `<ul class="grid" data-n="${n}">${cards}</ul></section>`
  );
}

function langList(ls: string[]): string {
  const en = ls.map((l) => LANGS[l]?.[0] ?? l).join(', ');
  const he = ls.map((l) => LANGS[l]?.[1] ?? l).join(', ');
  return t(esc(en), esc(he));
}

function teacherCard(m: PageModel, x: Teacher): string {
  return (
    `<li><a class="teacher" href="${esc(url(host(m, x.host), x.path))}">` +
    `<span class="av">${icon('speaker')}</span>` +
    `<span class="tb"><strong>${tx(x.name.en, x.name.he)}</strong>` +
    (x.note ? `<span class="meta">${tx(x.note.en, x.note.he)}</span>` : '') +
    `<span class="meta">${t(`${num(x.recordings)} recordings · ${num(x.hours)} hours`, `${num(x.recordings)} הקלטות · ${num(x.hours)} שעות`)}` +
    (x.langs.length ? ` · ${langList(x.langs)}` : '') +
    `</span></span>${icon('arrow', 'fwd')}</a></li>`
  );
}

function teachers(m: PageModel): string {
  if (!m.teachers.length) return '';
  return (
    `<section class="teachers wrap" aria-labelledby="h-teachers"><div class="sh"><div>` +
    `<h2 id="h-teachers">${t('Teachers’ collections', 'אוספי המלמדים')}</h2>` +
    `<p>${t('Recordings the teachers shared or published themselves.', 'הקלטות שהמלמדים עצמם שיתפו או פרסמו.')}</p></div></div>` +
    `<ul class="tgrid">${m.teachers.map((x) => teacherCard(m, x)).join('')}</ul></section>`
  );
}

function teacherNames(m: PageModel, l: 'en' | 'he', host?: 'archive' | 'mini'): string {
  const ns = m.teachers.filter((x) => !host || x.host === host).map((x) => esc(x.name[l]));
  if (ns.length < 2) return ns.join('');
  return l === 'en' ? `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}` : `${ns.slice(0, -1).join(', ')} ו${ns.at(-1)}`;
}

function aboutBlocks(m: PageModel, level: 'h2' | 'h3'): string {
  const both = num(m.counts.bothSites);
  const by = m.manifest.counts.by_src;
  // "1,253 chasidut.net recordings and 3,303 on the @chassidus YouTube channel": per source, from the index.
  const copied = joinNames(
    sourcesIn(by).flatMap((s) => {
      const n = m.counts.copies[s.src];
      return n ? [{ en: `${num(n)} ${s.collection ? 'in the collection of' : 'on'} ${s.name.en}`, he: `${num(n)} ב${s.collection ? 'אוסף ' : ''}${s.name.he}` }] : [];
    }),
  );
  const copies = copied.en ? `, and other recordings are copies of ones already here (${copied.en})` : '';
  const copiesHe = copied.he ? `, והקלטות נוספות הן עותקים של הקלטות שכבר כאן (${copied.he})` : '';
  const linked = (s: SourceInfo) => {
    const a = (l: string) => (s.url ? `<a href="${esc(s.url)}">${l}</a>` : l);
    const site = s.site && s.site !== s.name.en ? ` (${s.site})` : '';
    return { en: a(esc(s.name.en)) + site, he: a(esc(s.name.he)) + site };
  };
  // zichronos.app is one teller's stories: named with him, after the teachers' recordings.
  const pub = sourcesIn(by, 'public');
  const open = joinNames(pub.filter((s) => s.src !== 'zichronos').map(linked));
  const zich = pub.filter((s) => s.src === 'zichronos').map(linked)[0];
  // The teller of zichronos.app as his card names him (the mini-site's name, the data's speaker form).
  const z = m.teachers.find((x) => x.key === 'seligson')?.name ?? { en: 'Reb Michoel Seligson', he: "ר' מיכאל זעליגסאן" };
  const n = m.study.notes;
  const notes = n
    ? { en: `AI notes are ready for ${num(n)} recordings so far, and the transcripts they were made from are not published. `, he: `עד כה יש סיכומי AI ל-${num(n)} הקלטות, והתמלולים שמהם נעשו אינם מתפרסמים. ` }
    : { en: '', he: '' };
  const block = (h: string, p: string) => `<div><${level}>${h}</${level}><p>${p}</p></div>`;
  return (
    block(
      t('Where the recordings come from', 'מאין ההקלטות'),
      t(
        `Public archives of shiurim: ${open.en}; the recordings ${teacherNames(m, 'en', 'archive')} shared${zich ? `; and ${esc(z.en)}'s stories from ${zich.en}` : ''}. Every recording links back to its source, except those from Otzer HaChassidus.`,
        `ארכיונים ציבוריים של שיעורים: ${open.he}; ההקלטות ששיתפו ${teacherNames(m, 'he', 'archive')}${zich ? `; וסיפוריו של ${esc(z.he)} מ${zich.he}` : ''}. כל הקלטה מקשרת למקורה, חוץ מההקלטות מאוצר החסידות.`,
      ),
    ) +
    block(
      t('The same recording, twice', 'אותה הקלטה, פעמיים'),
      t(
        `Many classes are on more than one site. ${both} recordings are on both Heichal Menachem and Otzer HaChassidus${copies}; each is shown once, with the other copy listed beside it.`,
        `שיעורים רבים נמצאים ביותר מאתר אחד. ${both} הקלטות נמצאות גם בהיכל מנחם וגם באוצר החסידות${copiesHe}; כל אחת מוצגת פעם אחת, והעותק השני רשום לצדה.`,
      ),
    ) +
    block(
      t('Not here yet', 'מה עוד חסר'),
      t(
        `${notes.en}The dates most classes were given are unknown: a date on a recording is the day it is about, or the year of the text.`,
        `${notes.he}תאריכי אמירתם של רוב השיעורים אינם ידועים: תאריך שעל הקלטה הוא היום שהיא עוסקת בו, או שנת הטקסט.`,
      ),
    )
  );
}

function about(m: PageModel): string {
  return (
    `<section class="about wrap" id="about" aria-labelledby="h-about"><div class="sh"><div><h2 id="h-about">${t('About', 'אודות')}</h2></div>` +
    `<a class="all" href="/about">${t('More about the project', 'עוד על הפרויקט')}${icon('arrow', 'fwd')}</a></div>` +
    `<div class="cols">${aboutBlocks(m, 'h3')}</div></section>`
  );
}

function footer(m: PageModel): string {
  const data = url(host(m, 'archive'), '/data/v1/manifest.json');
  return (
    `<footer class="foot-site"><div class="wrap">` +
    `<p>${t('Recordings', 'ההקלטות')}: ` +
    sourcesIn(m.manifest.counts.by_src, 'public').map((s) => t(esc(s.name.en), esc(s.name.he))).join(' · ') +
    m.teachers.filter((x) => x.host === 'archive').map((x) => ` · ${tx(x.name.en, x.name.he)}`).join('') +
    `</p><p class="links"><a href="/about">${t('About', 'אודות')}</a>` +
    `<a href="/download">${t('Download shiurim', 'הורדת שיעורים')}</a>` +
    `<a class="app-promo" href="/ai">${t(...AI_NAME)}</a>` +
    `<a class="app-promo" href="${esc(APP_URL)}">${t('Android app', 'אפליקציה לאנדרואיד')}</a>` +
    `<a class="app-promo" href="/support">${t(...SUPPORT_NAME)}</a>` +
    `<a href="${esc(data)}">${t('Open data', 'נתונים פתוחים')}</a>` +
    `<a href="${esc(url(host(m, 'archive')))}">${siteName(m, 'archive')}</a>` +
    `<a href="${esc(url(host(m, 'explore')))}">${siteName(m, 'explore')}</a>` +
    `<a href="${esc(url(host(m, 'mini')))}">${siteName(m, 'mini')}</a>` +
    `<span class="build">${t('Data build', 'גרסת נתונים')} <code>${esc(m.build)}</code></span></p>` +
    `</div></footer>`
  );
}

function shell(m: PageModel, a: Assets, page: Page, main: string, tail = ''): string {
  return (
    `<!doctype html><html lang="en" dir="ltr" data-ui="en" class="${HOME_CLASSES}">` +
    head(m, a, page) +
    `<body>${SPRITE}<a class="skip" href="#main">${t('Skip to content', 'דילוג לתוכן')}</a>` +
    header(m, a) +
    `<main id="main">${main}</main>` +
    footer(m) +
    tail +
    `</body></html>\n`
  );
}

export function renderIndex(m: PageModel, a: Assets): string {
  return shell(
    m,
    a,
    'home',
    hero(m, a) + askBand(m) + todayStrip(m) + studyAids(m) + ways(m) + ownAi() + minis(m) + teachers(m) + about(m),
    `<script>${a.todayScript}</script>`,
  );
}

export function renderAbout(m: PageModel, a: Assets): string {
  const arch = host(m, 'archive');
  const c = m.counts;
  const main =
    `<section class="page wrap" aria-labelledby="h-page"><h1 id="h-page">${t('About', 'אודות')}</h1>` +
    `<p class="lead">${t(
      `${num(c.recordings)} recordings, ${num(c.hours)} hours listed, by ${num(c.speakers)} speakers. This page says where they come from and what the sites can and cannot tell you.`,
      `${num(c.recordings)} הקלטות, ${num(c.hours)} שעות רשומות, של ${num(c.speakers)} מגידי שיעור. כאן מוסבר מאין הן באות, ומה האתרים יודעים ומה לא.`,
    )}</p>` +
    `<div class="prose">${aboutBlocks(m, 'h2')}` +
    `<div><h2>${t('Four sites, one archive', 'ארבעה אתרים, ארכיון אחד')}</h2><p>${t(
      `This page is the front door. <a href="${esc(url(arch))}">The Archive</a> gives every recording its own page; <a href="${esc(url(host(m, 'explore')))}">Explore</a> shows the same recordings as a map; <a href="${esc(url(host(m, 'mini')))}">Collections</a> are small sites built around one way of learning. The interface is in English or Hebrew on all four, and the choice carries from one to the next.`,
      `זה שער הכניסה. <a href="${esc(url(arch))}">הארכיון</a> נותן לכל הקלטה עמוד משלה; <a href="${esc(url(host(m, 'explore')))}">הסייר</a> מציג את אותן ההקלטות כמפה; <a href="${esc(url(host(m, 'mini')))}">האוספים</a> הם אתרים קטנים שכל אחד בנוי סביב דרך לימוד אחת. הממשק באנגלית או בעברית בכל הארבעה, והבחירה עוברת מאתר לאתר.`,
    )}</p></div>` +
    `<div class="app-promo"><h2>${t(...AI_NAME)}</h2><p>${t(
      'You can connect the archive to Claude, ChatGPT or another AI that takes connectors. It then searches the classes, opens their notes and reads the seforim here while it answers you, and links each class it used. It runs on your own account with that AI; here it is free and needs no account. <a href="/ai">How to connect it</a>.',
      'אפשר לחבר את הארכיון ל-Claude, ל-ChatGPT או ל-AI אחר שמקבל מחברים. בזמן שהוא עונה לכם הוא מחפש בשיעורים, פותח את הסיכומים שלהם וקורא כאן בספרים, ומקשר לכל שיעור שהשתמש בו. הוא פועל בחשבון שלכם אצל אותו AI; כאן זה בחינם ובלי חשבון. <a href="/ai">איך מחברים</a>.',
    )}</p></div>` +
    `<div class="app-promo"><h2>${t(...SUPPORT_NAME)}</h2><p>${t(
      'One person builds and pays for this project. <a href="/support">What it costs, and how to help</a>.',
      'אדם אחד בונה את הפרויקט ומשלם עליו. <a href="/support">כמה זה עולה, ואיך אפשר לעזור</a>.',
    )}</p></div>` +
    `<div><h2>${t('Open data', 'נתונים פתוחים')}</h2><p>${t(
      `The catalog behind the sites is published as JSON, starting from <a href="${esc(url(arch, '/data/v1/manifest.json'))}">manifest.json</a>. Data build <code>${esc(m.build)}</code>.`,
      `הקטלוג שמאחורי האתרים מתפרסם כ-JSON, החל מ-<a href="${esc(url(arch, '/data/v1/manifest.json'))}">manifest.json</a>. גרסת נתונים <code>${esc(m.build)}</code>.`,
    )}</p></div>` +
    `</div></section>`;
  return shell(m, a, 'about', main);
}

/**
 * `/ai` (ai.html): how to connect the archive's MCP server (apps/search, README.md#mcp) to an AI, step by step. The names of
 * buttons are those of the AIs' own help pages on 2026-12-30; when they move, this page moves with them.
 */
export function renderAi(m: PageModel, a: Assets): string {
  const address = `<code class="ai-url" dir="ltr">${esc(url(m.config.mcp_host, '/mcp'))}</code>`;
  const n = m.study.notes;
  const step = (en: string, he: string): string => `<li>${t(en, he)}</li>`;
  const ask = (en: string, he: string): string => `<li>${t(`“${en}”`, `״${he}״`)}</li>`;
  const main =
    `<section class="page dl ai wrap" aria-labelledby="h-page">` +
    `<p class="kicker">${t('For Claude, ChatGPT and others', 'ל-Claude, ל-ChatGPT ולאחרים')}</p>` +
    `<h1 id="h-page">${t('Connect your own AI to the classes', 'חיבור ה-AI שלכם לשיעורים')}</h1>` +
    `<p class="lead">${t(
      'Connect the archive once, and the AI you already use can look inside the classes while it answers you. It gives you links that open a class at the minute it speaks about your question.',
      'מחברים את הארכיון פעם אחת, וה-AI שאתם כבר משתמשים בו יכול לחפש בתוך השיעורים בזמן שהוא עונה לכם. הוא נותן קישורים שפותחים את השיעור בדקה שבה מדברים על השאלה שלכם.',
    )}</p>` +
    `<div class="ai-address"><h2 id="address">${t('The address to connect', 'הכתובת לחיבור')}</h2><p>${address}</p>` +
    `<p>${t('It is free, and you don’t sign in to anything here.', 'זה בחינם, ואין צורך להתחבר כאן לחשבון.')}</p></div>` +
    `<nav class="dl-toc" aria-label="On this page"><a href="#claude">Claude</a><a href="#chatgpt">ChatGPT</a>` +
    `<a href="#other">${t('Another AI', 'AI אחר')}</a><a href="#ask">${t('What to ask', 'מה לשאול')}</a><a href="#know">${t('Good to know', 'כדאי לדעת')}</a></nav>` +
    `<div class="dl-body"><div class="dl-prose">` +
    `<h2 id="claude">Claude</h2><ol class="dl-steps">` +
    step(
      `On a computer, open <a href="https://claude.ai/customize/connectors">claude.ai/customize/connectors</a>, the ${OS('Connectors')} page.`,
      `במחשב, פותחים את <a href="https://claude.ai/customize/connectors">claude.ai/customize/connectors</a>, עמוד ${OS('Connectors')}.`,
    ) +
    step(`Click ${OS('+ Add')}, then ${OS('Add custom connector')}.`, `לוחצים ${OS('+ Add')} ואז ${OS('Add custom connector')}.`) +
    step(`Paste the address above and click ${OS('Continue')}.`, `מדביקים את הכתובת שלמעלה ולוחצים ${OS('Continue')}.`) +
    step(`If it asks how to sign in, choose ${OS('No sign-in')}. Click ${OS('Add')}.`, `אם נשאלים איך להתחבר, בוחרים ${OS('No sign-in')}. לוחצים ${OS('Add')}.`) +
    step(
      `In a chat, click the ${OS('+')} at the bottom, then ${OS('Connectors')}, and check that the archive is on.`,
      `בשיחה, לוחצים על ${OS('+')} שלמטה, אחר כך ${OS('Connectors')}, ובודקים שהארכיון מופעל.`,
    ) +
    `</ol><p>${t(
      'It works on every plan. A free account can have one connector of this kind. After that it is in the Claude app on your phone too. In a Team or Enterprise account an owner adds it first, in the organization’s settings.',
      'זה פועל בכל המסלולים. בחשבון חינמי אפשר להוסיף מחבר אחד כזה. אחר כך הוא נמצא גם באפליקציה של Claude בטלפון. בחשבון Team או Enterprise בעל החשבון מוסיף אותו קודם, בהגדרות הארגון.',
    )}</p>` +
    `<h2 id="chatgpt">ChatGPT</h2><ol class="dl-steps">` +
    step(
      `On a computer, open <a href="https://chatgpt.com/">chatgpt.com</a> and go to ${OS('Plugins')}. Click the plus button, then ${OS('Add custom MCP server')}.`,
      `במחשב, פותחים את <a href="https://chatgpt.com/">chatgpt.com</a> ועוברים אל ${OS('Plugins')}. לוחצים על כפתור הפלוס ואז ${OS('Add custom MCP server')}.`,
    ) +
    step('Give it a name, such as “Chassidus archive”, and paste the address above.', 'נותנים לו שם, למשל ״Chassidus archive״, ומדביקים את הכתובת שלמעלה.') +
    step(
      `Under ${OS('Authentication')} choose ${OS('No authentication')}. ChatGPT warns about every server that is added by hand; read it, and accept if you agree.`,
      `תחת ${OS('Authentication')} בוחרים ${OS('No authentication')}. ChatGPT מזהיר על כל שרת שמוסיפים ביד; קוראים, ומאשרים אם מסכימים.`,
    ) +
    step(`Click ${OS('Create as a plugin')} and install it from your own plugins.`, `לוחצים ${OS('Create as a plugin')} ומתקינים אותו מתוך התוספים שלכם.`) +
    step(`In a chat, type ${OS('@')} and pick it.`, `בשיחה, כותבים ${OS('@')} ובוחרים אותו.`) +
    `</ol><p>${t(
      `Don’t see it? Turn on ${OS('Developer mode')} in ${OS('Settings → Security and login')}. Not every ChatGPT account has this, and in a workspace the administrator decides.`,
      `לא רואים את זה? מפעילים ${OS('Developer mode')} תחת ${OS('Settings → Security and login')}. לא בכל חשבון ChatGPT זה קיים, ובחשבון של ארגון המנהל מחליט.`,
    )}</p>` +
    `<h2 id="other">${t('Another AI', 'AI אחר')}</h2><p>${t(
      'Any AI program that takes a remote MCP server can use it. Give it the address above, with no sign-in. The transport is “streamable HTTP”.',
      'כל תוכנת AI שמקבלת שרת MCP מרוחק יכולה להשתמש בו. נותנים לה את הכתובת שלמעלה, בלי התחברות. סוג התעבורה הוא ״streamable HTTP״.',
    )}</p>` +
    `<h2 id="ask">${t('What to ask', 'מה לשאול')}</h2><p>${t('Ask as you would ask a friend who knows the archive. If it answers without looking, tell it to search the archive.', 'שואלים כמו ששואלים חבר שמכיר את הארכיון. אם הוא עונה בלי לחפש, אומרים לו לחפש בארכיון.')}</p><ul class="ai-ask">` +
    ask('Why do foreign thoughts come during davening? Find me classes that explain it.', 'למה באות מחשבות זרות באמצע התפילה? מצא לי שיעורים שמסבירים את זה.') +
    ask('I’m learning Tanya chapter 32. Which classes in English teach it, and where do they reach the third paragraph?', 'אני לומד תניא פרק לב. אילו שיעורים בעברית מלמדים אותו, ואיפה הם מגיעים לפסקה השלישית?') +
    ask('Make me a half-hour playlist on bitachon from classes in English: short parts, with where each one begins and ends.', 'תכין לי פלייליסט של חצי שעה על ביטחון משיעורים בעברית: קטעים קצרים, ואיפה כל אחד מתחיל ונגמר.') +
    ask('I’m new to Chassidus and have two hours a week. Plan a month of whole classes for me on the special days of the Chassidic year, such as Yud Tes Kislev, the easier ones first.', 'אני חדש בחסידות ויש לי שעתיים בשבוע. תכין לי תוכנית לחודש של שיעורים שלמים על הימים המיוחדים בשנה החסידית, כמו י״ט כסלו, מהקל אל הקשה.') +
    ask('Open the notes on this class and tell me which part to hear if I have ten minutes.', 'פתח את הסיכום של השיעור הזה ותגיד לי איזה חלק לשמוע אם יש לי עשר דקות.') +
    `</ul></div><aside class="dl-aside" id="know" aria-label="Good to know">` +
    `<div class="dl-card"><h2>${t('Listen to the class', 'שומעים את השיעור')}</h2><p>${t(
      'The notes it reads were written by AI from the recordings, and your AI then puts them in its own words. Both can be mistaken. The spoken shiur is the authority, so open the link. For a halachic question ask a rav.',
      'הסיכומים שהוא קורא נכתבו בבינה מלאכותית מתוך ההקלטות, וה-AI שלכם מנסח אותם שוב במילים שלו. בשניהם ייתכנו טעויות. הקובע הוא השיעור עצמו, לכן פתחו את הקישור. בשאלה הלכתית שואלים רב.',
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('What it can find', 'מה הוא יכול למצוא')}</h2><p>${t(
      `It can look up every recording by speaker, sefer, date and title${n ? `. Inside the class it can look only where there are notes, ${num(n)} recordings so far, and more are added` : ', and look inside those that have notes'}. It can also read Tanya, Torah Or, Likkutei Torah and more of the seforim.`,
      `הוא יכול לאתר כל הקלטה לפי מגיד שיעור, ספר, תאריך וכותרת${n ? `. בתוך השיעור הוא מחפש רק היכן שיש סיכום, ${num(n)} הקלטות עד כה, ונוספים עוד` : ', ולחפש בתוך אלה שיש להן סיכום'}. הוא יכול גם לקרוא בתניא, בתורה אור, בלקוטי תורה ובספרים נוספים.`,
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('Your privacy', 'הפרטיות שלכם')}</h2><p>${t(
      `Your AI sends us the words it searches for and what it opens, and nothing about who you are. Your chat stays between you and that AI, under its own terms. It can only read here; it can’t change anything. <a href="${esc(url(host(m, 'archive'), '/about/privacy#ai'))}">More on privacy</a>.`,
      `ה-AI שלכם שולח אלינו את המילים שהוא מחפש ומה הוא פותח, ולא שום פרט על מי שאתם. השיחה נשארת ביניכם לבינו, לפי התנאים שלו. הוא יכול רק לקרוא כאן, ולא לשנות דבר. <a href="${esc(url(host(m, 'archive'), '/about/privacy#ai'))}">עוד על פרטיות</a>.`,
    )}</p></div>` +
    `</aside></div></section>`;
  return shell(m, a, 'ai', main);
}

/**
 * `/support` (support.html): what the project costs and how to help pay for it. The owner is not a 501(c)(3), so the page
 * says "support", never "donate" or "charity" of what goes to him, and says plainly that nothing sent is tax-deductible. Google Play and Apple
 * let only approved nonprofits collect outside their own billing, so inside our own apps every link here and the ways to
 * give are hidden (`app-promo`). No amount is named except the one the owner gave.
 */
export function renderSupport(m: PageModel, a: Assets): string {
  const way = (name: string, en: string, he: string, act: string): string =>
    `<li class="dl-card"><h3 lang="en" dir="ltr">${name}</h3><p>${t(en, he)}</p>${act}</li>`;
  const go = (href: string, en: string, he: string): string => `<a class="dl-get-a" href="${esc(href)}">${t(en, he)}</a>`;
  const cost = (en: string, he: string, enP: string, heP: string): string => `<h3>${t(en, he)}</h3><p>${t(enP, heP)}</p>`;
  // The sources' own pages, apart from the owner's accounts: that money is theirs. The page that shows the link is genuine follows it.
  const theirs = supportable(m.manifest.counts.by_src).map((s) => {
    const o = s.support.official;
    const shown = o ? ` <span class="give-from">(${t('linked from', 'הקישור מתוך')} <a href="${esc(o.url)}">${tx(o.en, o.he)}</a>)</span>` : '';
    return `<li><a href="${esc(s.support.url)}">${tx(s.name.en[0]!.toUpperCase() + s.name.en.slice(1), s.name.he)}</a>${shown}</li>`;
  });
  const own = theirs.length
    ? `<section class="give-theirs app-promo" aria-labelledby="sources"><h2 id="sources">${t('Support the people behind the classes', 'תמיכה במי שמאחורי השיעורים')}</h2>` +
      `<p>${t(
        'The classes here come from the work of other people, and these take donations on their own pages. What you give there goes to them. None of it comes to this project, and they have no part in running it.',
        'השיעורים שכאן באים מעמלם של אחרים, ואלה מקבלים תרומות בעמודים שלהם. מה שנותנים שם מגיע אליהם. שום דבר ממנו אינו מגיע לפרויקט הזה, ואין להם חלק בניהולו.',
      )}</p><ul>${theirs.join('')}</ul></section>`
    : '';
  const main =
    `<section class="page dl support wrap" aria-labelledby="h-page">` +
    `<p class="kicker">${t('Optional', 'רשות')}</p>` +
    `<h1 id="h-page">${t(...SUPPORT_NAME)}</h1>` +
    `<p class="lead">${t(
      'You can listen to every shiur here without paying. One person builds the sites and the app and pays the bills. If you’d like to help with them, any amount is welcome.',
      'אפשר להאזין כאן לכל השיעורים בלי לשלם. אדם אחד בונה את האתרים ואת האפליקציה ומשלם את החשבונות. מי שרוצה לעזור בהם, כל סכום יתקבל בברכה.',
    )}</p>` +
    `<section class="app-promo" aria-labelledby="ways"><h2 id="ways" class="vh">${t('Ways to give', 'איך נותנים')}</h2><ul class="give">` +
    way('PayPal', 'With a card or a PayPal balance.', 'בכרטיס או מיתרת PayPal.', go(SUPPORT.paypal, 'Open PayPal', 'לפתיחת PayPal')) +
    way('Cash App', 'From the Cash App on your phone.', 'מאפליקציית Cash App בטלפון.', go(SUPPORT.cashapp, 'Open Cash App', 'לפתיחת Cash App')) +
    way('Zelle', 'From your bank’s app. Send to this address:', 'מהאפליקציה של הבנק. שולחים לכתובת הזו:', `<code class="ai-url" dir="ltr">${esc(SUPPORT.zelle)}</code>`) +
    `</ul><p class="give-note"><strong>${t('Not tax-deductible.', 'לא מוכר לצורכי מס.')}</strong> ${t(
      'This is a personal project, not a registered charity or nonprofit. What you send goes to Yehuda Ringler, who runs it, and you can’t deduct it from your taxes.',
      'זה פרויקט פרטי, ולא עמותה או מוסד צדקה רשום. מה ששולחים מגיע ליהודה רינגלר, שמנהל אותו, ואינו מזכה בניכוי או בזיכוי ממס.',
    )}</p></section>` +
    `<div class="dl-body"><div class="dl-prose">` +
    `<h2>${t('What it pays for', 'על מה משלמים')}</h2>` +
    cost(
      'Web hosting',
      'אחסון האתרים',
      'The sites run on Cloudflare, for $5 a month.',
      'האתרים פועלים על Cloudflare, ב-5 דולר לחודש.',
    ) +
    cost(
      'Media hosting',
      'אחסון ההקלטות',
      'Some of the recordings are kept on our own storage, and the bill grows with every collection that is added.',
      'חלק מההקלטות שמורות באחסון שלנו, והחשבון גדל עם כל אוסף שנוסף.',
    ) +
    cost(
      'Building it',
      'הפיתוח',
      'The sites and the app are built with Claude, an AI that writes code. That is a monthly subscription.',
      'האתרים והאפליקציה נבנים בעזרת Claude, בינה מלאכותית שכותבת קוד, במנוי חודשי.',
    ) +
    cost(
      'AI for the classes',
      'AI לשיעורים',
      'Transcribing recordings, searching them by meaning and answering questions are paid for by use. The answers have a fixed budget. When it is used up, search goes on without them until the budget renews.',
      'תמלול ההקלטות, חיפוש לפי משמעות ומענה על שאלות עולים לפי השימוש. לתשובות יש תקציב קבוע. כשהוא נגמר, החיפוש ממשיך בלעדיהן עד שהתקציב מתחדש.',
    ) +
    cost(
      'Maintenance',
      'תחזוקה',
      'Keeping the sites and the app working: updates, repairs and the smaller bills that come with them.',
      'כדי שהאתרים והאפליקציה ימשיכו לפעול: עדכונים, תיקונים והחשבונות הקטנים שבאים איתם.',
    ) +
    `</div><aside class="dl-aside" aria-label="Good to know">` +
    `<div class="dl-card"><h2>${t('Only for this project', 'רק לפרויקט הזה')}</h2><p>${t(
      'It doesn’t go to the teachers, or to the sites the recordings come from.',
      'הכסף אינו מגיע למגידי השיעורים או לאתרים שההקלטות באות מהם.',
    )}${own ? ` <span class="app-promo">${t('Some of them have <a href="#sources">a page of their own</a>.', 'לכמה מהם יש <a href="#sources">עמוד משלהם</a>.')}</span>` : ''}</p></div>` +
    `<div class="dl-card"><h2>${t('Nothing changes if you don’t', 'גם בלי לתת, הכול אותו דבר')}</h2><p>${t(
      'Giving doesn’t unlock anything, and everyone gets the same archive.',
      'נתינה אינה פותחת שום תוספת, והארכיון זהה לכולם.',
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('More from the same person', 'עוד מאותו אדם')}</h2><p>${t(
      'This archive is one of the projects at <a href="https://torahlearningtools.com/">torahlearningtools.com</a>. One to see next: <a href="https://rabbigoldsteinstories.torahlearningtools.com/">Rabbi Goldstein’s stories</a>, Jewish stories for children, free to listen to.',
      'הארכיון הזה הוא אחד הפרויקטים שב-<a href="https://torahlearningtools.com/"><bdi dir="ltr">torahlearningtools.com</bdi></a>. כדאי לראות גם את <a href="https://rabbigoldsteinstories.torahlearningtools.com/">הסיפורים של הרב גולדשטיין</a>, סיפורים יהודיים לילדים, להאזנה בחינם.',
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('Questions?', 'שאלות?')}</h2><p>${t('Write to', 'כתבו אל')} <a href="mailto:${esc(SUPPORT.contact)}"><bdi dir="ltr">${esc(SUPPORT.contact)}</bdi></a>.</p></div>` +
    `</aside></div>${own}</section>`;
  return shell(m, a, 'support', main);
}

export function renderNotFound(m: PageModel, a: Assets): string {
  const main =
    `<section class="page nf wrap" aria-labelledby="h-page"><p class="code" aria-hidden="true">404</p>` +
    `<h1 id="h-page">${t('This page isn’t here.', 'העמוד הזה לא נמצא.')}</h1>` +
    `<p class="lead">${t(
      'The address may be mistyped, or the page may have moved. Search the archive, or start from the front page.',
      'ייתכן שהכתובת שגויה או שהעמוד הועבר. אפשר לחפש בארכיון, או להתחיל מעמוד הבית.',
    )}</p>` +
    searchForm(m, 'q404') +
    `<p><a class="back" href="/">${t('Go to the front page', 'לעמוד הבית')}${icon('arrow', 'fwd')}</a></p></section>`;
  return shell(m, a, 'notfound', main);
}

/** What the operating systems' dialogs say, in English on both interfaces (`<strong lang="en" dir="ltr">`). */
const OS = (s: string): string => `<strong lang="en" dir="ltr">${esc(s)}</strong>`;

/** The size of a file, filled in by the download script from the release manifest (hidden until then). */
const sizeOf = (f: { path: string }): string => `<span class="dl-size" data-size-of="${esc(f.path)}" hidden><bdi dir="ltr"></bdi></span>`;

/** A file name, left to right in both interfaces. */
const fname = (name: string): string => `<bdi dir="ltr">${esc(name)}</bdi>`;

/**
 * `/download` (download.html): the Chassidus Shiurim Downloader (`downloader/`). Two big buttons
 * (Windows, and Mac with an Apple chip), the Intel Mac line under them, what the program does, the
 * first-run warnings of Windows and macOS, every file, the checksums and the GitHub release.
 * Complete as static HTML; client/download.ts only highlights the visitor's computer and fills in
 * the version, date and sizes (everything it reveals is rendered `hidden`). The files are on the
 * audio host (downloader.ts), not github.com.
 */
export function renderDownload(m: PageModel, a: Assets): string {
  const audio = m.config.audio_host;
  const href = (f: { path: string }) => esc(url(audio, f.path));
  const win = fileFor('windows');
  const mac = fileFor('mac-apple');
  const intel = fileFor('mac-intel');
  const linux = fileFor('linux');
  const arch = url(host(m, 'archive'));

  const btn = (f: DlFile, main: [string, string], sub: string) =>
    `<a class="dl-btn" href="${href(f)}">` +
    `<span class="dl-yours" hidden>${t('Your computer', 'המחשב שלך')}</span>` +
    `<span class="dl-main">${t(main[0], main[1])}<span aria-hidden="true"> ↓</span></span>` +
    `<span class="dl-sub">${sub}<span><bdi dir="ltr">${f.ext}</bdi></span>${sizeOf(f)}</span></a>`;

  const get =
    `<div class="dl-get">` +
    `<div class="dl-cell" data-platform="windows">` +
    btn(
      win,
      ['Download for Windows', 'הורדה ל-Windows'],
      `<span><span class="ui-en" data-for data-arm-for="Windows on ARM">Windows 10 and 11</span>` +
        `<span class="ui-he" lang="he" data-for data-arm-for="Windows על ARM">Windows 10 ו-11</span></span>`,
    ) +
    `<p class="dl-alt" data-arm-other hidden>${t('Other Windows computers:', 'מחשבי Windows אחרים:')} <a href="${href(win)}">${fname(win.name)}</a></p>` +
    `</div>` +
    `<div class="dl-cell" data-platform="mac">` +
    btn(mac, ['Download for Mac', 'הורדה למק'], `<span>${t('Apple chip (M1, M2, M3, M4…)', 'שבב Apple (M1, M2, M3, M4…)')}</span>`) +
    `<p class="dl-alt">${t('Mac with an Intel chip?', 'מק עם מעבד Intel?')} <a href="${href(intel)}">${t('Download the Intel version', 'הורדת הגרסה ל-Intel')}</a></p>` +
    `<p class="dl-hint">${t(
      `Not sure? Click ${OS('Apple menu → About This Mac')}. ${OS('Chip: Apple…')} means the button above; ${OS('Processor: …Intel…')} means the Intel version.`,
      `לא בטוחים? לחצו על ${OS('Apple menu → About This Mac')}. אם כתוב ${OS('Chip: Apple…')}, זה הכפתור שלמעלה; אם ${OS('Processor: …Intel…')}, זו הגרסה ל-Intel.`,
    )}</p>` +
    `</div></div>`;

  const steps =
    `<ol class="dl-steps">` +
    `<li><strong>${t('Find.', 'מוצאים.')}</strong> ${t(
      'Pick a sefer, a topic or a day of the year, or a speaker and one of his series, or search in English or Hebrew. The filters combine: Tanya, then Reb Yoel Kahn, then one of his Tanya series.',
      'בוחרים ספר, נושא או יום בשנה, או מגיד שיעור ואחת מסדרותיו, או מחפשים באנגלית או בעברית. המסננים מצטרפים: תניא, אחר כך ר׳ יואל כהן, ואחר כך אחת מסדרות התניא שלו.',
    )}</li>` +
    `<li><strong>${t('Tick.', 'מסמנים.')}</strong> ${t(
      `Tick the shiurim you want, or ${OS('Tick all shown')} once the list is narrowed. Your ticks stay while you look elsewhere, with the total time and an estimate of the size.`,
      `מסמנים את השיעורים הרצויים, או ${OS('Tick all shown')} כשהרשימה מצומצמת. הסימונים נשמרים גם כשעוברים למקום אחר, עם משך הזמן הכולל והערכה של הגודל.`,
    )}</li>` +
    `<li><strong>${t('Download.', 'מורידים.')}</strong> ${t(
      `Choose a folder, even a USB stick, and press ${OS('Download')}. You can stop at any time: press ${OS('Download')} again later and it continues where it stopped.`,
      `בוחרים תיקייה, גם דיסק און קי, ולוחצים ${OS('Download')}. אפשר לעצור בכל רגע: לחיצה נוספת על ${OS('Download')} אחר כך ממשיכה מהמקום שבו נעצרה.`,
    )}</li></ol>` +
    `<p>${t(
      `The files are MP3s in folders by speaker and series, each name ending in the recording’s number in <a href="${esc(arch)}">the Archive</a>. There is no download-everything button: the archive is ${num(m.counts.recordings)} recordings, far too many for one computer.`,
      `הקבצים הם MP3 בתיקיות לפי מגיד שיעור וסדרה, וכל שם מסתיים במספר ההקלטה ב<a href="${esc(arch)}">ארכיון</a>. אין כפתור ״להוריד הכול״: בארכיון ${num(m.counts.recordings)} הקלטות, הרבה יותר מדי למחשב אחד.`,
    )}</p>`;

  const first =
    `<p>${t(
      'The program is not signed with a paid certificate, so Windows and macOS warn about it the first time. This is expected, and you only do it once.',
      'התוכנה אינה חתומה בתעודה בתשלום, ולכן Windows ו-macOS מזהירים עליה בפעם הראשונה. זה צפוי, וצריך לעשות זאת רק פעם אחת.',
    )}</p>` +
    `<details class="dl-howto" data-platform="windows"><summary>${t(`Windows shows ${OS('Windows protected your PC')}`, `Windows מציג ${OS('Windows protected your PC')}`)}</summary><ol>` +
    `<li>${t(`Click ${OS('More info')}.`, `לוחצים ${OS('More info')}.`)}</li>` +
    `<li>${t(`Click ${OS('Run anyway')}. The program opens.`, `לוחצים ${OS('Run anyway')}. התוכנה נפתחת.`)}</li></ol></details>` +
    `<details class="dl-howto" data-platform="mac"><summary>${t('Your Mac says the program can’t be opened', 'המק אומר שאי אפשר לפתוח את התוכנה')}</summary><ol>` +
    `<li>${t(`Double-click the zip to unpack it, then double-click ${OS('Chassidus-Downloader')}.`, `לוחצים פעמיים על קובץ ה-zip כדי לפתוח אותו, ואז פעמיים על ${OS('Chassidus-Downloader')}.`)}</li>` +
    `<li>${t(`If it can’t be opened: click ${OS('Done')}, open ${OS('System Settings → Privacy & Security')} and scroll down.`, `אם אי אפשר לפתוח: לוחצים ${OS('Done')}, פותחים ${OS('System Settings → Privacy & Security')} וגוללים למטה.`)}</li>` +
    `<li>${t(`Next to Chassidus-Downloader, click ${OS('Open Anyway')} and confirm. The program opens.`, `ליד Chassidus-Downloader לוחצים ${OS('Open Anyway')} ומאשרים. התוכנה נפתחת.`)}</li></ol>` +
    `<p>${t(`On older Macs: right-click (or Control-click) Chassidus-Downloader, choose ${OS('Open')}, and click ${OS('Open')} again.`, `במחשבי מק ישנים: לוחצים בכפתור הימני (או Control ולחיצה) על Chassidus-Downloader, בוחרים ${OS('Open')}, ולוחצים שוב ${OS('Open')}.`)}</p>` +
    `</details>`;

  const rows =
    `<ul class="dl-files">` +
    DOWNLOADER_FILES.map(
      (f) =>
        `<li class="dl-row" data-platform="${f.platform}"><div><div class="dl-t">${t(esc(f.label[0]), esc(f.label[1]))}</div>` +
        `<div class="dl-meta"><span>${fname(f.name)}</span>${sizeOf(f)}</div></div>` +
        `<a class="dl-get-a" href="${href(f)}">${t('Download', 'הורדה')}<span class="vh">: ${fname(f.name)}</span></a></li>`,
    ).join('') +
    `</ul>` +
    `<p>${t(
      `<a href="${href(DOWNLOADER_SUMS)}">${fname(DOWNLOADER_SUMS.name)}</a> lists the SHA-256 checksum of every file. Every version, with its notes, is also on <a data-release href="${esc(DOWNLOADER_RELEASES)}">GitHub</a>, where github.com is not blocked.`,
      `<a href="${href(DOWNLOADER_SUMS)}">${fname(DOWNLOADER_SUMS.name)}</a> מפרט את סכום הביקורת SHA-256 של כל קובץ. כל הגרסאות, עם ההערות שלהן, נמצאות גם ב-<a data-release href="${esc(DOWNLOADER_RELEASES)}">GitHub</a>, היכן ש-github.com אינו חסום.`,
    )}</p>`;

  const aside =
    `<aside class="dl-aside">` +
    `<div class="dl-card"><h2>${t('In English', 'באנגלית')}</h2><p>${t(
      'The program’s buttons and menus are in English. Titles and names are shown as the archive has them, mostly in Hebrew.',
      'הכפתורים והתפריטים של התוכנה באנגלית. הכותרות והשמות מוצגים כפי שהם בארכיון, רובם בעברית.',
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('Filtered internet', 'אינטרנט מסונן')}</h2><p>${t(
      `Some filters block program downloads. If the download doesn’t start, ask your filter to allow <bdi dir="ltr">${esc(audio)}</bdi>. The program reads the catalog from <bdi dir="ltr">${esc(host(m, 'archive'))}</bdi> and fetches each shiur from the site it comes from.`,
      `יש מסננים שחוסמים הורדת תוכנות. אם ההורדה לא מתחילה, בקשו מהסינון לאשר את <bdi dir="ltr">${esc(audio)}</bdi>. התוכנה קוראת את הקטלוג מ-<bdi dir="ltr">${esc(host(m, 'archive'))}</bdi> ומורידה כל שיעור מהאתר שהוא בא ממנו.`,
    )}</p></div>` +
    `<div class="dl-card"><h2>${t('If something goes wrong', 'אם משהו משתבש')}</h2><p>${t(
      'The program writes <code dir="ltr">download-log.txt</code> in the download folder, with the details of every run, for whoever helps you.',
      'התוכנה כותבת את <code dir="ltr">download-log.txt</code> בתיקיית ההורדות, עם הפרטים של כל הרצה, בשביל מי שעוזר לכם.',
    )}</p></div>` +
    `</aside>`;

  const main =
    `<section class="page dl wrap" aria-labelledby="h-page" data-download data-manifest="${esc(url(audio, DOWNLOADER_MANIFEST))}">` +
    `<p class="kicker">${t('A free program for your computer', 'תוכנה חינמית למחשב')}</p>` +
    `<h1 id="h-page">${t('Download shiurim', 'הורדת שיעורים')}</h1>` +
    `<p class="lead">${t(
      'The Chassidus Shiurim Downloader finds shiurim in the archive by sefer, speaker, series or search, and saves the ones you choose on your computer as MP3s.',
      'התוכנה Chassidus Shiurim Downloader מוצאת שיעורים בארכיון לפי ספר, מגיד שיעור, סדרה או חיפוש, ושומרת במחשב שלכם את אלה שבחרתם, כקובצי MP3.',
    )}</p>` +
    `<p class="dl-note" data-note="phone" hidden>${t(
      'This is a program for a computer. Open this page on your Windows computer or Mac to download it.',
      'זו תוכנה למחשב. פתחו את העמוד הזה במחשב Windows או במק כדי להוריד אותה.',
    )}</p>` +
    get +
    `<p class="dl-note" data-note="linux" hidden>${t('On Linux?', 'ב-Linux?')} <a href="${href(linux)}">${t('Download for Linux', 'הורדה ל-Linux')}</a></p>` +
    `<p class="dl-version" data-version hidden>${t(
      'Version <bdi dir="ltr" data-v></bdi> · <span data-d="en"></span>',
      'גרסה <bdi dir="ltr" data-v></bdi> · <span data-d="he"></span>',
    )}</p>` +
    `<nav class="dl-toc" aria-label="On this page"><a href="#how">${t('What it does', 'מה התוכנה עושה')}</a>` +
    `<a href="#first">${t('The first time you open it', 'בפעם הראשונה שפותחים אותה')}</a>` +
    `<a href="#all">${t('Every computer', 'לכל מחשב')}</a></nav>` +
    `<div class="dl-body"><div class="dl-prose">` +
    `<h2 id="how">${t('What it does', 'מה התוכנה עושה')}</h2>${steps}` +
    `<h2 id="first">${t('The first time you open it', 'בפעם הראשונה שפותחים אותה')}</h2>${first}` +
    `<h2 id="all">${t('Every computer', 'לכל מחשב')}</h2>${rows}` +
    `</div>${aside}</div></section>`;
  return shell(m, a, 'download', main, `<script>${a.downloadScript}</script>`);
}
