/**
 * The demo page: one markup, rendered in each main site's identity (build-plan.md U1).
 * `?lang=he` switches the chrome to Hebrew (the real snippet from config/site.json);
 * `?scheme=dark|light` overrides the site's default scheme.
 */
import { SITE_STYLES, type MainSite } from '../src/node/build';
import { langSwitchHtml } from '../src/lang';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Both chrome string sets. */
const ui = (en: string, he: string) => `<span class="ui-en">${en}</span><span class="ui-he" lang="he">${he}</span>`;

const ROWS: [string, string, string, string, string][] = [
  // title, lang, speaker (he · en), duration, language label
  ['להבין הטעם - ג: - #1', 'he', 'ר\' יואל כהן · Reb Yoel Kahn', '42:17', 'Yiddish'],
  ['תניא פרק כז', 'he', 'ר\' שמואל גורארי · Rabbi S. Gurary', '31:05', 'Hebrew'],
  ['Hayom Yom: 19 Kislev', 'en', 'Rabbi Y. Baras', '18:40', 'English'],
  ['באתי לגני תשי"א - מאמר', 'he', 'ר\' יואל כהן · Reb Yoel Kahn', '1:04:12', 'Yiddish'],
];

export interface DemoOptions {
  site: MainSite;
  /** Site display names from config/site.json. */
  name: { en: string; he: string };
  langSnippet: string;
  /** Asset root (where css/, icons/, player.js live), absolute path. */
  assets: string;
}

