/**
 * guide: study guides (docs/transcript-features.md, ../../../../annotations/docs/guides.md), one teacher's classes on one
 * text as pages to read, listen along with and print. Four kinds of route, told apart by the path:
 *   /guides/                    the site's guides
 *   /guides/:guide/             one guide: its chapters, then its stories, meshalim, terms and classes
 *   /guides/:guide/:chapter/    a chapter: the questions it answers, its sections (closed, so that they are the page's index), its classes
 *   /guides/:guide/print/       the whole guide, for the printer
 * The guides are the data's (`guides.json`); a site shows those whose `site` it is. Every page opens with the notice.
 * A time plays its clip and stops at the clip's end (`data-ms-end`): what comes after may have been left out on purpose.
 * Where the transcript lost the words the page says so in a fixed sentence and offers the clip.
 * A guide on a sefer (`piece_sid` is a `work:`) has the sefer's own words phrase by phrase (`text` blocks), and its chapters link to the
 * site's pages of the same chapters. One of more than `LONG` chapters is not printed whole, and its front doesn't list its meshalim and
 * classes: they are on its chapters and on the teacher's page.
 * params: none
 */
import type { Guide, GuideBlock, GuideChapter, GuideClip, GuideSection, GuideTerm, RecordingDetail, TextPair } from '@tlt/data/types';
import { NOTES_WORDS, notice, type Words } from '@tlt/ui/notes';
import { bi, esc, pageHead, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import type { RouteConfig } from '../../../build/config';
import { openTexts } from '../follow-text';
import { clock, hebNum, num } from '../../shared/format';

interface GuidePage { g: Guide; ch?: GuideChapter }

const W = {
  guides: ['Study guides', 'מדריכי לימוד'],
  guide: ['Study guide', 'מדריך לימוד'],
  chapters: ['Chapters', 'הפרקים'],
  stories: ['Stories', 'סיפורים'],
  meshalim: ['Meshalim', 'משלים'],
  terms: ['Terms', 'מושגים'],
  classes: ['The classes', 'השיעורים'],
  classesHere: ['The classes this chapter comes from', 'השיעורים שמהם נלקח הפרק'],
  questions: ['Questions this chapter answers', 'שאלות שהפרק עונה עליהן'],
  inMaamar: ['In the maamar', 'במאמר'],
  text: ['In the text', 'בפנים'],
  chapterText: ['Read this chapter in the sefer', 'לקריאת הפרק בספר'],
  chapterClasses: ['All classes on this chapter', 'כל השיעורים על הפרק'],
  allClasses: ['All his classes on the sefer', 'כל שיעוריו על הספר'],
  offText: ['Away from the text', 'מחוץ לפנים המאמר'],
  mashal: ['Mashal', 'משל'],
  story: ['Story', 'סיפור'],
  practice: ['In practice', 'למעשה'],
  aside: ['Aside', 'הערה'],
  question: ['Question', 'שאלה'],
  again: ['again', 'ושוב'],
  read: ['Read the maamar', 'לקריאת המאמר'],
  readChapter: ['Read this chapter in the maamar', 'לקריאת הפרק במאמר'],
  uses: ['AI-written notes on the classes, to read, listen along with and print', 'סיכום השיעורים שנכתב בבינה מלאכותית, לקריאה, להאזנה ולהדפסה'],
  print: ['Print the whole guide', 'להדפסת המדריך כולו'],
  printNow: ['Print', 'הדפסה'],
  printNote: ['The whole guide is long (almost 50 pages for nine chapters). It prints in the language you are reading now. To print one chapter, print its own page.', 'המדריך כולו ארוך (יותר מ־40 עמודים לתשעה פרקים). הוא יודפס בשפה שבה אתם קוראים עכשיו. להדפסת פרק אחד, הדפיסו את העמוד שלו.'],
  listen: ['Listen:', 'להאזנה:'],
  pause: ['Pause', 'השהיה'],
  unclear: ['The transcript wasn’t clear enough here.', 'התמלול לא היה ברור מספיק כאן.'],
  unclearNote: ['Where the transcript wasn’t clear enough, the guide says so.', 'במקום שהתמלול לא היה ברור מספיק, המדריך אומר זאת.'],
} as const satisfies Record<string, Words>;

const TEXT_SITE: Record<string, string> = { chabadorg: 'chabad.org', chabadlibrary: 'chabadlibrary.org' };
const LABELLED: ReadonlySet<GuideBlock['kind']> = new Set(['mashal', 'story', 'practice', 'aside', 'question']);
const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

const w = (x: Words): string => bi(x[0], x[1]);
/** A text of the guide in both languages; `*x*` is a transliterated term, the only mark the data has. */
function words(t: TextPair | null): string {
  if (!t) return '';
  return bi(t[0], t[1]).replace(/\*([^*]+)\*/g, '<i>$1</i>').replaceAll('G-d', '<span class="gd-nb">G-d</span>');
}
const plain = (s: string | null): string => (s ?? '').replaceAll('*', '');
/** For a page's title, in a language the guide may not be written in. */
const titled = (t: TextPair, k: 0 | 1): string => plain(t[k] ?? t[1 - k] ?? '');
/** Chapters a guide can have and still be printed whole. */
const LONG = 12;
const long = (g: Guide): boolean => g.chapters.length > LONG;
const chapterN = (n: number): string => bi(`Chapter ${n}`, `פרק ${hebNum(n)}`);

/** The site's guides. */
export function guides(ctx: SiteCtx): Guide[] {
  return ctx.model.guides.filter((g) => g.site === ctx.site.slug);
}

/** Path of a guide, or of one chapter of it, on any mini-site (`Guide.site`). */
export function guidePath(g: Guide, chapter?: number | 'print'): string {
  return `/${g.site}/guides/${g.slug}/${chapter === undefined ? '' : `${chapter}/`}`;
}

/** "Study guide: …", a line linking to the guides on a maamar; empty when there is none. For the pages of any mini-site. */
export function guideLine(ctx: SiteCtx, piece: string): string {
  return ctx.model.guides.filter((g) => g.piece_sid === piece).map((g) => `<a class="ms-guide" href="${esc(guidePath(g))}">${w(W.guide)}: ${words(g.title)}</a>`).join(' ');
}

/** The site's guides as cards under a heading, for its home page; empty when it has none. `cls` styles the list, a card and its title. */
export function guideShelf(ctx: SiteCtx, cls: { list: string; card: string; title: string; sub: string }): string {
  const all = guides(ctx);
  if (!all.length) return '';
  const card = (g: Guide): string => `<li><a class="${cls.card}" href="${esc(guidePath(g))}"><span class="${cls.title}">${words(g.title)}</span><span class="${cls.sub}">${words(g.line)}</span>`
    + `<span class="ms-n">${[bi(`${g.chapters.length} chapters`, `${g.chapters.length} פרקים`), w(W.uses)].join(SEP)}</span></a></li>`;
  return `<section class="ms-guides"><h2><a href="${esc(`${ctx.base}/guides/`)}">${w(W.guides)}</a></h2><ul class="${cls.list}">${all.map(card).join('')}</ul></section>`;
}

const CSS = `
.gd { max-inline-size: 46rem; }
.gd p { margin-block: 0 var(--wa-space-s); }
.gd-big .ms-pagehead h1 { font-size: var(--wa-font-size-2xl); }
.gd-ai { padding: var(--wa-space-xs) var(--wa-space-s); background: var(--wa-color-neutral-fill-quiet); border-inline-start: 3px solid var(--wa-color-neutral-fill-loud); font-size: var(--wa-font-size-s); }
.gd :is(.gd-toc, .gd-list, .gd-q) { margin: 0 0 var(--wa-space-m); padding-inline-start: 1.6rem; }
.gd-toc li { margin-block-end: var(--wa-space-xs); }
.gd-toc a { font-weight: 700; }
.gd-toc span.gd-sub, .gd-k, .gd-sum { color: var(--wa-color-text-quiet); font-size: var(--wa-font-size-s); }
.gd-toc span.gd-sub { display: block; }
.gd-k { margin-inline-end: .5em; }
.gd h2 { font-size: var(--wa-font-size-l); margin-block: var(--wa-space-m) var(--wa-space-2xs); }
.gd details { background: var(--wa-color-surface-raised); border: 1px solid var(--wa-color-surface-border); border-radius: var(--wa-border-radius-m); margin-block: 0 var(--wa-space-xs); padding: 0; }
.gd summary { cursor: pointer; list-style: none; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: var(--wa-space-s); padding: var(--wa-space-xs) var(--wa-space-m); margin: 0; }
.gd summary::-webkit-details-marker { display: none; }
.gd summary::after { content: ""; grid-area: 1 / 2; inline-size: .5em; block-size: .5em; background: none; mask: none; border: solid currentColor; border-width: 0 2px 2px 0; rotate: none; transform: rotate(45deg); opacity: .6; }
.gd details[open] > summary::after { rotate: none; transform: rotate(-135deg); }
.gd summary :is(h2, h3) { margin: 0; font-size: var(--wa-font-size-m); }
.gd .gd-sum { display: block; font-weight: 400; margin: 0; }
.gd-body { padding: var(--wa-space-2xs) var(--wa-space-m) var(--wa-space-xs); }
.gd-in { border-block: 1px solid var(--wa-color-surface-border); padding-block: var(--wa-space-xs); margin-block-end: var(--wa-space-s); }
.gd-in p { margin: 0; }
.gd-b { margin-block-end: var(--wa-space-m); }
.gd-b p { margin: 0; line-height: 1.6; }
.gd-b:is(.gd-mashal, .gd-story) { border-inline-start: 2px solid var(--wa-color-brand-fill-loud); padding-inline-start: var(--wa-space-s); }
.gd-text { padding: var(--wa-space-xs) var(--wa-space-s); background: var(--wa-color-neutral-fill-quiet); border-radius: var(--wa-border-radius-m); }
.gd-ph { margin: 0; padding: 0; list-style: none; }
.gd-ph > li { margin: 0; padding-block: var(--wa-space-2xs); }
.gd-ph > li + li { border-block-start: 1px solid var(--wa-color-surface-border); }
.gd-ph [lang="he"] { display: block; font-family: var(--wa-font-family-longform); font-size: 1.1em; font-weight: 500; line-height: 1.6; }
.gd-ph [lang="en"] { display: block; line-height: 1.5; }
@media (min-width: 48rem) { .gd-ph > li { display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--wa-space-m); direction: rtl; } .gd-ph [lang="en"] { direction: ltr; } }
.gd-aside, .gd .gd-un { color: var(--wa-color-text-quiet); }
.gd-un { font-style: italic; }
.gd-clips { font-size: var(--wa-font-size-s); font-style: normal; }
.gd-nb { white-space: nowrap; }
.gd-count { white-space: nowrap; font-weight: 700; }
.gd details[open] > summary { margin-block-end: 0; }
.gd-clip { display: inline-block; white-space: nowrap; padding: .1em .55em; border: 1px solid var(--wa-color-surface-border); border-radius: 999px; text-decoration: none; line-height: 1.5; }
.gd-clip::before { content: "▶"; font-size: .7em; margin-inline-end: .5em; }
.gd-clip[aria-current] { background: var(--wa-color-brand-fill-loud); color: var(--wa-color-brand-on-loud); }
.gd-clip[data-playing]::before { content: "❚❚"; }
.gd-clip:not([data-playing]) .gd-pause, .gd-clip[data-playing] .gd-from { display: none; }
.gd dl { margin: 0 0 var(--wa-space-s); } .gd dt { font-weight: 700; } .gd dd { margin: 0 0 var(--wa-space-2xs); }
@media (pointer: coarse) { .gd-clip { padding: .7em .8em; margin-block: .2em; } .gd summary { padding-block: var(--wa-space-s); } .gd-q li { padding-block: .3em; } }
@media print {
  @page { margin: 18mm 16mm; }
  html, body { background: #fff !important; color: #000 !important; }
  .ms-header, .ms-footer, ms-player, nav, .gd-noprint, .ms-skip { display: none !important; }
  .gd { max-inline-size: none; font-size: 11pt; }
  .gd details { border: 0; background: none; } .gd summary::after { content: none; }
  .gd summary { padding-inline: 0; } .gd-body { padding-inline: 0; }
  .gd-ch + .gd-ch { break-before: page; }
  .gd-b, .gd-in { break-inside: avoid; } .gd :is(h2, h3), .gd summary { break-after: avoid; }
  .gd-clip { border: 0; padding: 0; color: #555; }
  .gd a { color: inherit; text-decoration: none; }
}`;

const style = `<style>${CSS.replace(/\n\s*/g, '')}</style>`;

function ai(rough: boolean, all = false): string {
  const n = notice({ map: false, rough });
  return `<p class="gd-ai" role="note"><strong>${w(n.lead)}</strong> ${w(n.full)}${all ? ` ${w(W.unclearNote)}` : ''}</p>`;
}

/** Whether the guide has a place where the transcript lost the words. */
const lost = (g: Guide): boolean => g.chapters.some((c) => c.sections.some((s) => s.blocks.some((b) => b.audio.some((a) => a.role === 'unclear'))));

const classN = (n: number): [string, string] => [`Class ${n}`, `שיעור ${hebNum(n)}`];

/** A time that plays its clip; on paper (`live` false) only the words. */
function clip(ctx: SiteCtx, g: Guide, a: GuideClip, live: boolean): string {
  const n = g.classes.find((c) => c.id === a.id)?.n ?? 0;
  if (!live) return `${a.role === 'again' ? `${w(W.again)} ` : ''}${w(classN(n))}, <bdi dir="ltr">${clock(a.s)}</bdi>`;
  return `${a.role === 'again' ? `${w(W.again)} ` : ''}<a class="gd-clip" href="${esc(ctx.archiveUrl(a.id))}?t=${Math.floor(a.s)}" data-ms-seek="${a.s}" data-ms-for="${esc(a.id)}" data-ms-end="${a.e}"><span class="ms-vh gd-from">${w(NOTES_WORDS.playFrom)} </span><span class="ms-vh gd-pause">${w(W.pause)} </span>${a.role === 'unclear' ? `${w(W.listen)} ` : ''}${w(classN(n))} · <bdi dir="ltr">${clock(a.s)}</bdi></a>`;
}

function clips(ctx: SiteCtx, g: Guide, b: GuideBlock, unclear: boolean, live: boolean): string {
  const l = b.audio.filter((a) => (a.role === 'unclear') === unclear);
  return l.length ? ` <span class="gd-clips">${live ? l.map((a) => clip(ctx, g, a, true)).join(' ') : `(${l.map((a) => clip(ctx, g, a, false)).join(', ')})`}</span>` : '';
}

/** The sefer's words with the teacher's translation beside each phrase. */
function phrases(ctx: SiteCtx, g: Guide, b: GuideBlock, id: string, live: boolean): string {
  const li = (b.phrases ?? []).map((p) => `<li><span lang="he" dir="rtl">${esc(p.he)}</span>${p.tr ? `<span lang="en" dir="ltr">${esc(p.tr).replace(/\*([^*]+)\*/g, '<i>$1</i>')}</span>` : ''}</li>`).join('');
  return `<div class="gd-b gd-text"${id}><p><span class="gd-k">${w(W.text)}</span>${clips(ctx, g, b, false, live)}</p><ul class="gd-ph">${li}</ul></div>`;
}

function block(ctx: SiteCtx, g: Guide, b: GuideBlock, id: string, live: boolean): string {
  if (b.kind === 'text') return phrases(ctx, g, b, id, live);
  const label = LABELLED.has(b.kind) ? `<span class="gd-k">${w(W[b.kind as keyof typeof W])}</span>` : '';
  const head = b.question ?? b.title;
  const top = label || head ? `<p>${label}${head ? `<strong>${words(head)}</strong>` : ''}</p>` : '';
  const lost = b.audio.some((a) => a.role === 'unclear');
  return `<div class="gd-b gd-${b.kind}"${id}>${top}${b.text ? `<p>${words(b.text)}${clips(ctx, g, b, false, live)}</p>` : ''}${lost ? `<p class="gd-un">${w(W.unclear)}${clips(ctx, g, b, true, live)}</p>` : ''}</div>`;
}

function section(ctx: SiteCtx, g: Guide, s: GuideSection, o: { live: boolean }): string {
  const h = o.live ? 2 : 3;
  const n = s.blocks.reduce((a, b) => a + b.audio.length, 0);
  const id = (k: string) => (o.live ? ` id="${esc(k)}"` : '');
  const opening = s.opening ? ` <span class="gd-k" lang="he" dir="rtl">(${esc(s.opening)}…)</span>` : '';
  const inside = s.in_maamar ? `<div class="gd-in"><p><span class="gd-k">${w(W.inMaamar)}</span>${words(s.in_maamar)}${opening}</p></div>` : '';
  return `<details class="gd-sec"${id(s.key)}${o.live ? '' : ' open'}><summary><span><h${h}>${s.on_text ? '' : `<span class="gd-k">${w(W.offText)}</span>`}${words(s.title)}</h${h}><span class="gd-sum">${words(s.summary)}${o.live && n ? ` <span class="gd-count">${bi(n === 1 ? '1 clip' : `${n} clips`, n === 1 ? 'קטע אחד להאזנה' : `${n} קטעים להאזנה`)}</span>` : ''}</span></span></summary>`
    + `<div class="gd-body">${inside}${s.blocks.map((b) => block(ctx, g, b, id(b.key), o.live)).join('')}</div></details>`;
}

const fold = (head: string, n: number, body: string): string =>
  n ? `<details><summary><h2>${head} <span class="ms-n">${num(n)}</span></h2></summary><div class="gd-body">${body}</div></details>` : '';
const termList = (ts: GuideTerm[]): string => `<dl>${ts.map((t) => `<dt>${words(t.term)}</dt><dd>${words(t.gloss)}</dd>`).join('')}</dl>`;
const links = (label: Words, l: Guide['links']): string =>
  l.length ? `<p>${w(label)}: ${l.map((t) => `<a href="${esc(t.url)}" rel="external noopener">${esc(TEXT_SITE[t.site] ?? t.site)}</a>`).join(SEP)}</p>` : '';

function classRows(ctx: SiteCtx, ids: ReadonlySet<string>): RecordingDetail[] {
  return ctx.rows.filter((r) => ids.has(r.id)).sort((a, b) => (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
}

/** The classes a chapter's clips are in, in the guide's order. */
function classesOf(g: Guide, ch: GuideChapter): Guide['classes'] {
  const ids = new Set(ch.sections.flatMap((s) => s.blocks.flatMap((b) => b.audio.map((a) => a.id))));
  return g.classes.filter((c) => ids.has(c.id));
}

/** The rows of a guide's classes, each with the number the clips name it by. */
function classList(ctx: SiteCtx, g: Guide, cs: Guide['classes']): string {
  const n = new Map(cs.map((c) => [c.id, c.n]));
  return ctx.list(classRows(ctx, new Set(n.keys())), { oneSpeaker: true, toolbar: false, x: (r) => classN(n.get(r.id) ?? 0) });
}

/** The page of the teacher's classes, for a guide with too many to list. */
function his(ctx: SiteCtx, g: Guide): string {
  const href = g.speaker_id === null ? null : ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(g.speaker_id) }) ?? ctx.href('site:teacher', () => true, { speaker: String(g.speaker_id) });
  return href ? `<p><a href="${esc(href)}">${w(W.allClasses)}</a></p>` : '';
}

/** A chapter of a sefer on the site itself: its text and its classes. */
function chapterLinks(ctx: SiteCtx, g: Guide, ch: GuideChapter): string {
  const sid = ch.sid;
  if (!sid) return '';
  const text = openTexts(ctx, g.piece_sid.slice('work:'.length)).find((c) => c.sids.includes(sid))?.page;
  const all = ctx.href('site:section', () => true, { n: String(ch.n) });
  const a = [...(text ? [[text, W.chapterText] as const] : []), ...(all ? [[all, W.chapterClasses] as const] : [])];
  return a.length ? `<p class="gd-noprint">${a.map(([href, x]) => `<a href="${esc(href)}">${w(x)}</a>`).join(SEP)}</p>` : '';
}

function front(ctx: SiteCtx, g: Guide): string {
  const rows = classRows(ctx, new Set(g.classes.map((c) => c.id)));
  const toc = g.chapters.map((c) => `<li value="${c.n}"><a href="${esc(guidePath(g, c.n))}">${words(c.title)}</a>${c.line ? `<span class="gd-sub">${words(c.line)}</span>` : ''}</li>`).join('');
  const kind = (k: GuideBlock['kind']) => g.chapters.flatMap((c) => c.sections.flatMap((s) => s.blocks.filter((b) => b.kind === k && b.title).map((b) => ({ c, b }))));
  const list = (xs: { c: GuideChapter; b: GuideBlock }[]) => `<ul class="gd-list">${xs.map(({ c, b }) => `<li><a href="${esc(guidePath(g, c.n))}#${esc(b.key)}">${words(b.title)}</a> <span class="gd-k">${chapterN(c.n)}</span></li>`).join('')}</ul>`;
  // A term explained in two chapters is listed once, as the first explains it.
  const terms = [...new Map(g.chapters.flatMap((c) => c.terms).reverse().map((t) => [t.key, t])).values()].sort((a, b) => plain(a.term[0]).localeCompare(plain(b.term[0]), 'en'));
  const [st, me] = [kind('story'), kind('mashal')];
  const sub = [bi(`${g.chapters.length} chapters`, `${g.chapters.length} פרקים`), bi(`${g.classes.length} classes`, `${g.classes.length} שיעורים`), `${num(ctx.stats(rows).h)} ${ctx.t('hours')}`].join(SEP);
  return `${pageHead(ctx, `${w(W.guide)}: ${words(g.title)}`, sub)}${ai(false, lost(g))}<p>${words(g.overview)}</p>`
    + `${links(W.read, g.links)}${long(g) ? '' : `<p><a href="${esc(guidePath(g, 'print'))}">${w(W.print)}</a></p>`}<h2>${w(W.chapters)}</h2><ol class="gd-toc">${toc}</ol>`
    + fold(w(W.stories), st.length, list(st)) + (long(g) ? '' : fold(w(W.meshalim), me.length, list(me))) + fold(w(W.terms), terms.length, termList(terms))
    + (long(g) ? his(ctx, g) : fold(w(W.classes), rows.length, classList(ctx, g, g.classes)));
}

function chapter(ctx: SiteCtx, g: Guide, ch: GuideChapter): string {
  const cs = classesOf(g, ch);
  const sub = [bi(`Chapter ${ch.n} of ${g.chapters.length}`, `פרק ${hebNum(ch.n)} מתוך ${g.chapters.length}`), ...(ch.seconds ? [bi(`${num(Math.round(ch.seconds / 60))} minutes of class`, `${num(Math.round(ch.seconds / 60))} דקות שיעור`)] : [])].join(SEP);
  const at = g.chapters.indexOf(ch);
  const step = (c: GuideChapter | undefined) => (c ? { href: guidePath(g, c.n), label: `${chapterN(c.n)}: ${words(c.title)}` } : null);
  return `${pageHead(ctx, words(ch.title), sub)}${ai(cs.some((c) => c.rough))}<p>${words(ch.overview)}</p>${links(W.readChapter, ch.links)}${chapterLinks(ctx, g, ch)}`
    + (ch.questions.length ? `<h2>${w(W.questions)}</h2><ul class="gd-q">${ch.questions.map((q) => `<li><a href="#${esc(q.section)}">${words(q.q)}</a></li>`).join('')}</ul>` : '')
    + `<div data-ms-print>${ch.sections.map((s) => section(ctx, g, s, { live: true })).join('')}${fold(w(W.terms), ch.terms.length, termList(ch.terms))}</div>`
    + (cs.length ? `<section class="gd-noprint"><h2>${w(W.classesHere)}</h2>${classList(ctx, g, cs)}</section>` : '')
    + prevNext(ctx, step(g.chapters[at - 1]), step(g.chapters[at + 1]));
}

function whole(ctx: SiteCtx, g: Guide): string {
  const chapters = g.chapters.map((c) => `<details class="gd-ch" id="ch-${c.n}"><summary><h2>${chapterN(c.n)}: ${words(c.title)}</h2></summary><div class="gd-body"><p>${words(c.overview)}</p>${c.sections.map((s) => section(ctx, g, s, { live: false })).join('')}${c.terms.length ? `<h3>${w(W.terms)}</h3>${termList(c.terms)}` : ''}</div></details>`).join('');
  return `${pageHead(ctx, words(g.title))}<p class="gd-noprint"><button type="button" class="ms-btn" data-ms-print-go>${w(W.printNow)}</button> ${w(W.printNote)}</p>${ai(false, lost(g))}<p>${words(g.overview)}</p><div data-ms-print>${chapters}</div>`;
}

const guide: ModuleDef = {
  name: 'guide',
  pages(route: RouteConfig, ctx: SiteCtx): PageSpec[] {
    const all = guides(ctx);
    if (!route.path.includes(':guide')) return all.length ? [{ path: route.path, vars: {}, title: route.title ?? { en: W.guides[0], he: W.guides[1] } }] : [];
    return all.flatMap((g): PageSpec[] => {
      const path = route.path.replace(':guide', g.slug);
      if (route.path.endsWith('/print/')) return long(g) ? [] : [{ path, vars: {}, title: { en: `${titled(g.title, 0)}: ${W.print[0]}`, he: `${titled(g.title, 1)}: ${W.print[1]}` }, crumb: w(W.printNow), data: { g } satisfies GuidePage }];
      if (!route.path.includes(':chapter')) return [{ path, vars: { guide: g.slug }, title: { en: `${W.guide[0]}: ${titled(g.title, 0)}`, he: `${W.guide[1]}: ${titled(g.title, 1)}` }, crumb: words(g.title), data: { g } satisfies GuidePage }];
      return g.chapters.map((ch) => ({
        path: path.replace(':chapter', String(ch.n)), vars: { guide: g.slug, chapter: String(ch.n) }, crumb: chapterN(ch.n), data: { g, ch } satisfies GuidePage,
        title: { en: `${titled(ch.title, 0)} (${titled(g.title, 0)}, ${ch.n})`, he: `${titled(ch.title, 1)} (${titled(g.title, 1)}, ${hebNum(ch.n)})` },
      }));
    });
  },
  render(page, route, ctx) {
    const d = page.data as GuidePage | undefined;
    const body = !d
      ? `${pageHead(ctx, w(W.guides))}<ul class="gd-list">${guides(ctx).map((g) => `<li><a href="${esc(guidePath(g))}"><strong>${words(g.title)}</strong></a> <span class="gd-sum">${words(g.line)}</span></li>`).join('')}</ul>`
      : d.ch ? chapter(ctx, d.g, d.ch) : route.path.endsWith('/print/') ? whole(ctx, d.g) : front(ctx, d.g);
    return `${style}<div class="gd${d?.ch && long(d.g) ? ' gd-big' : ''}">${body}</div>`;
  },
};
export default guide;
