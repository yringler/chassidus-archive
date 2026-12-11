/**
 * rambam: the Mishneh Torah's structure, shared by the site's modules (not a route module).
 *
 * - Books come from `work:rambam/<book>` in subjects.json (`ord` 1–14 is the Rambam's order).
 * - Halachos: subjects.json orders them alphabetically, so their order, URL slug and English
 *   name come from HAL below (the Rambam's order, checked against the luach's rambam3 cycle).
 *   A halachos the data has but HAL lacks is added at the end of its book with the subject slug.
 * - Chapters: the numbered children of a halachos that have rows in the selection.
 * - Chapters and halachos are told apart by the subjects' fields (`Subject.n`, the parent), not the sid.
 * Also the Sefer HaMitzvos rows' mitzvah numbers (`RecordingDetail.mitzvos`).
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { crumbs as fwCrumbs, secId, siblings } from '../../../framework/modules/util';

/** Per book, the halachos in the Rambam's order: Hebrew sid tail → [URL slug, English name]. */
export const HAL: Record<string, [string, [string, string][]]> = {
  mada: ['Sefer HaMadda', [
    ['יסודי_התורה', 'yesodei-hatorah'], ['דעות', 'deos'], ['תלמוד_תורה', 'talmud-torah'],
    ['עבודה_זרה_וחוקות_הגויים', 'avodah-zarah'], ['תשובה', 'teshuvah']]],
  ahava: ['Sefer Ahavah', [
    ['קריאת_שמע', 'krias-shema'], ['תפילה_וברכת_כהנים', 'tefillah'], ['תפילין_ומזוזה_וספר_תורה', 'tefillin'],
    ['ציצית', 'tzitzis'], ['ברכות', 'berachos'], ['מילה', 'milah'], ['סדר_התפילה', 'seder-hatefillah']]],
  zemanim: ['Sefer Zemanim', [
    ['שבת', 'shabbos'], ['עירובין', 'eruvin'], ['שביתת_עשור', 'shevisas-asor'], ['שביתת_יום_טוב', 'shevisas-yom-tov'],
    ['חמץ_ומצה', 'chametz-umatzah'], ['נוסח_ההגדה', 'nusach-hahaggadah'], ['שופר_וסוכה_ולולב', 'shofar-sukkah-lulav'],
    ['שקלים', 'shekalim'], ['קידוש_החודש', 'kiddush-hachodesh'], ['תעניות', 'taaniyos'], ['מגילה_וחנוכה', 'megillah-chanukah']]],
  nashim: ['Sefer Nashim', [
    ['אישות', 'ishus'], ['גירושין', 'gerushin'], ['יבום_וחליצה', 'yibum-chalitzah'], ['נערה_בתולה', 'naarah-besulah'], ['סוטה', 'sotah']]],
  kedusha: ['Sefer Kedushah', [['איסורי_ביאה', 'issurei-biah'], ['מאכלות_אסורות', 'maachalos-asuros'], ['שחיטה', 'shechitah']]],
  hafla: ['Sefer Haflaah', [['שבועות', 'shevuos'], ['נדרים', 'nedarim'], ['נזירות', 'nezirus'], ['ערכים_וחרמין', 'arachin-charamin']]],
  zeraim: ['Sefer Zeraim', [
    ['כלאים', 'kilayim'], ['מתנות_עניים', 'matnos-aniyim'], ['תרומות', 'terumos'], ['מעשרות', 'maasros'],
    ['מעשר_שני_ונטע_רבעי', 'maaser-sheni'], ['ביכורים_ושאר_מתנות_כהונה', 'bikkurim'], ['שמיטה_ויובל', 'shemittah-yovel']]],
  avoda: ['Sefer Avodah', [
    ['בית_הבחירה', 'beis-habechirah'], ['כלי_המקדש_והעובדין_בו', 'klei-hamikdash'], ['ביאת_מקדש', 'bias-hamikdash'],
    ['איסורי_המזבח', 'issurei-hamizbeach'], ['מעשה_הקרבנות', 'maaseh-hakorbanos'], ['תמידים_ומוספין', 'temidin-umusafin'],
    ['פסולי_המוקדשין', 'pesulei-hamukdashin'], ['עבודת_יום_הכפורים', 'avodas-yom-hakippurim'], ['מעילה', 'meilah']]],
  korbanos: ['Sefer Korbanos', [
    ['קרבן_פסח', 'korban-pesach'], ['חגיגה', 'chagigah'], ['בכורות', 'bechoros'], ['שגגות', 'shegagos'],
    ['מחוסרי_כפרה', 'mechusarei-kapparah'], ['תמורה', 'temurah']]],
  tahara: ['Sefer Taharah', [
    ['טומאת_מת', 'tumas-mes'], ['פרה_אדומה', 'parah-adumah'], ['טומאת_צרעת', 'tumas-tzaraas'], ['מטמאי_משכב_ומושב', 'metamei-mishkav-umoshav'],
    ['שאר_אבות_הטומאות', 'shear-avos-hatumos'], ['טומאת_אוכלים', 'tumas-ochalin'], ['כלים', 'keilim'], ['מקואות', 'mikvaos']]],
  nezikin: ['Sefer Nezikin', [
    ['נזקי_ממון', 'nizkei-mamon'], ['גניבה', 'geneivah'], ['גזילה_ואבידה', 'gezeilah-vaaveidah'], ['חובל_ומזיק', 'chovel-umazik'],
    ['רוצח_ושמירת_נפש', 'rotzeach']]],
  kinyan: ['Sefer Kinyan', [
    ['מכירה', 'mechirah'], ['זכייה_ומתנה', 'zechiyah-umatanah'], ['שכנים', 'shecheinim'], ['שלוחין_ושותפין', 'sheluchin-veshutafin'], ['עבדים', 'avadim']]],
  mishpatim: ['Sefer Mishpatim', [
    ['שכירות', 'sechirus'], ['שאלה_ופיקדון', 'sheilah-ufikadon'], ['מלווה_ולווה', 'malveh-veloveh'], ['טוען_ונטען', 'toen-venitan'], ['נחלות', 'nachalos']]],
  shoftim: ['Sefer Shoftim', [
    ['סנהדרין_והעונשין_המסורין_להם', 'sanhedrin'], ['עדות', 'edus'], ['ממרים', 'mamrim'], ['אבל', 'evel'], ['מלכים_ומלחמות', 'melachim']]],
};

