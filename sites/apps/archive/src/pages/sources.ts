/**
 * `/sources`, `/sources/hm/<category_id>`, `/sources/otzer/<term_id>` (concept-static.md#sources). A2.
 *
 * The source sites' own trees, for people who know them (Heichal Menachem, Otzer HaChassidus), and the hub of zichronos.app and the
 * counts of chasidut.net, the @chassidus YouTube channel, Reb Yoel Kahn's chazaras, the copied Google Drives (with the channels of
 * two of them), Rabbi Chaim Dalfin's channel, Emunas and Shaar HaYichud Resources, whose catalogues have no tree here; then the students' archives, whose trees are
 * `/teachers/<name>`. Every source with rows has a section here (owner, 2026-12-26: "All sources should be on sources").
 * - An HM node (a category with children; no node has more than 84) lists its children:
 *   a node links to its own page, a leaf class to `/c/<uid>`, a one-item leaf to its
 *   recording; then every item filed directly in the node (over `LIST_MAX`: `classOutline`).
 * - An otzer work or topic term lists its child terms, then the recordings filed under it
 *   grouped by class, 200 a page; over `LIST_MAX` (two pages) one page with `classOutline`
 *   instead. Speaker and language terms get no page (`otzerTermHasPage`).
 */
import { DRIVE_SRCS, type HmCategory, type Ordinal, type OtzerTerm, type Src } from '@tlt/data/types';
import { SOURCES, SUPPORT_SPEAKERS, type SourceSupport } from '@tlt/data/sources';
import { definePage, otzerTermHasPage, type Crumb, type Ctx, type Model, type Route } from '../build/contract';
import { S, SRC_NAMES } from '../build/strings';
import { type Sec, sectionIndex, secs } from './a2/secs';
import { HUB as ZICHRONOS_HUB, zichronos } from './a2/zichronos';
import { blockIndex, groupedBlock, pagedWhy, orderedChunks, bySeries, classOrder, groupedList, groupId, type Grouping, lede, LIST_MAX, nRecordings, type Paged, pagedRoutes, pageNote, pager, pageTitle, section, slicePage, sortGrouped } from './a2/list';

type Data = { k: 'index' } | { k: 'hm'; id: number } | ({ k: 'otzer' } & Paged<number>);

interface Maps {
  hmDirect: Map<number, Ordinal[]>;
  hmTotal: Map<number, number>;
  otzer: Map<number, Ordinal[]>;
}
const cache = new WeakMap<Model, Maps>();
function maps(model: Model): Maps {
  let m = cache.get(model);
  if (m) return m;
  const hmDirect = new Map<number, Ordinal[]>();
  const otzer = new Map<number, Ordinal[]>();
  const push = (mp: Map<number, Ordinal[]>, k: number, o: Ordinal) => {
    let l = mp.get(k);
    if (!l) mp.set(k, (l = []));
    l.push(o);
  };
  for (const r of model.rows) {
    for (const c of r.ids.hm_category_ids) push(hmDirect, c, r.o);
    for (const t of r.ids.otzer_term_ids) push(otzer, t, r.o);
  }
  const hmTotal = new Map<number, number>();
  const total = (id: number): number => {
    const known = hmTotal.get(id);
    if (known !== undefined) return known;
    hmTotal.set(id, 0);
    const n = (hmDirect.get(id)?.length ?? 0) + model.hmChildren(id).reduce((s, c) => s + total(c), 0);
    hmTotal.set(id, n);
    return n;
  };
  for (const c of model.hmCategories) total(c.id);
  m = { hmDirect, hmTotal, otzer };
  cache.set(model, m);
  return m;
}

/**
 * A long source list as an outline of its classes: grouped by speaker (largest first, "Speaker not
 * listed" last), a speaker's series under subheadings when there are two or more; each class is one
 * line linking to `/c/<uid>` with its parts (the count of that page), single recordings are listed
 * as rows. A contents line of the speakers above.
 */
