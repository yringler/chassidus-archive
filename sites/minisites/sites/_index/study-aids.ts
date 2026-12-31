/**
 * `/study-aids/` (docs/ai-notes-ux.md F): the one page that gathers what AI made to help with the classes, and the card
 * that leads to it from the list of collections. What there is comes from the data (`readStudyAids`): a part with nothing in it
 * is not on the page, and the card names only the parts the page has.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AID_NAME, STUDY_AIDS_NAME, STUDY_AIDS_PATH, STUDY_PARTS, type StudyAids, type StudyPart } from '@tlt/data/aids';
import type { Aid, BasiLegani, Guide, Sid, Subject } from '@tlt/data/types';
import { NOTES_WORDS, notice } from '@tlt/ui/notes';
import { SETTING_WORDS, notesSettingHtml } from '@tlt/ui/notes-setting';
import { hebYear } from '../../framework/modules/util';
import { hebNum } from '../../framework/shared/format';
import { bi, esc, num, pair, shellEnd, shellTop, type Bi, type Shell } from './shell';

/** A maamar's or a chapter's aid with the name of what it is about. */
interface Item { sid: Sid; name: Bi; aid: Aid }
interface Part { name: Bi; items: (Item & { n: number | null })[] }
export interface Gathered { guides: Item[]; side: Item[]; texts: Part[]; books: { name: Bi; href: string; texts: number; unit: Bi }[]; example: string | null }

/** The aids by what they are, under names from the subjects' own fields. */
export function gather(study: StudyAids, subjects: readonly Subject[], guides: readonly Guide[], basi: Pick<BasiLegani, 'maamarim'> | null): Gathered {
  const year = new Map((basi?.maamarim ?? []).map((m) => [m.piece, m.year]));
  const nameOf = (s: Subject): Bi => {
    const y = year.get(s.sid);
    if (y !== undefined) return { en: `Basi LeGani ${y}`, he: `באתי לגני ${hebYear(y)}` };
    return { en: s.label_en ?? s.label_he ?? '', he: s.label_he ?? s.label_en ?? '' };
  };
  const all = subjects.flatMap((s) => (study.aids.subjects[s.sid] ?? []).map((aid) => ({ s, sid: s.sid, name: nameOf(s), aid })));
  const works = new Set(study.aids.books.map((b) => b.work));
  const inBook = (s: Subject): boolean => {
    for (let x: Subject | undefined = s; x; x = x.parent === null ? undefined : subjects[x.parent]) if (works.has(x.sid)) return true;
    return false;
  };
  const parts = new Map<Subject, (Item & { n: number | null; ord: number })[]>();
  for (const { s, ...x } of all) {
    // a maamar's text, a mitzvah's, or a chapter's of the Rambam, is in its book's own list
    const p = x.aid.kind === 'text' && s.parent !== null && !inBook(s) ? subjects[s.parent] : undefined;
    if (p) parts.set(p, [...(parts.get(p) ?? []), { ...x, n: s.n, ord: s.ord ?? 0 }]);
  }
  const of = (kind: Aid['kind']): Item[] => all.filter((x) => x.aid.kind === kind).map(({ sid, name, aid }) => ({ sid, name, aid }));
  return {
    // a guide on a whole sefer helps with each of its chapters too, and is one guide
    guides: of('guide').filter((x) => guides.some((g) => g.piece_sid === x.sid)), side: of('side'),
    texts: [...parts].sort((a, b) => (a[0].ord ?? 0) - (b[0].ord ?? 0)).map(([p, items]) => ({ name: nameOf(p), items: items.sort((a, b) => a.ord - b.ord) })),
    books: study.aids.books.flatMap((b) => {
      const s = subjects.find((x) => x.sid === b.work);
      return s ? [{ name: nameOf(s), href: b.href, texts: b.texts, unit: pair(b.unit) }] : [];
    }),
    example: guides[0]?.classes[0]?.id ?? null,
  };
}

const TAG = `<span class="ix-ai">AI</span>`;
const row = (href: string, name: string, line: Bi, tag = true): string =>
  `<li><a href="${esc(href)}"><span class="ix-aid-n">${name}${tag ? ` ${TAG}` : ''}</span><span class="ix-aid-l">${bi(line)}</span></a></li>`;

