/**
 * `/about`, `/about/data`, `/about/credits`, `/about/privacy`. A1 (concept-static.md#about).
 */
import { definePage, type Ctx, type Model } from '../build/contract';
import { BARAS_SPEAKER_ID } from '@tlt/data/types';
import { SOURCES, sourceList, sourcesIn, type SourceInfo } from '@tlt/data/sources';
import { NOTES_WORDS, notice } from '@tlt/ui/notes';
import { MODE_WORDS, notesSettingHtml } from '@tlt/ui/notes-setting';
import { S, SRC_NAMES } from '../build/strings';

type Which = 'about' | 'data' | 'credits' | 'privacy';

const GURARI_SPEAKER_ID = 73;

/** "Heichal Menachem (chassidus.com)". */
const withSite = (s: SourceInfo) => ({ en: s.name.en + (s.site ? ` (${s.site})` : ''), he: s.name.he + (s.site ? ` (${s.site})` : '') });

/** The "AI notes" setting, and what each choice does here and on the other sites. */
function aiSetting(ctx: Ctx): string {
  const does: readonly [keyof typeof MODE_WORDS, string, string][] = [
    ['line', 'the notes are shown, and while a class plays, one line names the part you are hearing.', 'הסיכומים מוצגים, ובעת ההשמעה שורה אחת מציינת את החלק הנשמע.'],
    [
      'open',
      'in Explore and the collections the notes also open by themselves when you press play. Here in the archive they are already on the recording’s page, so there is nothing to open.',
      'בסייר ובאוספים הסיכום גם נפתח מעצמו בלחיצה על השמעה. כאן בארכיון הוא כבר מופיע בדף ההקלטה, ואין מה לפתוח.',
    ],
    [
      'off',
      'the notes, the line under the player and the moments from inside classes in search are hidden. Links to study guides, stories and the text stay: they open only when you press them.',
      'הסיכומים, השורה שמתחת לנגן והקטעים מתוך השיעורים בחיפוש מוסתרים. הקישורים למדריכי הלימוד, לסיפורים ולטקסט נשארים, ונפתחים רק בלחיצה.',
    ],
  ];
  return (
    `<p>${ctx.ui('You can choose how much of this you see. Your choice holds on all four of our sites: the home page, the archive, Explore and the collections.', 'אפשר לבחור כמה מזה יוצג. הבחירה חלה על כל ארבעת האתרים שלנו: דף הבית, הארכיון, הסייר והאוספים.')}</p>` +
    `<p>${notesSettingHtml()}</p><ul>${does.map(([m, en, he]) => `<li><strong>${ctx.ui(...MODE_WORDS[m])}</strong>: ${ctx.ui(en, he)}</li>`).join('')}</ul>`
  );
}

function about(ctx: Ctx, model: Model): string {
  const ai = notice();
  const c = model.manifest.counts;
  const ex = model.site.sites.explore;
  return (
    `<h1>${ctx.ui(...S.about)}</h1>` +
    `<p>${ctx.ui(
      `This archive lists ${ctx.count(c.recordings)} recorded shiurim in Chassidus, gathered from ${ctx.esc(sourceList(c.by_src, { name: withSite }).en)}. Every recording has its own page, and every speaker, sefer, date, topic and series has a page that lists its recordings.`,
      `ארכיון זה מונה ${ctx.count(c.recordings)} שיעורים מוקלטים בחסידות, שנאספו ${ctx.esc(sourceList(c.by_src, { name: withSite, hePrefix: 'מ' }).he)}. לכל הקלטה יש עמוד משלה, ולכל מגיד שיעור, ספר, תאריך, נושא וסדרה יש עמוד המונה את הקלטותיו.`,
    )}</p>` +
    `<p>${ctx.ui(
      'The pages work without JavaScript. Audio plays in the page; every recording also links to its page on the source site, except those from Otzer HaChassidus.',
      'העמודים פועלים גם בלי JavaScript. השמע מושמע בעמוד, וכל הקלטה מקשרת גם לעמודה באתר המקור, חוץ מההקלטות מאוצר החסידות.',
    )}</p>` +
    `<p>${ctx.ui('For charts, filters and a listening queue, see', 'לתרשימים, מסננים ותור האזנה, ראו')} <a href="${ctx.esc(ctx.explore('/'))}">${ctx.ui(ctx.esc(ex.name.en), ctx.esc(ex.name.he))}</a>.</p>` +
    `<p>${ctx.ui('You can also search the classes from inside the AI you use, such as Claude or ChatGPT:', 'אפשר גם לחפש בשיעורים מתוך ה-AI שאתם משתמשים בו, כמו Claude או ChatGPT:')} <a href="https://${ctx.esc(model.site.sites.home.host)}/ai">${ctx.ui('how to connect it', 'איך מחברים')}</a>.</p>` +
    `<h2 id="ai-notes">${ctx.ui(...NOTES_WORDS.aboutHead)}</h2><p><strong>${ctx.ui(...ai.lead)}</strong> ${ctx.ui(...ai.full)}</p>` +
    aiSetting(ctx) +
    `<ul><li><a href="/about/data">${ctx.ui(...S.data)}</a></li><li><a href="/about/credits">${ctx.ui(...S.credits)}</a></li><li><a href="/about/privacy">${ctx.ui(...S.privacy)}</a></li></ul>`
  );
}