function classOutline(ctx: Ctx, model: Model, list: readonly Ordinal[], why: 'rows' | 'classes' = 'rows'): string {
  const g: Grouping = {
    key: (o) => String(model.index.sp[o] ?? ''),
    head: (k) => {
      const sp = k ? model.speaker(Number(k)) : undefined;
      return sp ? ctx.link(sp) : ctx.ui(...S.noSpeaker);
    },
    rank: (k, n) => (k ? -n : 1),
    anchors: true,
    sub: bySeries(ctx, model),
  };
  const sorted = sortGrouped(model, list, g);
  const sp = new Map<string, Ordinal[]>();
  for (const o of sorted) {
    const k = g.key(o);
    let l = sp.get(k);
    if (!l) sp.set(k, (l = []));
    l.push(o);
  }
  const bucket = (rows: readonly Ordinal[]) => {
    const seen = new Set<number>();
    const classes: string[] = [];
    const singles: Ordinal[] = [];
    for (const o of rows) {
      const u = model.unit(model.rows[o]!.units[0]?.uid);
      if (!u) singles.push(o);
      else if (!seen.has(u.uid)) {
        seen.add(u.uid);
        classes.push(`<li>${ctx.link(u)} <span class="count">${ctx.ui(`${u.r.length} parts`, `${u.r.length} חלקים`)}</span></li>`);
      }
    }
    return (classes.length ? `<ul class="classes">${classes.join('')}</ul>` : '') + (singles.length ? `<ol class="recs">${singles.map((o) => ctx.recordingRow(o, { speaker: false })).join('')}</ol>` : '');
  };
  const sub = g.sub!;
  // A class is listed once, under the series of its first row (a chelek_run class can join parts filed in two series).
  const classSub = new Map<number, string>();
  for (const o of sorted) {
    const u = model.rows[o]!.units[0]?.uid;
    if (u !== undefined && !classSub.has(u)) classSub.set(u, sub.key(o));
  }
  const subOf = (o: Ordinal): string => {
    const u = model.rows[o]!.units[0]?.uid;
    return u !== undefined ? (classSub.get(u) as string) : sub.key(o);
  };
  const groups: Sec[] = [...sp].map(([k, rows]) => {
    const series = [...new Set(rows.map(subOf))];
    const inner =
      series.length > 1
        ? series.map((se) => `<div class="sub"><h4 class="sub-h">${sub.head(se)}</h4>${bucket(rows.filter((o) => subOf(o) === se))}</div>`).join('')
        : bucket(rows);
    return { id: groupId(k), label: g.head(k), n: rows.length, links: linksOf(g.head(k)), body: inner };
  });
  return (
    `<p class="note">${why === 'rows'
      ? ctx.ui(
        `Too many recordings for one list: each class is one line, opening its parts; single recordings are listed.`,
        `יותר מדי הקלטות לרשימה אחת: כל שיעור בשורה אחת, הפותחת את חלקיו; הקלטות בודדות מופיעות ברשימה.`,
      )
      : ctx.ui(
        `Too many classes to show each one's parts here: each class is one line, opening its parts; single recordings are listed.`,
        `יותר מדי שיעורים להצגת חלקיהם כאן: כל שיעור בשורה אחת, הפותחת את חלקיו; הקלטות בודדות מופיעות ברשימה.`,
      )}</p>` +
    (groups.length > 1 ? sectionIndex(ctx, groups.map((x) => ({ href: `#${x.id}`, label: x.label, n: x.n })), { all: true }) : '') +
    `<div class="groups">${secs(ctx, groups, { closed: groups.length > 1 })}</div>`
  );
}

const linksOf = (head: string): string => (head.match(/<a\b[^>]*>.*?<\/a>/g) ?? []).join(' ');

const sourcesCrumb = (ctx: Ctx): Crumb => ({ label: ctx.ui(...S.sources), href: '/sources', name: S.sources[0] });

function hmChain(model: Model, id: number): HmCategory[] {
  const out: HmCategory[] = [];
  const seen = new Set<number>();
  for (let c = model.hmCategory(id); c && !seen.has(c.id); c = model.hmCategory(c.parent)) {
    seen.add(c.id);
    out.unshift(c);
  }
  return out;
}
function otzerChain(model: Model, id: number): OtzerTerm[] {
  const out: OtzerTerm[] = [];
  const seen = new Set<number>();
  for (let t = model.otzerTerm(id); t && !seen.has(t.id); t = model.otzerTerm(t.parent)) {
    seen.add(t.id);
    out.unshift(t);
  }
  return out;
}