export function demoPage(o: DemoOptions): string {
  const s = SITE_STYLES[o.site];
  const darkFirst = o.site === 'explore';
  const scheme =
    `(function(c,s){s=new URLSearchParams(location.search).get('scheme');` +
    `c.add(s=='dark'||(!s&&${darkFirst})?'wa-dark':'wa-light')})(document.documentElement.classList)`;
  const track = {
    id: `demo-${o.site}-1`,
    title: 'להבין הטעם - ג: - #1',
    artist: "ר' יואל כהן",
    album: 'תורה אור',
    sources: [{ url: '/demo/audio/part1.wav', src: 'r2', mime: 'audio/wav' }],
    link: { src: 'hm', url: 'https://chassidus-content.com/yi/player/1' },
    duration: 60,
    next: {
      id: `demo-${o.site}-2`,
      title: 'להבין הטעם - ג: - #2',
      track: {
        id: `demo-${o.site}-2`,
        title: 'להבין הטעם - ג: - #2',
        sources: [{ url: '/demo/audio/part2.wav', src: 'r2' }],
        duration: 30,
      },
    },
  };
  const broken = {
    id: `demo-${o.site}-dead`,
    title: 'Avos Ubanim — a dead file',
    sources: [
      { url: '/demo/audio/missing.mp3', src: 'hm' },
      { url: '/demo/audio/also-missing.mp3', src: 'otzer' },
    ],
    link: { src: 'hm', url: 'https://chassidus-content.com/en/player/9' },
    duration: 1800,
  };
  return `<!doctype html>
<html lang="en" dir="ltr" class="${s.html}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.name.en)} — UI demo</title>
<script>${o.langSnippet}</script>
<script>${scheme}</script>
<link rel="stylesheet" href="${o.assets}/css/${o.site}.css">
<style>
  .demo { max-width: 64rem; margin-inline: auto; padding: var(--wa-space-l); }
  .demo header { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--wa-space-m); justify-content: space-between; }
  .demo header nav { display: flex; gap: var(--wa-space-m); }
  .demo .brand { font-family: var(--wa-font-family-heading); font-size: var(--wa-font-size-xl); font-weight: var(--wa-font-weight-heading); }
  .demo .cards { display: grid; gap: var(--wa-space-m); grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); }
  .demo form { display: grid; gap: var(--wa-space-m); grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); align-items: end; }
  .demo .row { display: flex; flex-wrap: wrap; gap: var(--wa-space-s); align-items: center; }
  .demo table { width: 100%; }
  .demo section { margin-block: var(--wa-space-xl); }
  .demo .quiet { color: var(--wa-color-text-quiet); }
</style>
</head>
<body>
<div class="demo">
<header>
  <a class="brand" href="#">${ui(esc(o.name.en), esc(o.name.he))}</a>
  <nav aria-label="Sections">
    <a href="#">${ui('Speakers', 'מגידי שיעור')}</a>
    <a href="#">${ui('Seforim', 'ספרים')}</a>
    <a href="#">${ui('Calendar', 'לוח')}</a>
    ${langSwitchHtml('lang')}
  </nav>
</header>
<main>
  <h1>${ui('Likkutei Amarim, chapter 27', 'ליקוטי אמרים, פרק כז')}</h1>
  <p>${ui(
    'Recordings of classes on this chapter from Heichal Menachem and Otzer HaChassidus. The year shown is the year of the text, never the year of the class.',
    'הקלטות של שיעורים על הפרק מהיכל מנחם ומאוצר החסידות. השנה המוצגת היא שנת המאמר, לא שנת השיעור.',
  )} <a href="#">${ui('Read more', 'עוד')}</a>.</p>
  <p class="quiet" lang="he" dir="rtl">ואם רוח המושל תעלה עליך, מקומך אל תנח — ״כי מרפא יניח חטאים גדולים״.</p>

  <section aria-label="Player">
    <tlt-player data-track='${esc(JSON.stringify(track))}' id="p1">
      <audio controls preload="none" src="/demo/audio/part1.wav"></audio>
    </tlt-player>
  </section>

  <section class="cards">
    <article class="tlt-card">
      <h3>${ui('Speakers', 'מגידי שיעור')}</h3>
      <p>${ui('208 teachers, 18,875 hours.', '208 מגידי שיעור, 18,875 שעות.')}</p>
      <div class="row"><button class="wa-brand">${ui('Browse', 'עיון')}</button></div>
    </article>
    <article class="tlt-card">
      <h3 lang="he" dir="rtl">תורה אור</h3>
      <p>${ui('Torah Or · 412 recordings', 'תורה אור · 412 הקלטות')}</p>
      <div class="row"><button class="wa-neutral wa-outlined">${ui('Open', 'פתח')}</button></div>
    </article>
    <article class="tlt-card">
      <h3>${ui('Today: 19 Kislev', 'היום: י״ט כסלו')}</h3>
      <p>${ui('Parshas Vayeishev · 37 recordings for today', 'פרשת וישב · 37 הקלטות להיום')}</p>
      <div class="row"><a class="wa-button wa-brand wa-filled" href="#">${ui('Listen', 'האזן')}</a></div>
    </article>
  </section>

  <section>
    <h2>${ui('Recordings', 'הקלטות')}</h2>
    <table>
      <thead><tr><th>${ui('Title', 'כותרת')}</th><th>${ui('Speaker', 'מגיד שיעור')}</th><th>${ui('Length', 'אורך')}</th><th>${ui('Listed as', 'שפה')}</th></tr></thead>
      <tbody>
${ROWS.map(([t, l, sp, d, lang]) => `        <tr><td><a href="#" lang="${l}" dir="auto">${esc(t)}</a></td><td><bdi>${esc(sp)}</bdi></td><td dir="ltr">${d}</td><td>${lang}</td></tr>`).join('\n')}
      </tbody>
    </table>
  </section>

  <section>
    <h2>${ui('Filter', 'סינון')}</h2>
    <form onsubmit="return false">
      <label>${ui('Search titles', 'חיפוש בכותרות')}<input type="search" placeholder="תניא פרק כז"></label>
      <label>${ui('Language', 'שפה')}<select><option>${'Yiddish'}</option><option>Hebrew</option><option>English</option></select></label>
      <fieldset class="row"><legend>${ui('Length', 'אורך')}</legend>
        <label><input type="radio" name="len" checked> ${ui('Any', 'הכל')}</label>
        <label><input type="radio" name="len"> ${ui('Under 30 min', 'עד חצי שעה')}</label>
      </fieldset>
      <label><input type="checkbox" checked> ${ui('Hide copies', 'הסתר כפילויות')}</label>
      <div class="row">
        <button class="wa-brand" type="submit">${ui('Apply', 'החל')}</button>
        <button class="wa-neutral wa-outlined" type="reset">${ui('Clear', 'נקה')}</button>
      </div>
    </form>
  </section>

  <section>
    <h2>${ui('Components', 'רכיבים')}</h2>
    <div class="row">
      <wa-button variant="brand"><wa-icon slot="start" name="play" label="Play"></wa-icon>${ui('Play all', 'נגן הכל')}</wa-button>
      <wa-button appearance="outlined"><wa-icon slot="start" name="queue"></wa-icon>${ui('Queue', 'תור')}</wa-button>
      <wa-switch checked>${ui('After nightfall', 'אחרי צאת הכוכבים')}</wa-switch>
      <wa-badge variant="warning">${ui('Today', 'היום')}</wa-badge>
      <wa-icon name="calendar" label="Calendar"></wa-icon><wa-icon name="speaker" label="Speaker"></wa-icon><wa-icon name="book" label="Book"></wa-icon>
    </div>
    <wa-card style="margin-block-start: var(--wa-space-m)">
      <span slot="header">${ui('Continue', 'המשך')}</span>
      <span lang="he" dir="rtl">באתי לגני תשי״א</span> · <span class="quiet">${ui('12 of 20 parts', '12 מתוך 20 חלקים')}</span>
    </wa-card>
  </section>

  <section aria-label="Unavailable file">
    <h2>${ui('A file that is not available', 'קובץ שאינו זמין')}</h2>
    <tlt-player data-track='${esc(JSON.stringify(broken))}' data-no-url-time id="p2"></tlt-player>
  </section>
</main>
</div>
<script type="module" src="${o.assets}/player.js"></script>
<script type="module" src="${o.assets}/demo/components.js"></script>
</body>
</html>
`;
}