/** English names of the halachos (transliterated, Chabad style), by slug. */
const HAL_EN: Record<string, string> = {
  'yesodei-hatorah': 'Yesodei HaTorah', deos: 'De’os', 'talmud-torah': 'Talmud Torah', 'avodah-zarah': 'Avodah Zarah', teshuvah: 'Teshuvah',
  'krias-shema': 'Krias Shema', tefillah: 'Tefillah uBirchas Kohanim', tefillin: 'Tefillin, Mezuzah veSefer Torah', tzitzis: 'Tzitzis',
  berachos: 'Berachos', milah: 'Milah', 'seder-hatefillah': 'Seder HaTefillah',
  shabbos: 'Shabbos', eruvin: 'Eruvin', 'shevisas-asor': 'Shevisas Asor', 'shevisas-yom-tov': 'Shevisas Yom Tov', 'chametz-umatzah': 'Chametz uMatzah',
  'nusach-hahaggadah': 'Nusach HaHaggadah', 'shofar-sukkah-lulav': 'Shofar, Sukkah veLulav', shekalim: 'Shekalim', 'kiddush-hachodesh': 'Kiddush HaChodesh',
  taaniyos: 'Taaniyos', 'megillah-chanukah': 'Megillah veChanukah',
  ishus: 'Ishus', gerushin: 'Gerushin', 'yibum-chalitzah': 'Yibum vaChalitzah', 'naarah-besulah': 'Naarah Besulah', sotah: 'Sotah',
  'issurei-biah': 'Issurei Biah', 'maachalos-asuros': 'Maachalos Asuros', shechitah: 'Shechitah',
  shevuos: 'Shevuos', nedarim: 'Nedarim', nezirus: 'Nezirus', 'arachin-charamin': 'Arachin vaCharamin',
  kilayim: 'Kilayim', 'matnos-aniyim': 'Matnos Aniyim', terumos: 'Terumos', maasros: 'Maasros', 'maaser-sheni': 'Maaser Sheni veNeta Revai',
  bikkurim: 'Bikkurim', 'shemittah-yovel': 'Shemittah veYovel',
  'beis-habechirah': 'Beis HaBechirah', 'klei-hamikdash': 'Klei HaMikdash', 'bias-hamikdash': 'Bias HaMikdash', 'issurei-hamizbeach': 'Issurei HaMizbeach',
  'maaseh-hakorbanos': 'Maaseh HaKorbanos', 'temidin-umusafin': 'Temidin uMusafin', 'pesulei-hamukdashin': 'Pesulei HaMukdashin',
  'avodas-yom-hakippurim': 'Avodas Yom HaKippurim', meilah: 'Me’ilah',
  'korban-pesach': 'Korban Pesach', chagigah: 'Chagigah', bechoros: 'Bechoros', shegagos: 'Shegagos', 'mechusarei-kapparah': 'Mechusrei Kapparah', temurah: 'Temurah',
  'tumas-mes': 'Tumas Mes', 'parah-adumah': 'Parah Adumah', 'tumas-tzaraas': 'Tumas Tzaraas', 'metamei-mishkav-umoshav': 'Metamei Mishkav uMoshav',
  'shear-avos-hatumos': 'She’ar Avos HaTumos', 'tumas-ochalin': 'Tumas Ochalin', keilim: 'Keilim', mikvaos: 'Mikvaos',
  'nizkei-mamon': 'Nizkei Mamon', geneivah: 'Geneivah', 'gezeilah-vaaveidah': 'Gezeilah vaAveidah', 'chovel-umazik': 'Chovel uMazik', rotzeach: 'Rotzeach uShemiras Nefesh',
  mechirah: 'Mechirah', 'zechiyah-umatanah': 'Zechiyah uMatanah', shecheinim: 'Shecheinim', 'sheluchin-veshutafin': 'Sheluchin veShutafin', avadim: 'Avadim',
  sechirus: 'Sechirus', 'sheilah-ufikadon': 'She’eilah uFikadon', 'malveh-veloveh': 'Malveh veLoveh', 'toen-venitan': 'To’en veNit’an', nachalos: 'Nachalos',
  sanhedrin: 'Sanhedrin', edus: 'Edus', mamrim: 'Mamrim', evel: 'Evel', melachim: 'Melachim uMilchamos',
};
/** Halachos whose name is not "Hilchos …". */
const NOT_HILCHOS = new Set(['seder-hatefillah', 'nusach-hahaggadah']);