const TAXONOMY: Record<OtzerTerm['taxonomy'], readonly [string, string]> = {
  oz_litwork: ['Works', 'ספרים'],
  oz_topic: ['Topics', 'נושאים'],
  oz_presenter: ['Speakers', 'מגידי שיעור'],
  oz_lang: ['Languages', 'שפות'],
};

/** "Support this source": its own payment page and, for a form elsewhere, the page that links to it. Empty for a source without one. */
function supportLine(ctx: Ctx, support: SourceSupport | undefined, label = ctx.ui('Support this source:', 'לתמיכה במקור זה:')): string {
  if (!support) return '';
  const { url, official } = support;
  const a = (href: string, text: string) => `<a href="${ctx.esc(href)}" rel="noopener external">${text}</a>`;
  const shown = `<bdi dir="ltr">${ctx.esc(url.replace(/^https:\/\/(www\.)?/, ''))}</bdi>`;
  return (
    `<p class="src-support app-hide">${label} ${a(url, shown)}` +
    (official ? ` (${ctx.ui('linked from', 'הקישור מתוך')} ${a(official.url, ctx.ui(ctx.esc(official.en), ctx.esc(official.he)))})` : '') +
    `</p>`
  );
}

function index(model: Model, ctx: Ctx, path: string): string {
  const { hmTotal, otzer } = maps(model);
  const hm = model.hmChildren(null).map((id) => model.hmCategory(id)!);
  const roots = model.otzerChildren(null).map((id) => model.otzerTerm(id)!);
  // Rows as Explore's browse counts them for `src=<src>`: no cluster copy (`c`), no stub or deleted item (`dup`).
  const listed = (src: Src): number => {
    let n = 0;
    for (let o = 0; o < model.index.n; o++) if (model.index.src[o] === src && model.index.c[o] == null && model.index.dup?.[o] !== 1) n++;
    return n;
  };
  const chasidut = listed('chasidut');
  const youtube = listed('ytchassidus');
  const chazaras = listed('yoelchazara');
  const drives = DRIVE_SRCS.filter((s) => s !== 'dalfin' && s !== 'emunas' && s !== 'shaarhayichud').map((s) => [s, listed(s)] as const).filter(([, n]) => n > 0);
  const dalfin = listed('dalfin');
  const emunas = listed('emunas');
  const shaar = listed('shaarhayichud');
  const students = (['gurari', 'baras', 'mgourarie'] as const).map((s) => [s, listed(s)] as const).filter(([, n]) => n > 0);
  const main =
    `<h1>${ctx.ui(...S.sources)}</h1>` +
    `<p class="intro">${ctx.ui('The source sites’ own catalogues, as they arrange them.', 'הקטלוגים של אתרי המקור, כפי שהם מסודרים שם.')}</p>` +
    section(
      ctx.ui('Heichal Menachem (chassidus.com)', 'היכל מנחם (chassidus.com)'),
      `<ul>${hm.map((c) => `<li>${ctx.link(c)} <span class="count">${ctx.count(hmTotal.get(c.id) ?? 0)}</span></li>`).join('')}</ul>` + supportLine(ctx, SOURCES.hm.support),
    ) +
    (['oz_litwork', 'oz_topic'] as const)
      .map((tx) => {
        const l = roots.filter((t) => t.taxonomy === tx);
        return section(
          `${ctx.ui('Otzer HaChassidus', 'אוצר החסידות')}: ${ctx.ui(...TAXONOMY[tx])}`,
          l.length ? `<ul class="chips">${l.map((t) => `<li>${ctx.link(t)} <span class="count">${ctx.count(otzer.get(t.id)?.length ?? 0)}</span></li>`).join('')}</ul>` : '',
        );
      })
      .join('') +
    (zichronos(model).all.length
      ? section(
          ctx.ui('Zichronos of the Rebbe (zichronos.app)', 'זכרונות פון רבי׳ן (zichronos.app)'),
          `<ul><li><a href="${ZICHRONOS_HUB}">${ctx.ui('Stories of the Rebbe told by Reb Michoel Seligson, in his own arrangement', 'סיפורים על הרבי בסיפורו של ר\' מיכאל זעליגסאן, בסידור שלו')}</a> <span class="count">${ctx.count(zichronos(model).counted.length)}</span></li></ul>`,
        )
      : '') +
    (chasidut
      ? section(
          ctx.ui('chasidut.net (video.chasidut.net)', 'חסידות.נט (video.chasidut.net)'),
          `<p>${ctx.ui(
            'Shiurim and farbrengens uploaded to chasidut.net since 2009, most of them Reb Chaim Shalom Deitch’s classes. Its recordings are filed here under their speakers, seforim and series, and each links to its page on chasidut.net.',
            'שיעורים והתוועדויות שהועלו לחסידות.נט מאז תשס״ט, רובם שיעוריו של ר\' חיים שלום דייטש. ההקלטות מתויקות כאן לפי מגיד השיעור, הספר והסדרה, וכל אחת מקשרת לעמודה בחסידות.נט.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=chasidut'))}">${ctx.ui('Every recording from chasidut.net, in Explore', 'כל ההקלטות מחסידות.נט, בסייר')}</a> <span class="count">${ctx.count(chasidut)}</span></li></ul>`,
        )
      : '') +
    (youtube
      ? section(
          ctx.ui('The @chassidus YouTube channel', SRC_NAMES.ytchassidus[1]),
          `<p>${ctx.ui(
            'Shiurim and farbrengens of many teachers, uploaded to the <a href="https://www.youtube.com/@chassidus" rel="noopener external">@chassidus channel</a> since 2013. Its recordings are filed here under their speakers, seforim and series, and each links to its video on YouTube. A video that is the same recording as one from another source is listed with that recording and not counted here.',
            'שיעורים והתוועדויות של מגידי שיעור רבים, שהועלו ל<a href="https://www.youtube.com/@chassidus" rel="noopener external">ערוץ \u200e@chassidus</a> מאז 2013. ההקלטות מתויקות כאן לפי מגיד השיעור, הספר והסדרה, וכל אחת מקשרת לסרטון ביוטיוב. סרטון שהוא אותה הקלטה כמו הקלטה ממקור אחר רשום עם אותה הקלטה ואינו נספר כאן.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=ytchassidus'))}">${ctx.ui('Every recording from the channel, in Explore', 'כל ההקלטות מהערוץ, בסייר')}</a> <span class="count">${ctx.count(youtube)}</span></li></ul>` + supportLine(ctx, SOURCES.ytchassidus.support),
        )
      : '') +
    (chazaras
      ? section(
          ctx.ui('Reb Yoel Kahn’s chazaras', 'החזרות של ר׳ יואל כהן'),
          `<p>${ctx.ui(
            'Reb Yoel Kahn repeating the Rebbe’s farbrengens, the sichos and maamarim as he remembered them, most of them from 5741 to 5751. The recordings come from the <a href="https://podcasters.spotify.com/pod/show/yoel-kahn-chazara" rel="noopener external">podcast of his chazaras</a>, from a Google Drive of the cassettes and from the site that lists them both, <a href="https://otzar-reb-yoel.vercel.app/" rel="noopener external">otzar-reb-yoel</a>. Each links to where it came from. A chazara that Heichal Menachem or another source also has is listed once, under the longer copy.',
            'ר׳ יואל כהן חוזר על התוועדויות הרבי, השיחות והמאמרים כפי שזכר אותם, רובן מהשנים תשמ״א–תשנ״א. ההקלטות באות מ<a href="https://podcasters.spotify.com/pod/show/yoel-kahn-chazara" rel="noopener external">הפודקאסט של החזרות</a>, מ־Google Drive של הקלטות הקסטות ומהאתר המציג את שניהם, <a href="https://otzar-reb-yoel.vercel.app/" rel="noopener external">otzar-reb-yoel</a>. כל הקלטה מקשרת למקורה. חזרה שנמצאת גם בהיכל מנחם או במקור אחר רשומה פעם אחת, לפי ההעתק הארוך יותר.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=yoelchazara'))}">${ctx.ui('Every chazara from these, in Explore', 'כל החזרות מהמקורות האלה, בסייר')}</a> <span class="count">${ctx.count(chazaras)}</span></li></ul>`,
        )
      : '') +
    (drives.length
      ? section(
          ctx.ui('Google Drives of classes', 'תיקיות Google Drive של שיעורים'),
          `<p>${ctx.ui(
            'Classes copied from the Google Drives of two places of learning, Mayonei Yisroel and Heichal Menachem of Monsey, with the videos of their YouTube channels, and from the Drives of single teachers. Each is filed here under its speaker, sefer and series, as its folder and file name (or its playlist and title) give them, and links to its file on the Drive where the Drive is open to everyone, or to its video on YouTube. A class that another source also has is listed once.',
            'שיעורים שהועתקו מתיקיות Google Drive של שני מקומות לימוד, מעייני ישראל והיכל מנחם במאנסי, עם הסרטונים של ערוצי היוטיוב שלהם, ומהדרייבים של מגידי שיעור יחידים. כל שיעור מתויק כאן לפי מגיד השיעור, הספר והסדרה, כפי שהם רשומים בשם התיקייה והקובץ (או ברשימת ההשמעה ובכותרת), ומקשר לקובץ בדרייב כשהדרייב פתוח לכולם, או לסרטון ביוטיוב. שיעור שנמצא גם במקור אחר רשום פעם אחת.',
          )}</p>` +
            `<ul>${drives.map(([s, n]) => `<li><a href="${ctx.esc(ctx.explore(`/browse?src=${s}`))}">${ctx.ui(...SRC_NAMES[s])}</a> <span class="count">${ctx.count(n)}</span></li>`).join('')}</ul>`,
        )
      : '') +
    (dalfin
      ? section(
          ctx.ui(...SRC_NAMES.dalfin),
          `<p>${ctx.ui(
            'Rabbi Chaim Dalfin’s own classes, copied from <a href="https://www.youtube.com/@rabbidalfin2301" rel="noopener external">his YouTube channel</a>: Tanya, Derech Mitzvosecha, maamarim, farbrengens and more. Each is filed here under its sefer and series, as its playlist and title give them, and links to its video on YouTube.',
            'השיעורים של הרב חיים דלפין, שהועתקו מ<a href="https://www.youtube.com/@rabbidalfin2301" rel="noopener external">ערוץ היוטיוב שלו</a>: תניא, דרך מצוותיך, מאמרים, התוועדויות ועוד. כל שיעור מתויק כאן לפי הספר והסדרה, כפי שהם רשומים ברשימת ההשמעה ובכותרת, ומקשר לסרטון ביוטיוב.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=dalfin'))}">${ctx.ui('Every recording from the channel, in Explore', 'כל ההקלטות מהערוץ, בסייר')}</a> <span class="count">${ctx.count(dalfin)}</span></li></ul>` + supportLine(ctx, SOURCES.dalfin.support),
        )
      : '') +
    SUPPORT_SPEAKERS.map(({ speaker, name, support }) => {
      const sp = model.speaker(speaker);
      return sp
        ? `<div class="app-hide">${section(
            ctx.ui(ctx.esc(name.en), ctx.esc(name.he)),
            `<p>${ctx.ui('The recordings of his classes here come from the other sources on this page, not from his own site.', 'ההקלטות של שיעוריו כאן באות מהמקורות האחרים שבדף זה, ולא מהאתר שלו.')} ${ctx.link(sp, ctx.ui('All his classes', 'כל שיעוריו'))}</p>` +
              supportLine(ctx, support, ctx.ui('Support his work:', 'לתמיכה בפעילותו:')),
          )}</div>`
        : '';
    }).join('') +
    (shaar
      ? section(
          ctx.ui(...SRC_NAMES.shaarhayichud),
          `<p>${ctx.ui(
            'Classes in English on Shaar HaYichud, the Mitteler Rebbe’s sefer on hisbonenus, by Rabbi Benyamin Walters and Rabbi Yossi Markel, from <a href="https://www.shaarhayichudresources.com/" rel="noopener external">Shaar HaYichud Resources</a>. They play from there, and each links to its page. The sefer has <a href="' + ctx.esc(`https://${model.site.sites.mini.host}/shaar-hayichud/`) + '">a collection of its own</a>, with the text and a study guide.',
            'שיעורים באנגלית על שער היחוד, ספרו של אדמו״ר האמצעי על ההתבוננות, מאת הרב בנימין וואלטערס והרב יוסי מרקל, מ<a href="https://www.shaarhayichudresources.com/" rel="noopener external">Shaar HaYichud Resources</a>. הם מושמעים משם, וכל שיעור מקשר לעמודו. לספר יש <a href="' + ctx.esc(`https://${model.site.sites.mini.host}/shaar-hayichud/`) + '">אוסף משלו</a>, עם הטקסט ומדריך לימוד.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=shaarhayichud'))}">${ctx.ui('Every class from Shaar HaYichud Resources, in Explore', 'כל השיעורים מ־Shaar HaYichud Resources, בסייר')}</a> <span class="count">${ctx.count(shaar)}</span></li></ul>`,
        )
      : '') +
    (emunas
      ? section(
          ctx.ui(...SRC_NAMES.emunas),
          `<p>${ctx.ui(
            'The classes on Tanya of Harav Moshe Wolfson zt"l, in English and in Yiddish, from <a href="https://library.emunas.com/" rel="noopener external">Emunas</a>, the site of his shiurim. They play from there, with that site’s notes on each class, and each links to its page, which has more. His shiurim on other subjects are only on Emunas.',
            'שיעורי התניא של הגה"צ רבי משה וולפסון זצ"ל, באנגלית וביידיש, מ<a href="https://library.emunas.com/" rel="noopener external">Emunas</a>, האתר של שיעוריו. הם מושמעים משם, עם הסיכומים שהאתר הכין לכל שיעור, וכל שיעור מקשר לעמודו, ובו עוד. שיעוריו בנושאים אחרים נמצאים רק באתר Emunas.',
          )}</p>` +
            `<ul><li><a href="${ctx.esc(ctx.explore('/browse?src=emunas'))}">${ctx.ui('Every class from Emunas, in Explore', 'כל השיעורים מאתר Emunas, בסייר')}</a> <span class="count">${ctx.count(emunas)}</span></li></ul>`,
        )
      : '') +
    (students.length
      ? section(
          ctx.ui('Archives kept by teachers’ students', 'ארכיונים של תלמידי מגידי השיעור'),
          `<p>${ctx.ui(
            'The classes of Rabbi Gurary and Rabbi Baras as their students keep them on Google Drive, and the recordings on Bais Levi Yitzchok of Pomona’s Telegram channel that the Drive does not have. Each archive is here in its own folders.',
            'השיעורים של הרב גורארי והרב בארס כפי שתלמידיהם שומרים אותם ב־Google Drive, וההקלטות בערוץ הטלגרם של בית לוי יצחק בפומונה שאינן בתיקייה. כל ארכיון מוצג כאן בתיקיות שלו.',
          )}</p>` +
            `<ul>${students.map(([s, n]) => `<li><a href="/teachers/${s}">${ctx.ui(...SRC_NAMES[s]!)}</a> <span class="count">${ctx.count(n)}</span></li>`).join('')}</ul>`,
        )
      : '');
  return ctx.layout({
    title: 'Sources',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.sources), name: S.sources[0] }],
    description: 'The source sites’ catalogues: Heichal Menachem, Otzer HaChassidus, Zichronos of the Rebbe, chasidut.net, the @chassidus YouTube channel, Reb Yoel Kahn’s chazaras, the Google Drives of classes, Rabbi Chaim Dalfin’s YouTube channel and the archives kept by teachers’ students.',
    explore: '/browse',
    bodyClass: 'page-sources',
  });
}