const LINES: Record<StudyPart, Bi> = {
  search: { en: 'What was said inside the classes, found from the AI notes. A result opens the class at that moment.', he: 'מה נאמר בתוך השיעורים, לפי סיכומי ה-AI. כל תוצאה פותחת את השיעור באותו רגע.' },
  guides: { en: 'A maamar or a sefer, chapter by chapter, with the moments in the classes that explain it.', he: 'מאמר או ספר, פרק אחר פרק, עם הרגעים בשיעורים שמבארים אותו.' },
  side: { en: 'One maamar, passage by passage: what each teacher says on it, and where to hear it.', he: 'מאמר אחד, קטע אחר קטע: מה אומר עליו כל מגיד שיעור, והיכן לשמוע.' },
  text: { en: 'The printed text of Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, Derech Chaim, Shaar HaYichud, the Rambam and Tehillim with Rashi, a chapter or a maamar at a time. Play a class, and AI marks the place as the teacher reads.', he: 'הטקסט הנדפס של תניא, תורה אור, לקוטי תורה, דרך מצותיך, דרך חיים, שער היחוד, רמב״ם ותהילים עם רש״י, פרק או מאמר בכל פעם. מפעילים שיעור, והבינה המלאכותית מסמנת את המקום בזמן הקריאה.' },
  stories: { en: 'Stories told in the middle of a class, by teacher. Each opens at the place where it is told.', he: 'סיפורים שסופרו באמצע שיעור, לפי מגיד השיעור. כל סיפור נפתח במקום שבו סופר.' },
  notes: { en: 'What a class covers, in parts with their times, with its sources and stories. They are under the player when a class plays, and on the class’s page in the Archive.', he: 'על מה מדבר השיעור, לפי חלקים עם זמניהם, עם המקורות והסיפורים שבו. הם מופיעים מתחת לנגן בעת ההשמעה, ובעמוד השיעור בארכיון.' },
};

export function gatherAids(study: StudyAids, dataDir: string): Gathered {
  const read = <T>(f: string): T => JSON.parse(readFileSync(join(dataDir, f), 'utf8')) as T;
  // A build without the class notes has no guides, and still has texts.
  return gather(study, read<Subject[]>('subjects.json'), existsSync(join(dataDir, 'guides.json')) ? read<Guide[]>('guides.json') : [], read<BasiLegani | null>('basi-legani.json'));
}

export function renderStudyAids(o: Shell, study: StudyAids, g: Gathered): string {
  const explore = `https://${o.hosts.explore}`;
  const label: Bi = pair(STUDY_AIDS_NAME);
  const site = o.hosts.mini;
  const chip = (x: Part['items'][number]): string =>
    `<li><a href="${esc(x.aid.href)}"${x.n === null ? '' : ' class="ix-chip-n"'}>${x.n === null ? bi(x.name) : `<span class="ix-vh">${bi(x.name)}</span><span aria-hidden="true">${bi({ en: String(x.n), he: hebNum(x.n) })}</span>`}</a></li>`;
  const list = (xs: Item[]): string => `<ul class="ix-aids" role="list">${xs.map((x) => row(x.aid.href, bi(x.name), pair(x.aid.line))).join('')}</ul>`;
  const body: Record<StudyPart, () => string> = {
    search: () =>
      `<form class="ix-ask" role="search" action="${esc(explore)}/search" method="get"><label class="ix-vh" for="sa-q">${bi(pair(STUDY_PARTS.search))}</label>` +
      `<input id="sa-q" name="q" type="search" required autocomplete="off" enterkeyhint="search" dir="auto"><button type="submit" class="ix-btn ix-btn-loud">${bi({ en: 'Search', he: 'חיפוש' })}</button></form>`,
    guides: () => list(g.guides),
    side: () => list(g.side),
    text: () => g.texts.map((p, i) => `<details class="ix-part"${i ? '' : ' open'}><summary>${bi(p.name)} <span class="ix-gcount">${p.items.length}</span></summary><ul class="ix-chips" role="list">${p.items.map(chip).join('')}</ul></details>`).join('')
      + (g.books.length ? `<ul class="ix-aids" role="list">${g.books.map((b) => row(b.href, bi(b.name), { en: `${num(b.texts)} ${b.unit.en}`, he: `${num(b.texts)} ${b.unit.he}` }, false)).join('')}</ul>` : ''),
    stories: () => `<ul class="ix-aids" role="list">${row(`${explore}/stories/told`, bi({ en: `${num(study.stories.told)} stories`, he: `${num(study.stories.told)} סיפורים` }), { en: `From the classes of ${study.stories.tellers} teachers`, he: `מתוך השיעורים של ${study.stories.tellers} מגידי שיעור` })}</ul>`,
    notes: () =>
      (g.example ? `<ul class="ix-aids" role="list">${row(`https://${o.hosts.archive}/r/${encodeURIComponent(g.example)}#ai-notes`, bi({ en: 'See an example', he: 'לראות דוגמה' }), { en: `One class of the ${num(study.notes)} that have notes so far`, he: `שיעור אחד מתוך ${num(study.notes)} שכבר יש להם סיכומים` })}</ul>` : '') +
      `<p class="ix-set">${notesSettingHtml()} <span data-ai-off>${bi(pair(SETTING_WORDS.isOff))}</span></p>`,
  };
  const said = notice();
  const jump = study.parts.map((p) => `<li><a class="ix-pill" href="#${p}">${bi(pair(STUDY_PARTS[p]))}</a></li>`).join('');
  return `${shellTop(o, {
    title: { en: `${label.en} · ${site.en}`, he: `${label.he} · ${site.he}` },
    desc: { en: 'Study guides, teachers side by side, Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, Derech Chaim, Shaar HaYichud, the Rambam and Tehillim to follow while listening, stories from classes, and a search inside classes. Made with AI from recordings of shiurim.', he: '' },
    skip: { en: 'Skip to the study aids', he: 'דלג לעזרי הלימוד' }, skipTo: `#${study.parts[0] ?? 'main'}`,
  })}