export interface Chap { sid: string; n: number; rows: RecordingDetail[]; hal: Hal; i: number }
export interface Hal {
  sid: string; key: string; he: string; en: string;
  /** The luach's names (rambam1 `halachos[]`): Hebrew `הלכות שחיטה` and hebcal's English `Ritual Slaughter`. */
  tr: { he: string; en: string } | null;
  book: Book; chaps: Chap[];
  /** Rows on the halachos as a whole (no chapter). */
  loose: RecordingDetail[];
  rows: RecordingDetail[];
  i: number;
}
export interface Book {
  sid: string; key: string; n: number; he: string; en: string;
  /** Short names for the book column: `Subject.short` (`מדע` / `Madda`), else `he` / `en`. */
  short: { he: string; en: string };
  hals: Hal[]; rows: RecordingDetail[];
}
export interface Rambam {
  books: Book[]; hals: Hal[]; chaps: Chap[];
  chapBySid: Map<string, Chap>;
  /** Rambam rows on no chapter and no halachos (sichos, introductions), Sefer HaMitzvos excluded. */
  other: RecordingDetail[];
  /** Sefer HaMitzvos rows. */
  shm: RecordingDetail[];
}


export function isShm(r: RecordingDetail): boolean {
  return r.work.includes('work:sefer_hamitzvos');
}
export function isRambam(r: RecordingDetail): boolean {
  return r.work.some((w) => w === 'work:rambam' || w.startsWith('work:rambam/'));
}

/**
 * The luach's names for each halachos (rambam1 `halachos[]`): halachos sid → its Hebrew name
 * (`הלכות נחלות`, shown in both interface languages) and hebcal's English (`Inheritances`).
 */
function translations(ctx: SiteCtx): Map<string, { he: string; en: string }> {
  const m = new Map<string, { he: string; en: string }>();
  for (const d of ctx.model.luach.days) {
    const r = d.learning?.['rambam1'];
    const sid = r?.sids[0];
    const h = r?.halachos?.[0];
    if (!r || !sid || !h || r.sids.length !== 1 || r.halachos?.length !== 1) continue;
    const hal = sid.replace(/:\d+$/, '');
    if (!m.has(hal)) m.set(hal, { he: h.he, en: h.en });
  }
  return m;
}

/** A halachos' names under English chrome: the Hebrew name (isolated) and hebcal's English. */
export function trHtml(h: Hal): string {
  if (!h.tr) return '';
  return `<bdi lang="he" dir="rtl">${esc(h.tr.he)}</bdi>${h.tr.en ? ` · ${esc(h.tr.en)}` : ''}`;
}