function hmPage(model: Model, ctx: Ctx, path: string, id: number): string {
  const { hmDirect, hmTotal } = maps(model);
  const c = model.hmCategory(id)!;
  const chain = hmChain(model, id);
  const kids = model.hmChildren(id).map((k) => model.hmCategory(k)!);
  const item = (k: HmCategory): string => {
    const n = hmTotal.get(k.id) ?? 0;
    const direct = hmDirect.get(k.id) ?? [];
    let l = ctx.link(k);
    if (!ctx.href(k) && direct.length === 1) l = `<a href="/r/${ctx.esc(model.rows[direct[0]!]!.id)}">${ctx.label(k)}</a>`;
    return `<li>${l}${n ? ` <span class="count">${ctx.count(n)}</span>` : ''}</li>`;
  };
  const direct = [...(hmDirect.get(id) ?? [])].sort((a, b) => classOrder(model, a, b));
  const ser = c.series_id !== null ? model.seriesById(String(c.series_id)) : undefined;
  const main =
    `<h1>${ctx.text(c.title)}</h1>` +
    lede(ctx, [ctx.ui('Heichal Menachem', 'היכל מנחם'), nRecordings(ctx, hmTotal.get(id) ?? 0), ser ? `${ctx.ui('Series', 'סדרה')}: ${ctx.link(ser)}` : '']) +
    section(ctx.ui('In this category', 'בקטגוריה זו'), kids.length ? `<ul${kids.length > 12 ? ' class="cols"' : ''}>${kids.map(item).join('')}</ul>` : '') +
    section(
      ctx.ui('Recordings filed here', 'הקלטות בקטגוריה זו'),
      direct.length > LIST_MAX ? classOutline(ctx, model, direct) : direct.length ? orderedChunks(ctx, model, direct) : '',
    );
  return ctx.layout({
    title: c.title || `#${c.id}`,
    path,
    main,
    crumbs: [sourcesCrumb(ctx), ...chain.map((a, k) => ({ label: ctx.text(a.title), name: a.title, ...(k < chain.length - 1 ? { href: `/sources/hm/${a.id}` } : {}) }))],
    description: `Heichal Menachem: ${chain.map((a) => a.title).join(' / ')}`,
    explore: '/browse',
    bodyClass: 'page-source',
  });
}

