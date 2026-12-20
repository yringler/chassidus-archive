/**
 * `/about`, `/about/data`, `/about/credits`. A1 (concept-static.md#about).
 */
import { definePage, type Ctx, type Model } from '../build/contract';
import { BARAS_SPEAKER_ID } from '@tlt/data/types';
import { S } from '../build/strings';

type Which = 'about' | 'data' | 'credits';

const GURARI_SPEAKER_ID = 73;

function about(ctx: Ctx, model: Model): string {
  const c = model.manifest.counts;
  const ex = model.site.sites.explore;
  return (
    `<h1>${ctx.ui(...S.about)}</h1>` +
    `<p>${ctx.ui(
      `This archive lists ${ctx.count(c.recordings)} recorded shiurim in Chassidus, gathered from three public sites, Heichal Menachem (chassidus.com), Otzer HaChassidus (otzerhachassidus.com) and chasidut.net (video.chasidut.net), from Zichronos of the Rebbe (zichronos.app), and from the archives of two teachers. Every recording has its own page, and every speaker, sefer, date, topic and series has a page that lists its recordings.`,
      `ארכיון זה מונה ${ctx.count(c.recordings)} שיעורים מוקלטים בחסידות, שנאספו משלושה אתרים ציבוריים, היכל מנחם (chassidus.com), אוצר החסידות (otzerhachassidus.com) וחסידות.נט (video.chasidut.net), מזכרונות פון רבי׳ן (zichronos.app), ומהארכיונים של שני מגידי שיעור. לכל הקלטה יש עמוד משלה, ולכל מגיד שיעור, ספר, תאריך, נושא וסדרה יש עמוד המונה את הקלטותיו.`,
    )}</p>` +
    `<p>${ctx.ui(
      'The pages work without JavaScript. Audio plays in the page; every recording also links to its page on the source site.',
      'העמודים פועלים גם בלי JavaScript. השמע מושמע בעמוד, וכל הקלטה מקשרת גם לעמודה באתר המקור.',
    )}</p>` +
    `<p>${ctx.ui('For charts, filters and a listening queue, see', 'לתרשימים, מסננים ותור האזנה, ראו')} <a href="${ctx.esc(ctx.explore('/'))}">${ctx.ui(ctx.esc(ex.name.en), ctx.esc(ex.name.he))}</a>.</p>` +
    `<ul><li><a href="/about/data">${ctx.ui(...S.data)}</a></li><li><a href="/about/credits">${ctx.ui(...S.credits)}</a></li></ul>`
  );
}

function data(ctx: Ctx, model: Model): string {
  const c = model.manifest.counts;
  const row = (en: string, he: string, n: number | string) => `<tr><th scope="row">${ctx.ui(en, he)}</th><td>${typeof n === 'number' ? ctx.count(n) : ctx.esc(n)}</td></tr>`;
  return (
    `<h1>${ctx.ui(...S.data)}</h1>` +
    `<table><tbody>` +
    row('Recordings', 'הקלטות', c.recordings) +
    row('from Heichal Menachem', 'מהיכל מנחם', c.by_src.hm) +
    row('from Otzer HaChassidus', 'מאוצר החסידות', c.by_src.otzer) +
    row('from Rabbi Gurary’s students’ archive', 'מארכיון תלמידי הרב גורארי', c.by_src.gurari) +
    row('from Rabbi Baras’s students’ archive', 'מארכיון תלמידי הרב בארס ע"ה', c.by_src.baras) +
    (c.by_src.mgourarie ? row('from Bais Levi Yitzchok of Pomona’s Telegram channel', 'מערוץ הטלגרם של בית לוי יצחק בפומונה', c.by_src.mgourarie) : '') +
    (c.by_src.chasidut ? row('from chasidut.net (video.chasidut.net)', 'מחסידות.נט (video.chasidut.net)', c.by_src.chasidut) : '') +
    (c.by_src.zichronos ? row('from Zichronos of the Rebbe (zichronos.app)', 'מזכרונות פון רבי׳ן (zichronos.app)', c.by_src.zichronos) : '') +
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
    `<li><a href="https://chassidus.com/" rel="noopener external">${ctx.ui('Heichal Menachem', 'היכל מנחם')}</a> (chassidus.com)</li>` +
    `<li><a href="https://otzerhachassidus.com/" rel="noopener external">${ctx.ui('Otzer HaChassidus', 'אוצר החסידות')}</a> (otzerhachassidus.com)</li>` +
    (model.manifest.counts.by_src.chasidut ? `<li><a href="http://video.chasidut.net/" rel="noopener external">${ctx.ui('chasidut.net', 'חסידות.נט')}</a> (video.chasidut.net)</li>` : '') +
    (model.manifest.counts.by_src.zichronos ? `<li><a href="https://zichronos.app/" rel="noopener external">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a> (zichronos.app)</li>` : '') +
    (g ? `<li>${ctx.ui('The archive kept by the students of', 'הארכיון של תלמידי')} ${ctx.link(g)}</li>` : '') +
    (b ? `<li>${ctx.ui('The archive kept by the students of', 'הארכיון של תלמידי')} ${ctx.link(b)}</li>` : '') +
    `</ul><p>${ctx.ui(
      'Classes that credit another organisation say so on their page.',
      'שיעורים הנמסרים באדיבות גוף אחר מציינים זאת בעמודם.',
    )}</p>`
  );
}

const PAGES: Record<Which, { path: string; title: string; body: (ctx: Ctx, m: Model) => string; crumb: keyof typeof S }> = {
  about: { path: '/about', title: 'About', body: about, crumb: 'about' },
  data: { path: '/about/data', title: 'The data', body: data, crumb: 'data' },
  credits: { path: '/about/credits', title: 'Credits', body: credits, crumb: 'credits' },
};

export default definePage<Which>({
  routes: () => (Object.keys(PAGES) as Which[]).map((w) => ({ path: PAGES[w].path, data: w })),
  render: (route, model, ctx) => {
    const p = PAGES[route.data];
    const crumbs = route.data === 'about' ? [{ label: ctx.ui(...S.about) }] : [{ label: ctx.ui(...S.about), href: '/about', name: 'About' }, { label: ctx.ui(...S[p.crumb]) }];
    return ctx.layout({ title: p.title, path: route.path, main: p.body(ctx, model), crumbs, bodyClass: 'page-about' });
  },
});