export function rambam(ctx: SiteCtx): Rambam {
  return ctx.cache('rambam:model', () => {
    const tr = translations(ctx);
    const root = ctx.subject('work:rambam');
    if (!root) throw new Error('rambam: work:rambam is not in subjects.json');
    const bookSubs = (ctx.model.children.get(root.i) ?? []).filter((s) => s.sid.startsWith('work:rambam/')).sort((a, b) => a.ord - b.ord);
    // A halachos is a section whose parent is a book; a chapter is a numbered section (`n`) whose parent is a halachos.
    const books = new Set(bookSubs.map((b) => b.i));
    const isHal = (sid: string): boolean => {
      const s = ctx.subject(sid);
      return !!s && s.facet === 'section' && s.parent !== null && books.has(s.parent);
    };
    const isChap = (sid: string): boolean => {
      const s = ctx.subject(sid);
      const p = s?.parent != null ? ctx.model.subjects[s.parent] : undefined;
      return !!s && s.n != null && !!p && isHal(p.sid);
    };
    const byChap = new Map<string, RecordingDetail[]>();
    const byHal = new Map<string, RecordingDetail[]>();
    const other: RecordingDetail[] = [];
    const shm: RecordingDetail[] = [];
    for (const r of ctx.rows) {
      if (isShm(r)) {
        shm.push(r);
        continue;
      }
      if (!isRambam(r)) continue;
      const ch = r.section.filter(isChap);
      for (const s of ch) byChap.set(s, [...(byChap.get(s) ?? []), r]);
      if (ch.length) continue;
      const hs = r.section.filter(isHal);
      for (const s of hs) byHal.set(s, [...(byHal.get(s) ?? []), r]);
      if (!hs.length) other.push(r);
    }
    const out: Book[] = [];
    const hals: Hal[] = [];
    const chaps: Chap[] = [];
    bookSubs.forEach((bs, bi) => {
      const key = bs.sid.slice('work:rambam/'.length);
      const conf = HAL[key];
      const he = bs.label_he ?? key;
      const en = conf?.[0] ?? bs.label_en ?? key;
      // The book column's short names: the subject's short label (curated in the vocab), else the name.
      const short = { he: bs.short?.he ?? he, en: bs.short?.en ?? en };
      const book: Book = { sid: bs.sid, key, n: bi + 1, he, en, short, hals: [], rows: [] };
      const subs = ctx.model.children.get(bs.i) ?? [];
      const order = conf?.[1] ?? [];
      const known = new Map(order.map(([tail, slug], i) => [`sec:rambam/${key}:${tail}`, { slug, i }]));
      const sorted = [...subs].sort((a, b) => (known.get(a.sid)?.i ?? 1000 + a.ord) - (known.get(b.sid)?.i ?? 1000 + b.ord));
      for (const hs of sorted) {
        const k = known.get(hs.sid);
        const slug = k?.slug ?? hs.slug;
        const name = HAL_EN[slug];
        const en = name ? (NOT_HILCHOS.has(slug) ? name : `Hilchos ${name}`) : (hs.label_en ?? hs.label_he ?? slug);
        const hal: Hal = { sid: hs.sid, key: slug, he: hs.label_he ?? hs.sid, en, tr: tr.get(hs.sid) ?? null, book, chaps: [], loose: byHal.get(hs.sid) ?? [], rows: [], i: 0 };
        const kids = (ctx.model.children.get(hs.i) ?? []).filter((c) => c.n != null).sort((a, b) => (a.n as number) - (b.n as number));
        for (const c of kids) {
          const rows = byChap.get(c.sid) ?? [];
          if (!rows.length) continue;
          const chap: Chap = { sid: c.sid, n: c.n as number, rows, hal, i: chaps.length };
          hal.chaps.push(chap);
          chaps.push(chap);
        }
        const seen = new Set<string>();
        hal.rows = [...hal.chaps.flatMap((c) => c.rows), ...hal.loose].filter((r) => !seen.has(r.id) && seen.add(r.id));
        if (!hal.rows.length) continue;
        hal.i = hals.length;
        book.hals.push(hal);
        hals.push(hal);
      }
      const seen = new Set<string>();
      book.rows = book.hals.flatMap((h) => h.rows).filter((r) => !seen.has(r.id) && seen.add(r.id));
      out.push(book);
    });
    return { books: out, hals, chaps, chapBySid: new Map(chaps.map((c) => [c.sid, c])), other, shm };
  });
}