<nav class="ix-crumb" aria-label="Breadcrumb"><a href="/">${bi({ en: 'All collections', he: 'כל האוספים' })}</a> <span aria-hidden="true">›</span> <span aria-current="page">${bi(label)}</span></nav>
<section class="ix-hero ix-sa-hero">
<h1>${bi(label)}</h1>
<p class="ix-notice"><strong>${bi(pair(said.lead))}</strong> ${bi(pair(said.full))} <a href="https://${esc(o.hosts.archive)}/about#ai-notes">${bi(pair(NOTES_WORDS.about))}</a></p>
<ul class="ix-pills ix-jump" role="list">${jump}</ul>
</section>
<div class="ix-sa">
${study.parts.map((p) => `<section id="${p}" class="ix-sa-part ix-sa-${p}" aria-labelledby="h-${p}"><h2 id="h-${p}">${bi(pair(STUDY_PARTS[p]))}</h2><p class="ix-gblurb">${bi(LINES[p])}</p>${body[p]()}</section>`).join('\n')}
</div>
${shellEnd(o, { setting: false })}`;
}

/** On the list of collections, after the directory: the page, and straight to each of its parts. */
export function aidsCard(study?: StudyAids): string {
  if (!study?.parts.length) return '';
  return (
    `<section class="ix-door" aria-labelledby="door-h"><h2 id="door-h"><a href="${STUDY_AIDS_PATH}">${bi(pair(STUDY_AIDS_NAME))} <span aria-hidden="true" class="ix-arrow">→</span></a></h2>` +
    `<ul class="ix-pills" role="list">${study.parts.map((p) => `<li><a class="ix-pill" href="${STUDY_AIDS_PATH}#${p}">${bi(pair(STUDY_PARTS[p]))}</a></li>`).join('')}</ul></section>\n`
  );
}

/**
 * What the pages the aids lead to say of themselves to a search engine: names and facts from the data, none of the notes'
 * words. By address, for describe.ts.
 */
export function descriptions(g: Gathered): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of g.texts) for (const x of p.items) out.set(x.aid.href, `Tanya, ${p.name.en}, ${x.name.en}: the printed text, to follow while listening to recorded classes.`);
  for (const b of g.books) out.set(b.href, `${b.name.en}: the printed text of ${num(b.texts)} ${b.unit.en}, to follow while listening to recorded classes.`);
  for (const x of g.guides) out.set(x.aid.href, `Study guide: ${x.name.en}. ${x.aid.line[0]}. Made by AI; the spoken shiur is the authority.`);
  for (const x of g.side) out.set(x.aid.href, `${AID_NAME.side[0]}: ${x.name.en}. ${x.aid.line[0]}. Made by AI; the spoken shiur is the authority.`);
  return out;
}