function data(ctx: Ctx, model: Model): string {
  const c = model.manifest.counts;
  const row = (en: string, he: string, n: number | string) => `<tr><th scope="row">${ctx.ui(en, he)}</th><td>${typeof n === 'number' ? ctx.count(n) : ctx.esc(n)}</td></tr>`;
  return (
    `<h1>${ctx.ui(...S.data)}</h1>` +
    `<table><tbody>` +
    row('Recordings', 'הקלטות', c.recordings) +
    // one row per source, so they add up to the first line
    sourcesIn(c.by_src).map((s) => row(`from ${SRC_NAMES[s.src][0]}`, `מ${SRC_NAMES[s.src][1]}`, s.n)).join('') +
    row('Distinct recordings (copies folded)', 'הקלטות שונות (ללא עותקים)', c.canonical) +
    row('Hours', 'שעות', c.hours) +
    row('Playable in the page', 'ניתנות להשמעה בעמוד', c.playable) +
    row('Speakers', 'מגידי שיעור', c.speakers) +
    row('Subjects', 'נושאים', c.subjects) +
    row('Series', 'סדרות', c.series) +
    row('Classes of two or more parts', 'שיעורים בני שני חלקים ומעלה', c.units) +
    row('Data build', 'גרסת נתונים', model.manifest.build) +
    `</tbody></table>` +
    `<h2>${ctx.ui('The same recording', 'אותה הקלטה')}</h2>` +
    `<p>${ctx.ui(
      'Some recordings are listed twice: on two of the source sites, or twice on one site. Where the match is certain (the same file, or the same item), the copies are grouped; one is the main page and the others point to it. Lists show the main page only, with the number of copies.',
      'חלק מההקלטות מופיעות פעמיים: בשניים מאתרי המקור, או פעמיים באותו אתר. כשההתאמה ודאית (אותו קובץ או אותו פריט), העותקים מקובצים; אחד מהם הוא העמוד הראשי והאחרים מפנים אליו. הרשימות מציגות רק את העמוד הראשי, עם מספר העותקים.',
    )}</p>` +
    `<h2>${ctx.ui('Years', 'שנים')}</h2>` +
    `<p>${ctx.ui(
      'A year on a recording is the year of the text being taught (the year a maamar or sicha was said), not the year the class was given. For most recordings the source sites do not record when the class was given.',
      'שנה המופיעה בהקלטה היא שנת הטקסט הנלמד (השנה שבה נאמר המאמר או השיחה), ולא השנה שבה נמסר השיעור. ברוב ההקלטות אתרי המקור אינם מציינים מתי נמסר השיעור.',
    )}</p>` +
    `<h2>${ctx.ui('What is not known', 'מה אינו ידוע')}</h2>` +
    `<p>${ctx.ui(
      'The language shown is the source site’s label, not a check of the spoken language. Some recordings have no speaker listed, and some have no subject at all; their pages say so.',
      'השפה המוצגת היא התווית של אתר המקור, ולא בדיקה של השפה המדוברת. בחלק מההקלטות לא צוין מגיד שיעור, ובחלקן אין נושא כלל; העמודים שלהן מציינים זאת.',
    )}</p>` +
    `<h2>${ctx.ui('Open data', 'נתונים פתוחים')}</h2>` +
    `<p>${ctx.ui('Every file this site is built from is published under', 'כל הקבצים שמהם נבנה האתר מפורסמים תחת')} <a href="/data/v1/manifest.json"><code>/data/v1/</code></a>.</p>`
  );
}