// --- links and labels --------------------------------------------------------------

/** The id of a halachos' group on a list page of halachos groups (yomi's `site:daily` with `heads: "hilchos"`). */
export const halAnchor = (h: Pick<Hal, 'sid'>) => secId('g-', h.sid.slice(h.sid.lastIndexOf('/') + 1));

/** The halachos of a chapter sid (its subject's parent), or of a halachos sid itself: read from the subjects' tree. */
export function halOfSid(ctx: SiteCtx, sid: string): Hal | undefined {
  const R = rambam(ctx);
  const byHal = ctx.cache('rambam:halBySid', () => new Map(R.hals.map((h) => [h.sid, h])));
  const chap = R.chapBySid.get(sid);
  if (chap) return chap.hal;
  const direct = byHal.get(sid);
  if (direct) return direct;
  const s = ctx.subject(sid);
  const parent = s?.parent != null ? ctx.model.subjects[s.parent] : undefined;
  return parent ? byHal.get(parent.sid) : undefined;
}

export const bookHref = (ctx: SiteCtx, b: Book) => `${ctx.base}/${b.key}/`;
export const halHref = (ctx: SiteCtx, h: Hal) => `${ctx.base}/${h.book.key}/${h.key}/`;
export const chapHref = (ctx: SiteCtx, c: Chap) => `${ctx.base}/${c.hal.book.key}/${c.hal.key}/${c.n}/`;

export function bi(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}
export const bookName = (b: Book) => bi(b.en, b.he);
export const halName = (h: Hal) => bi(h.en, h.he);
/** "12" under English chrome, "יב" under Hebrew. */
export const numeral = (n: number) => `<span class="ui-en">${n}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(n)}</span>`;
export const chapWord = (n: number) => `<span class="ui-en">Chapter ${n}</span><span class="ui-he" lang="he" dir="rtl">פרק ${hebNum(n)}</span>`;
export const chapLabel = (c: Chap) => `${halName(c.hal)} ${chapWord(c.n)}`;
export const bookTitle = (b: Book): Bilingual => ({ en: b.en, he: b.he });
export const halTitle = (h: Hal): Bilingual => ({ en: h.en, he: h.he });
export const chapTitle = (c: Chap): Bilingual => ({ en: `${c.hal.en} ${c.n}`, he: `${c.hal.he} פרק ${hebNum(c.n)}` });

export const T = {
  rambam: ['Rambam', 'רמב״ם'],
  books: ['The fourteen books', 'ארבעה עשר ספרים'],
  halachos: ['halachos', 'הלכות'],
  chapters: ['chapters', 'פרקים'],
  chapter: ['Chapter', 'פרק'],
  classes: ['classes', 'שיעורים'],
  whole: ['On the whole halachos', 'על ההלכות כולן'],
  coverage: ['Teachers by chapter', 'מגידי שיעור לפי פרק'],
  todayTitle: ['Today’s chapters', 'הפרקים של היום'],
  langChoice: ['I learn in', 'אני לומד ב'],
  progress: ['Your cycle', 'המחזור שלך'],
  chaptersHeard: ['chapters heard', 'פרקים נשמעו'],
  englishCycle: ['English cycle', 'מחזור באנגלית'],
  yiddishCycle: ['Yiddish cycle', 'מחזור באידיש'],
  complete: ['complete', 'שלם'],
  of: ['of', 'מתוך'],
  more: ['More on the Rambam', 'עוד על הרמב״ם'],
  shm: ['Sefer HaMitzvos', 'ספר המצוות'],
  hadranim: ['Hadranim', 'הדרנים'],
  teachers: ['Teachers', 'מגידי שיעור'],
  positive: ['Positive commandments', 'מצוות עשה'],
  negative: ['Negative commandments', 'מצוות לא תעשה'],
  index: ['Mitzvah index', 'מפתח המצוות'],
  findMitzvah: ['Find a mitzvah: P159, N323 …', 'חיפוש מצוה: P159, N323 …'],
  byTeacher: ['Every teacher’s classes on this chapter', 'כל השיעורים על הפרק'],
  open: ['Open', 'פתח'],
} as const satisfies Record<string, readonly [string, string]>;
export const t = (k: keyof typeof T) => bi(T[k][0], T[k][1]);

// --- shared page parts -----------------------------------------------------------------