function otzerPage(model: Model, ctx: Ctx, route: Route<Paged<number>>): string {
  const { otzer } = maps(model);
  const { item: id, page, pages } = route.data;
  const t = model.otzerTerm(id)!;
  const chain = otzerChain(model, id);
  const kids = model.otzerChildren(id).map((k) => model.otzerTerm(k)!);
  const g: Grouping = {
    key: (o) => String(model.rows[o]!.units[0]?.uid ?? ''),
    head: (k) => (k ? ctx.link(model.unit(Number(k))!) : ctx.ui('Single recordings', 'הקלטות בודדות')),
    rank: (k) => (k ? 0 : 1),
  };
  const all = otzer.get(id) ?? [];
  // Over 12 classes: classes by speaker (the speaker of the class's first recording).
  const spOf = new Map<string, string>();
  for (const o of all) {
    const k = g.key(o);
    if (k && !spOf.has(k)) spOf.set(k, String(model.index.sp[o] ?? ''));
  }
  if (spOf.size > 12 && new Set(spOf.values()).size > 1)
    g.outer = {
      key: (k) => (k ? spOf.get(k) ?? '' : ''),
      head: (k) => {
        const sp = k ? model.speaker(Number(k)) : undefined;
        return sp ? ctx.label(sp) : ctx.ui('Other', 'אחר');
      },
      links: (k) => {
        const sp = k ? model.speaker(Number(k)) : undefined;
        return sp ? ctx.link(sp, ctx.ui('Speaker page', 'דף מגיד השיעור')) : '';
      },
      id: (k) => `t-${k || 'none'}`,
    };
  const outline = otzerOutline(model, all);
  const long = outline !== false;
  const list = long ? all : sortGrouped(model, all, g);
  const rows = long ? [] : slicePage(list, page);
  const ob = groupedBlock(ctx, model, long ? [] : list, g, { base: `/sources/otzer/${id}`, page });
  const main =
    `<h1>${ctx.text(t.title)}${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [`${ctx.ui('Otzer HaChassidus', 'אוצר החסידות')}: ${ctx.ui(...TAXONOMY[t.taxonomy])}`, nRecordings(ctx, list.length)]) +
    (page === 1
      ? section(
          ctx.ui('Under this term', 'תחת מונח זה'),
          kids.length ? `<ul class="chips">${kids.map((k) => `<li>${ctx.link(k)} <span class="count">${ctx.count(otzer.get(k.id)?.length ?? 0)}</span></li>`).join('')}</ul>` : '',
        )
      : '') +
    (outline ? `<section><h2>${ctx.ui('Recordings', 'הקלטות')}</h2>${classOutline(ctx, model, all, outline)}</section>` : '') +
    (rows.length ? `<section><h2>${ctx.ui('Recordings', 'הקלטות')}${pageNote(ctx, page, pages)}</h2>${pages > 1 ? pagedWhy(ctx) : ''}${blockIndex(ctx, ob)}${ob.html}${pager(ctx, `/sources/otzer/${id}`, page, pages)}</section>` : '');
  return ctx.layout({
    title: pageTitle(t.title || `#${t.id}`, page),
    path: route.path,
    main,
    crumbs: [sourcesCrumb(ctx), ...chain.map((a, k) => ({ label: ctx.text(a.title), name: a.title, ...(k < chain.length - 1 ? { href: `/sources/otzer/${a.id}` } : {}) }))],
    description: `Otzer HaChassidus: ${chain.map((a) => a.title).join(' / ')}`,
    explore: '/browse',
    bodyClass: 'page-source',
  });
}