function credits(ctx: Ctx, model: Model): string {
  const g = model.speaker(GURARI_SPEAKER_ID);
  const b = model.speaker(BARAS_SPEAKER_ID);
  return (
    `<h1>${ctx.ui(...S.credits)}</h1>` +
    `<p>${ctx.ui('The recordings and their catalog come from:', 'ההקלטות והקטלוג שלהן מגיעים מ:')}</p><ul>` +
    sourcesIn(model.manifest.counts.by_src, 'public')
      .map((s) => {
        const name = ctx.ui(ctx.esc(s.name.en), ctx.esc(s.name.he));
        return `<li>${s.url ? `<a href="${ctx.esc(s.url)}" rel="noopener external">${name}</a>` : name}${s.site ? ` (${s.site})` : ''}</li>`;
      })
      .join('') +
    sourcesIn(model.manifest.counts.by_src, 'drives')
      .map((s) => {
        const name = ctx.ui(ctx.esc(s.name.en), ctx.esc(s.name.he));
        return `<li>${s.url ? `<a href="${ctx.esc(s.url)}" rel="noopener external">${name}</a>` : name}</li>`;
      })
      .join('') +
    (g ? `<li>${ctx.ui('The archive kept by the students of', 'הארכיון של תלמידי')} ${ctx.link(g)}</li>` : '') +
    (b ? `<li>${ctx.ui('The archive kept by the students of', 'הארכיון של תלמידי')} ${ctx.link(b)}</li>` : '') +
    (model.manifest.counts.by_src.mgourarie ? `<li><a href="${ctx.esc(SOURCES.mgourarie.url ?? '')}" rel="noopener external">${ctx.ui(...SRC_NAMES.mgourarie)}</a></li>` : '') +
    `</ul><p>${ctx.ui(
      'Classes that credit another organisation say so on their page.',
      'שיעורים הנמסרים באדיבות גוף אחר מציינים זאת בעמודם.',
    )}</p>`
  );
}

/** Where to write about the sites and the app. */
const CONTACT = 'admin@torahlearningtools.com';

/**
 * The privacy policy of the "Chassidus Archive" phone app (lessons2, `apps/chassidus_archive`) and of this site. Its Google Play listing and its
 * About link here, so the address stays, and the app's part changes with what the app does and with its answers in Play Console
 * (`store/play-answers.md` there).
 */
