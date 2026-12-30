/**
 * english: shared helpers for the site's own modules (english.md).
 * - the hand-made data files next to site.json (start-here.json, glossary.json; both "draft, for
 *   owner review"),
 * - the "what each teacher teaches" categories,
 * - narrowed contexts (a module rendered over a subset of the site's rows),
 * - glossary pop-ups (the HTML `popover` attribute: no script needed).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { bySpeaker, hebYear, sortInClass } from '../../../framework/modules/util';

const SITE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

function json<T>(name: string): T {
  return JSON.parse(readFileSync(join(SITE_DIR, name), 'utf8')) as T;
}

export interface Link { href: string; label: Bilingual }
export interface PathPart { title: Bilingual; ids: string[] }
export interface StartPath { slug: string; title: Bilingual; teacher: Bilingual; blurb: Bilingual; pace: Bilingual; parts: PathPart[]; next?: Link[] }
export interface Term { id: string; en: string; he: string; def: string }

export const startPaths = (): StartPath[] => json<{ paths: StartPath[] }>('start-here.json').paths;
export const glossary = (): Term[] => json<{ terms: Term[] }>('glossary.json').terms;

/** A path's rows in order; throws when an id is not in the site's selection. */
export function pathRows(ctx: SiteCtx, p: StartPath): { title: Bilingual; rows: RecordingDetail[] }[] {
  const byId = ctx.cache('english:byId', () => new Map(ctx.rows.map((r) => [r.id, r])));
  return p.parts.map((part) => ({
    title: part.title,
    rows: part.ids.map((id) => {
      const r = byId.get(id);
      if (!r) throw new Error(`english start-here.json: path ${p.slug}: recording ${id} is not in the site's selection`);
      return r;
    }),
  }));
}

/** Rows that live on sibling sites with their own English pages (rambam, yomi). */
export const ELSEWHERE = {
  rambam: { any: [{ has: ['work', 'work:rambam*'] }, { has: ['work', 'work:sefer_hamitzvos'] }] },
  dailyTanya: { has: ['work', 'work:tanya/daily'] },
};
export const NOT_ELSEWHERE = { not: { any: [ELSEWHERE.rambam, ELSEWHERE.dailyTanya] } };

/** Plain-English categories for "what each teacher teaches" (first match wins for nothing: a row can count in several). */
export const CATEGORIES: { key: string; label: Bilingual; where: unknown }[] = [
  { key: 'tanya', label: { en: 'Tanya', he: 'תניא' }, where: { all: [{ has: ['work', 'work:tanya*'] }, { not: ELSEWHERE.dailyTanya }] } },
  { key: 'daily-tanya', label: { en: 'Daily Tanya', he: 'תניא יומי' }, where: ELSEWHERE.dailyTanya },
  { key: 'rambam', label: { en: 'Rambam', he: 'רמב״ם' }, where: { has: ['work', 'work:rambam*'] } },
  { key: 'mitzvos', label: { en: 'Sefer HaMitzvos', he: 'ספר המצוות' }, where: { has: ['work', 'work:sefer_hamitzvos'] } },
  { key: 'rebbe', label: { en: "The Rebbe's maamarim and sichos", he: 'מאמרי ושיחות הרבי' }, where: { any: [{ has: ['work', 'work:toras_menachem'] }, { has: ['work', 'work:sefer_hamaamarim_melukat'] }, { has: ['work', 'work:likkutei_sichos'] }, { has: ['work', 'work:sefer_hamaamarim_rebbe'] }, { has: ['work', 'work:kuntresim*'] }, { has: ['work', 'work:hadranim'] }] } },
  { key: 'rashab', label: { en: "The Rebbe Rashab's maamarim", he: 'מאמרי הרבי הרש״ב' }, where: { any: [{ has: ['work', 'work:hemshech_samach_vav'] }, { has: ['work', 'work:kuntres_heichaltzu'] }, { has: ['work', 'work:kuntres_umaayan'] }] } },
  { key: 'avos', label: { en: 'Pirkei Avos', he: 'פרקי אבות' }, where: { has: ['work', 'work:pirkei_avos'] } },
  { key: 'stories', label: { en: 'Stories', he: 'סיפורים' }, where: { has: ['genre', 'genre:story'] } },
  { key: 'parsha', label: { en: 'The weekly parsha', he: 'פרשת השבוע' }, where: { has: ['parsha', 'parsha:*'] } },
  { key: 'moshiach', label: { en: 'Moshiach', he: 'משיח' }, where: { has: ['topics', 'topic:geula_moshiach'] } },
  { key: 'chinuch', label: { en: 'Raising children', he: 'חינוך' }, where: { has: ['topics', 'topic:chinuch'] } },
  { key: 'women', label: { en: 'For women', he: 'לנשים' }, where: { has: ['topics', 'topic:women'] } },
  { key: 'farbrengens', label: { en: 'Farbrengens', he: 'התוועדויות' }, where: { has: ['genre', 'genre:farbrengen'] } },
  { key: 'halacha', label: { en: 'Halacha', he: 'הלכה' }, where: { has: ['topics', 'topic:halacha'] } },
  { key: 'maamarim', label: { en: 'Maamarim', he: 'מאמרים' }, where: { has: ['genre', 'genre:maamar'] } },
  { key: 'yomtov', label: { en: 'Yomim Tovim', he: 'מועדים' }, where: { occasion: '*' } },
];