/**
 * More classes than this on one source page and the page is an outline of them (`classOutline`, one line a
 * class) instead of each class's parts under its own heading: 33 headings plus their index made the Likkutei
 * Sichos term (otzer 621) over two screens once unified joined its single-part shiurim into `chelek_run`
 * classes (d1-12). Twice the 12 at which the classes are grouped by speaker.
 */
const OUTLINE_CLASSES = 24;

/**
 * The number of classes (`units[0]`) of a list of rows when every one of them is whole in it (each class's
 * parts all in the list, so a class line's "N parts" is also what the list holds of it), else null.
 */
const wholeClasses = (model: Model, list: readonly Ordinal[]): number | null => {
  const n = new Map<number, number>();
  for (const o of list) {
    const u = model.rows[o]!.units[0]?.uid;
    if (u !== undefined) n.set(u, (n.get(u) ?? 0) + 1);
  }
  for (const [u, k] of n) if (model.unit(u)?.r.length !== k) return null;
  return n.size;
};

/**
 * Whether an otzer term's page is the class outline: over `LIST_MAX` rows, or over `OUTLINE_CLASSES` classes
 * that are all whole on it (a class only partly under the term stays a group of its rows here).
 */
const otzerOutline = (model: Model, list: readonly Ordinal[]): false | 'rows' | 'classes' =>
  list.length > LIST_MAX ? 'rows' : (wholeClasses(model, list) ?? 0) > OUTLINE_CLASSES ? 'classes' : false;

/** Rows an otzer term's routes are paged on: one page when it is the class outline (`classOutline`). */
const otzerPaged = (model: Model, list: readonly Ordinal[]): number => (otzerOutline(model, list) ? 1 : list.length);

export default definePage<Data>({
  routes: (model) => [
    { path: '/sources', data: { k: 'index' } as Data },
    ...model.hmCategories.filter((c) => model.hmChildren(c.id).length).map((c) => ({ path: `/sources/hm/${c.id}`, data: { k: 'hm', id: c.id } as Data })),
    ...model.otzerTerms.filter(otzerTermHasPage).flatMap((t) =>
      pagedRoutes(`/sources/otzer/${t.id}`, t.id, otzerPaged(model, maps(model).otzer.get(t.id) ?? [])).map((r) => ({ path: r.path, data: { k: 'otzer', ...r.data } as Data })),
    ),
  ],
  render: (route, model, ctx) => {
    const d = route.data;
    if (d.k === 'index') return index(model, ctx, route.path);
    if (d.k === 'hm') return hmPage(model, ctx, route.path, d.id);
    return otzerPage(model, ctx, { path: route.path, data: { item: d.item, page: d.page, pages: d.pages } });
  },
});