/** book › halachos › chapter, always shown on the structure pages (the framework's breadcrumb, C7). */
export function crumbs(ctx: SiteCtx, parts: { href: string | null; html: string; book?: number }[]): string {
  const all = [{ href: `${ctx.base}/`, html: t('rambam') }, ...parts];
  const last = all[all.length - 1] as { html: string };
  const trail = all.slice(0, -1).filter((p): p is { href: string; html: string } => !!p.href).map((p) => ({ href: p.href, label: p.html }));
  return fwCrumbs(ctx, trail, last.html);
}

/**
 * The fourteen books as a side column (desktop) / a scroll strip (phone). It is on every
 * structure page, so it is kept small: short names, the Hebrew one in a data attribute that
 * CSS shows under Hebrew chrome.
 */
export function bookColumn(ctx: SiteCtx, R: Rambam, current: Book | null): string {
  const li = R.books.map((b) => {
    const cur = current && current.key === b.key ? ' aria-current="page"' : '';
    return `<li data-book="${b.n}"><a href="${esc(bookHref(ctx, b))}"${cur} data-he="${esc(b.short.he)}"><i>${b.n}</i><span>${esc(b.short.en)}</span></a></li>`;
  });
  return `<nav class="rb-books" aria-label="${esc(T.books[0])}"><ol>${li.join('')}</ol></nav>`;
}

export function layout(ctx: SiteCtx, R: Rambam, current: Book | null, body: string): string {
  return `<div class="rb-layout">${bookColumn(ctx, R, current)}<div class="rb-body">${body}</div></div>`;
}

/**
 * A chapter strip: one numbered square per chapter, coloured by book. Kept small (it is on
 * every chapter page): the Hebrew numeral is a data attribute that CSS shows under Hebrew chrome.
 */
export function strip(ctx: SiteCtx, h: Hal, current: Chap | null = null, from: 'book' | 'hal' | 'chapter' = 'chapter'): string {
  // Hrefs relative to the page the strip is on (`../12/`, `12/`, `shabbos/12/`).
  const rel = (c: Chap) => (from === 'chapter' ? `../${c.n}/` : from === 'hal' ? `${c.n}/` : `${h.key}/${c.n}/`);
  const li = h.chaps.map((c) => {
    const cur = current && current.sid === c.sid ? ' aria-current="page"' : '';
    return `<a href="${esc(rel(c))}"${cur} data-he="${hebNum(c.n)}">${c.n}</a>`;
  });
  return `<nav class="rb-strip" aria-label="${esc(`${h.en}: ${T.chapters[0]}`)}">${li.join('')}</nav>`;
}

/** A row of figures: [[number, label-html], …]. */
export function figures(items: [number, string][]): string {
  return `<dl class="rb-figs">${items.map(([n, l]) => `<div><dt>${l}</dt><dd>${num(n)}</dd></div>`).join('')}</dl>`;
}

/** Prev / next among siblings (the framework's C8); `label` names them for screen readers. */
export function pn(ctx: SiteCtx, prev: { href: string; label: string } | null, next: { href: string; label: string } | null, label = 'Pages', at?: [number, number]): string {
  return siblings(ctx, { label, prev, next, ...(at ? { at } : {}) });
}

/** Rows ordered for a chapter: English, then Yiddish, then the rest; by teacher size; then ordinal. */
export function chapterOrder(ctx: SiteCtx, rows: RecordingDetail[]): RecordingDetail[] {
  const size = ctx.cache('rambam:spsize', () => {
    const m = new Map<number | null, number>();
    for (const r of ctx.rows) m.set(r.speaker_id, (m.get(r.speaker_id) ?? 0) + 1);
    return m;
  });
  const lr = (l: string | null) => (l === 'en' ? 0 : l === 'yi' ? 1 : 2);
  return [...rows].sort((a, b) => lr(a.l) - lr(b.l) || (size.get(b.speaker_id) ?? 0) - (size.get(a.speaker_id) ?? 0) || (a.speaker_id ?? 0) - (b.speaker_id ?? 0) || a.o - b.o);
}

// --- Sefer HaMitzvos ------------------------------------------------------------------

export interface Mitzvos { p: number[]; n: number[] }

/**
 * The mitzvos a Sefer HaMitzvos recording is on: the data's `mitzvos` (positive `p`, negative `n`;
 * parsed once from the title upstream, unified `mitzvos`, method `title`). None when it has none
 * or the build predates the field.
 */
export function mitzvosOf(r: RecordingDetail): Mitzvos {
  return r.mitzvos ? { p: r.mitzvos.p, n: r.mitzvos.n } : { p: [], n: [] };
}