function privacy(ctx: Ctx, model: Model): string {
  const home = model.site.sites.home.host;
  const p = (en: string, he: string): string => `<p>${ctx.ui(en, he)}</p>`;
  const h = (id: string, en: string, he: string): string => `<h2 id="${id}">${ctx.ui(en, he)}</h2>`;
  return (
    `<h1>${ctx.ui(...S.privacy)}</h1>` +
    h('app', 'The Chassidus Archive app', 'האפליקציה Chassidus Archive') +
    p('Unless you sign in, the app doesn’t collect anything that says who you are. It has no ads, no analytics and no tracking.', 'אם לא נכנסתם לחשבון, האפליקציה אינה אוספת שום פרט מזהה. אין בה פרסומות, מדידת שימוש או מעקב.') +
    p(
      'Without signing in, what you do in it stays on your device: goals, favorites, what you heard and up to where, your settings, and the classes you downloaded. We never receive it. If your phone backs up its apps, that may be part of your own backup. Deleting the app deletes it from the device.',
      'בלי כניסה לחשבון, מה שאתם עושים בה נשאר במכשיר: יעדים, מועדפים, מה ששמעתם ועד היכן, ההגדרות והשיעורים שהורדתם. המידע אינו מגיע אלינו. אם הטלפון מגבה את האפליקציות שלו, ייתכן שהמידע ייכלל בגיבוי שלכם. מחיקת האפליקציה מוחקת אותו מהמכשיר.',
    ) +
    p(
      'Signing in is optional. If you do, we keep your email address, and your goals, what you marked done, your favorites, what you played lately, your place in each class and your listening settings, only to show them on your other devices. Downloads stay on the device. Signing out removes the account’s data from the device. You can delete the account, and everything in it, in the app (Account, Delete account) or at <a href="https://accounts.torahlearningtools.com/delete">accounts.torahlearningtools.com/delete</a>. More about it: <a href="https://torahlearningtools.com/privacy#account">the Torah Learning Tools account</a>.',
      'הכניסה לחשבון היא רשות. אם נכנסתם, אנו שומרים את כתובת האימייל שלכם, ואת היעדים, מה שסימנתם כגמור, המועדפים, מה ששמעתם לאחרונה, המקום בכל שיעור והגדרות ההאזנה, רק כדי להציג אותם במכשירים האחרים שלכם. ההורדות נשארות במכשיר. יציאה מהחשבון מסירה את נתוני החשבון מהמכשיר. אפשר למחוק את החשבון וכל מה שבו באפליקציה (חשבון, מחיקת החשבון) או בכתובת <a href="https://accounts.torahlearningtools.com/delete">accounts.torahlearningtools.com/delete</a>. פרטים נוספים: <a href="https://torahlearningtools.com/privacy#account">חשבון Torah Learning Tools</a>.',
    ) +
    p(
      'When you first open the app it downloads the catalog, the notes and the seforim from our own server and keeps them on the device, and later it downloads what is new in them. It also connects to the internet to play or download a class, and for a search inside the classes. The recording comes from wherever its source keeps it: Heichal Menachem, Otzer HaChassidus, Zichronos of the Rebbe, or our own storage. As with any download, that server sees your device’s internet address and which recording was asked for. What you type in the search is sent to our server, and through OpenRouter to Google’s language model, to find classes by meaning, with nothing that says who you are; our server keeps the result under those words for a day. If you sign in and ask for an answer with AI, your question is sent to Anthropic’s Claude, also with nothing that says who you are, and we keep for two months how many answers you had. We keep the question and its answer with your account for 30 days, so that you can come back to them on the site and in the app; you can delete them at any time under the search box. If you share an answer, anyone with the link can read your question and the answer, without your name, and we keep them until you take the answer down, delete it or close your account. If you report an answer, it is emailed to us with its question, and we keep them for three months, without your name. If you ask for a playlist, its topic is sent to Anthropic in the same way. We keep the topic and your playlists with your account until you delete them or close your account, and for two months how many you asked for. If you share a playlist, anyone with the link can see its topic and its parts, without your name, until you take it down, delete it or close your account. If you report one, it is emailed to us with its topic, without your name. Which parts of playlists you heard is kept on the device; it is sent with a request for another playlist, so that none comes twice, and isn’t kept on the server. If you ask for a goal to be made with AI, its topic is sent to Anthropic in the same way, with what you said you know already. To leave out classes that you finished, the app sends our server their list with the request, and it isn’t kept. We keep for two months how many goals you asked for; the goal itself is saved like your other goals. If you report what was chosen, it is emailed to us with its topic, without your name. When you ask about “this week’s parsha” or the like, our server goes by roughly where the request comes from to know what day it is there, and doesn’t keep it. A link to a class’s page opens in your browser.',
      'בפתיחה הראשונה האפליקציה מורידה את הקטלוג, הסיכומים והספרים מהשרת שלנו ושומרת אותם במכשיר, ובהמשך היא מורידה את מה שהתחדש בהם. היא מתחברת לאינטרנט גם כדי להשמיע או להוריד שיעור, ולחיפוש בתוך השיעורים. ההקלטה מגיעה מהמקום שבו המקור שומר אותה: היכל מנחם, אוצר החסידות, זכרונות פון רבי׳ן, או האחסון שלנו. כמו בכל הורדה, השרת רואה את כתובת האינטרנט של המכשיר ואיזו הקלטה התבקשה. מה שאתם כותבים בחיפוש נשלח לשרת שלנו, ודרך OpenRouter למודל השפה של Google, כדי למצוא שיעורים לפי התוכן, בלי שום פרט מזהה; השרת שלנו שומר את התוצאה תחת אותן מילים ליום אחד. אם נכנסתם לחשבון וביקשתם תשובה של AI, השאלה נשלחת ל־Claude של Anthropic, גם היא בלי שום פרט מזהה, ואנו שומרים במשך חודשיים כמה תשובות קיבלתם. את השאלה ואת התשובה אנו שומרים בחשבון שלכם 30 יום, כדי שתוכלו לחזור אליהן באתר ובאפליקציה; אפשר למחוק אותן בכל עת מתחת לתיבת החיפוש. אם שיתפתם תשובה, כל מי שיש לו הקישור יכול לקרוא את השאלה ואת התשובה, בלי שמכם, ואנו שומרים אותן עד שתסירו את התשובה, תמחקו אותה או תסגרו את החשבון. אם דיווחתם על תשובה, היא נשלחת אלינו בדוא״ל עם השאלה שלה, ואנו שומרים אותן במשך שלושה חודשים, בלי שמכם. אם ביקשתם רשימת השמעה, הנושא שלה נשלח ל־Anthropic באותו אופן. את הנושא ואת הרשימות אנו שומרים בחשבון שלכם עד שתמחקו אותם או תסגרו את החשבון, ובמשך חודשיים כמה רשימות ביקשתם. אם שיתפתם רשימה, כל מי שיש לו הקישור יכול לראות את הנושא ואת הקטעים שלה, בלי שמכם, עד שתסירו אותה, תמחקו אותה או תסגרו את החשבון. אם דיווחתם על רשימה, היא נשלחת אלינו בדוא״ל עם הנושא שלה, בלי שמכם. אילו קטעים שמעתם נשמר במכשיר; הוא נשלח עם הבקשה לרשימה נוספת, כדי ששום קטע לא יחזור, ואינו נשמר בשרת. אם ביקשתם ליצור יעד בעזרת AI, הנושא שלו נשלח ל־Anthropic באותו אופן, עם מה שאמרתם על הידע שלכם. כדי לא להציע שיעורים שכבר סיימתם, האפליקציה שולחת לשרת שלנו את רשימתם עם הבקשה, והיא אינה נשמרת. אנו שומרים במשך חודשיים כמה יעדים ביקשתם; היעד עצמו נשמר כמו שאר היעדים שלכם. אם דיווחתם על מה שנבחר, זה נשלח אלינו בדוא״ל עם הנושא, בלי שמכם. כששואלים על ״פרשת השבוע״ וכדומה, השרת שלנו נעזר במקום המשוער שממנו הגיעה הבקשה כדי לדעת איזה יום שם, ואינו שומר אותו. קישור לעמוד של שיעור נפתח בדפדפן.',
    ) +
    h('site', 'This website', 'האתר הזה') +
    p(
      'We count page views, without cookies and without anything that says who you are. Your listening places and settings are kept in your own browser. To find classes by meaning, the words you search for are sent through OpenRouter to Google’s language model, with nothing that says who you are. If you sign in and ask for an answer with AI, your question is sent to Anthropic, also with nothing that says who you are, and we keep for two months how many answers you had. We keep the question and its answer with your account for 30 days, so that you can come back to them on the site and in the app; you can delete them at any time under the search box. If you share an answer, anyone with the link can read your question and the answer, without your name, and we keep them until you take the answer down, delete it or close your account. If you report an answer, it is emailed to us with its question, and we keep them for three months, without your name. If you ask for a playlist, its topic is sent to Anthropic in the same way. We keep the topic and your playlists with your account until you delete them or close your account, and for two months how many you asked for. If you share a playlist, anyone with the link can see its topic and its parts, without your name, until you take it down, delete it or close your account. If you report one, it is emailed to us with its topic, without your name. When you ask about “this week’s parsha” or the like, our server goes by roughly where the request comes from to know what day it is there, and doesn’t keep it. Recordings come from the same places as in the app.',
      'אנו סופרים צפיות בעמודים, בלי עוגיות ובלי שום פרט מזהה. מקומות ההאזנה וההגדרות נשמרים בדפדפן שלכם. כדי למצוא שיעורים לפי התוכן, המילים שאתם מחפשים נשלחות דרך OpenRouter למודל השפה של Google, בלי שום פרט מזהה. אם התחברתם וביקשתם תשובה של AI, השאלה נשלחת ל־Anthropic, גם היא בלי שום פרט מזהה, ואנו שומרים במשך חודשיים כמה תשובות קיבלתם. את השאלה ואת התשובה אנו שומרים בחשבון שלכם 30 יום, כדי שתוכלו לחזור אליהן באתר ובאפליקציה; אפשר למחוק אותן בכל עת מתחת לתיבת החיפוש. אם שיתפתם תשובה, כל מי שיש לו הקישור יכול לקרוא את השאלה ואת התשובה, בלי שמכם, ואנו שומרים אותן עד שתסירו את התשובה, תמחקו אותה או תסגרו את החשבון. אם דיווחתם על תשובה, היא נשלחת אלינו בדוא״ל עם השאלה שלה, ואנו שומרים אותן במשך שלושה חודשים, בלי שמכם. אם ביקשתם רשימת השמעה, הנושא שלה נשלח ל־Anthropic באותו אופן. את הנושא ואת הרשימות אנו שומרים בחשבון שלכם עד שתמחקו אותם או תסגרו את החשבון, ובמשך חודשיים כמה רשימות ביקשתם. אם שיתפתם רשימה, כל מי שיש לו הקישור יכול לראות את הנושא ואת הקטעים שלה, בלי שמכם, עד שתסירו אותה, תמחקו אותה או תסגרו את החשבון. אם דיווחתם על רשימה, היא נשלחת אלינו בדוא״ל עם הנושא שלה, בלי שמכם. כששואלים על ״פרשת השבוע״ וכדומה, השרת שלנו נעזר במקום המשוער שממנו הגיעה הבקשה כדי לדעת איזה יום שם, ואינו שומר אותו. ההקלטות מגיעות מאותם מקומות כמו באפליקציה.',
    ) +
    h('ai', 'The archive in your own AI', 'הארכיון בתוך ה-AI שלכם') +
    p(
      `If you connect the archive to an AI such as Claude or ChatGPT (<a href="https://${ctx.esc(home)}/ai">how</a>), that AI sends our server the words it searches for and the classes and texts it opens. It doesn’t tell us who you are, and you don’t sign in here. To find classes by meaning, the words of a search are sent through OpenRouter to Google’s language model, and our server keeps the result under those words for a day. What you write to the AI, and what it answers, is between you and its maker, under its own privacy policy.`,
      `אם חיברתם את הארכיון ל-AI כמו Claude או ChatGPT (<a href="https://${ctx.esc(home)}/ai">איך</a>), אותו AI שולח לשרת שלנו את המילים שהוא מחפש ואת השיעורים והטקסטים שהוא פותח. הוא אינו מוסר לנו מי אתם, ואין כאן התחברות. כדי למצוא שיעורים לפי התוכן, מילות החיפוש נשלחות דרך OpenRouter למודל השפה של Google, והשרת שלנו שומר את התוצאה תחת אותן מילים ליום אחד. מה שאתם כותבים ל-AI, ומה שהוא עונה, הוא ביניכם לבין החברה שמפעילה אותו, לפי מדיניות הפרטיות שלה.`,
    ) +
    h('contact', 'Questions', 'שאלות') +
    `<p>${ctx.ui('Write to', 'כתבו אל')} <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>` +
    p('Last changed January 1, 2027.', 'עודכן לאחרונה ב־1 בינואר 2027.')
  );
}

const PAGES: Record<Which, { path: string; title: string; body: (ctx: Ctx, m: Model) => string; crumb: keyof typeof S }> = {
  about: { path: '/about', title: 'About', body: about, crumb: 'about' },
  data: { path: '/about/data', title: 'The data', body: data, crumb: 'data' },
  credits: { path: '/about/credits', title: 'Credits', body: credits, crumb: 'credits' },
  privacy: { path: '/about/privacy', title: 'Privacy', body: privacy, crumb: 'privacy' },
};

export default definePage<Which>({
  routes: () => (Object.keys(PAGES) as Which[]).map((w) => ({ path: PAGES[w].path, data: w })),
  render: (route, model, ctx) => {
    const p = PAGES[route.data];
    const crumbs = route.data === 'about' ? [{ label: ctx.ui(...S.about) }] : [{ label: ctx.ui(...S.about), href: '/about', name: 'About' }, { label: ctx.ui(...S[p.crumb]) }];
    return ctx.layout({ title: p.title, path: route.path, main: p.body(ctx, model), crumbs, bodyClass: 'page-about' });
  },
});