/** A row's extra label: the year the class was given, where a source states one. */
export function yearX(r: RecordingDetail): [string, string] | null {
  const y = r.class_date?.taught_year;
  return y ? [String(y), hebYear(y)] : null;
}

/** Rows by teacher, most classes first; the teachers of one class together, then the unnamed. */
export function byTeacher(ctx: SiteCtx, rows: RecordingDetail[]): { key: string; title: string; rows: RecordingDetail[] }[] {
  const all = bySpeaker(rows);
  const one = all.filter(([id, rs]) => id !== null && rs.length === 1);
  const fold = one.length > 2;
  const out = all.filter(([id, rs]) => id !== null && !(fold && rs.length === 1)).map(([id, rs]) => ({ key: String(id), title: ctx.speakerHtml(id), rows: sortInClass(rs) }));
  if (fold) out.push({ key: 'one', title: ctx.b({ en: 'One class each', he: 'שיעור אחד לכל אחד' }), rows: one.flatMap(([, rs]) => rs) });
  const none = all.find(([id]) => id === null);
  if (none) out.push({ key: 'none', title: ctx.b({ en: 'Teacher not named', he: 'שם מגיד השיעור לא צוין' }), rows: sortInClass(none[1]) });
  return out;
}

/** The categories a set of rows falls in, most rows first. */
export function teaches(ctx: SiteCtx, rows: RecordingDetail[], max = 3): { label: Bilingual; n: number }[] {
  const out: { label: Bilingual; n: number; key: string }[] = [];
  for (const c of CATEGORIES) {
    const n = ctx.filter(rows, c.where).length;
    if (n > 0) out.push({ label: c.label, n, key: c.key });
  }
  // "Maamarim" only when nothing more specific explains them.
  const specific = out.filter((x) => x.key !== 'maamarim');
  const list = specific.length ? specific : out;
  return list.sort((a, b) => b.n - a.n).slice(0, max);
}

/**
 * The same context over another set of rows: framework modules filter `ctx.rows`, so a shelf or
 * a queue over a subset that the select DSL can't say (a duration limit, a custom order) is the
 * framework module run on this. Memoised by key so pages() and render() see the same rows.
 */
export function narrowCtx(ctx: SiteCtx, key: string, rows: () => RecordingDetail[]): SiteCtx {
  return ctx.cache(`english:narrow:${key}`, () => Object.create(ctx, { rows: { value: rows(), enumerable: true } }) as SiteCtx);
}

/** A term with a pop-up definition (click or Enter; Esc or a click outside closes it). */
export function term(ctx: SiteCtx, id: string, label?: string): string {
  const t = glossary().find((x) => x.id === id);
  if (!t) throw new Error(`english: glossary term "${id}" not in glossary.json`);
  const pid = `gl-${id}`;
  const gl = ctx.base + '/glossary/';
  return `<button type="button" class="gl-term" popovertarget="${pid}">${esc(label ?? t.en.replace(/ \(.*\)$/, ''))}</button><span id="${pid}" popover class="gl-pop" role="note"><span class="gl-pop-h"><dfn lang="en">${esc(t.en)}</dfn> <span lang="he" dir="rtl">${esc(t.he)}</span></span><span class="gl-pop-d" lang="en" dir="ltr">${esc(t.def)}</span><a class="gl-pop-more" href="${esc(gl)}#${esc(id)}"><span class="ui-en">All the words</span><span class="ui-he" lang="he" dir="rtl">כל המונחים</span> →</a></span>`;
}

/** "More in English on …" links under a list. */
export function moreLinks(ctx: SiteCtx, links: Link[] | undefined, head: Bilingual = { en: 'More in English', he: 'עוד באנגלית' }): string {
  if (!links?.length) return '';
  const items = links.map((l) => `<li><a href="${esc(l.href.startsWith('/') ? l.href : ctx.base + '/' + l.href)}">${ctx.b(l.label)} <span aria-hidden="true">→</span></a></li>`).join('');
  return `<aside class="more-in"><h2>${ctx.b(head)}</h2><ul>${items}</ul></aside>`;
}

/**
 * Page 1 of a paged list says why it is paged (AGENTS.md): the framework list a page wraps may
 * not, so a note goes in front of the pager when it is missing.
 */
export function withPagedWhy(html: string, path: string): string {
  if (/\/page\/\d+\/$/.test(path) || !html.includes('class="ms-pager"') || html.includes('data-paged-why')) return html;
  const note = '<p class="ms-note" data-paged-why><span class="ui-en">200 classes a page, in order: nothing in the data splits this list further yet.</span><span class="ui-he" lang="he" dir="rtl">200 שיעורים בעמוד, לפי הסדר: אין עדיין בנתונים חלוקה דקה יותר לרשימה זו.</span></p>';
  return html.replace('<nav class="ms-pager"', `${note}<nav class="ms-pager"`);
}
