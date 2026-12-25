/**
 * The course catalogue: `/yi/` and `/he/` (one track, params `{lang}`) and `/courses/` (both).
 * Each course in reading order (`Series.series_ord`) with its span (`start_section` …
 * `end_section`), classes, parts, hours and local progress; the row of a course links to its
 * page (`site:course`). Courses are series folded with their mirror (lib.ts `courses`).
 * `/yi/:area/` and `/he/:area/`: a track's rows in no course, an area a page (a sefer, the year, the
 * topics); the track page links to them with their counts. All on the track page ran past its size
 * once the audio pass gave the Mayonei Yisroel classes their language (2026-12-25: 900 KB).
 * params: lang?: "yi" | "he"; intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { placed } from './samachvav';
import { byClass, isFarbrengen, runLabel, runs, runsHtml, seriesOrder, yearsSpan, courseOrder, courseHref, courseName, courses, groupHtml, farbIndex, hoursOf, langChip, LANGS, params, SEP, spanHtml, type Course, type Lang } from './lib';

export function progressHtml(ctx: SiteCtx, key: string, ids: string[]): string {
  const url = ctx.shard(`ids-${key}`, ids);
  return `<div class="gp-pr" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(url)}"><progress max="${ids.length}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(ids.length)} ${ctx.t('heard')}</span></div></div>`;
}

export function courseCard(ctx: SiteCtx, c: Course): string {
  const k = byClass(ctx, c.rows).length;
  const span = spanHtml(ctx, c.series);
  const meta = [
    `${num(k)} ${k === 1 ? ctx.b({ en: 'class', he: 'שיעור' }) : ctx.b({ en: 'classes', he: 'שיעורים' })}`,
    `${num(c.rows.length)} ${ctx.b({ en: 'parts', he: 'חלקים' })}`,
    `${num(hoursOf(c.rows))} ${ctx.t('hours')}`,
  ].join(SEP);
  return `<li class="gp-course" data-l="${c.lang ?? ''}"><a href="${esc(courseHref(ctx, c))}"><span class="gp-big" aria-hidden="true">${num(Math.round(hoursOf(c.rows)))}<span class="gp-big-u">${bi('h', 'ש׳')}</span></span><span class="gp-course-t">${courseName(ctx, c)}${span ? ` <span class="gp-span">${span}</span>` : ''}</span><span class="gp-course-m">${langChip(ctx, c.lang)} ${meta}</span></a>${progressHtml(ctx, c.id, c.rows.map((r) => r.id))}</li>`;
}

/** A run of this many courses on one sefer, or more, is one closed group (its sefer named). */
const FOLD_RUN = 3;

/**
 * The course cards in order. Consecutive courses on one sefer (`Course.work`, from the series),
 * FOLD_RUN or more of them, fold into one closed group named after the sefer: the hm_class
 * series of pipeline d1-12 made each maamar of Hemshech Samach Vov a course of its own (11 in
 * Yiddish), and a card each ran the page to 2,900 px.
 */
export function courseBoard(ctx: SiteCtx, list: Course[]): string {
  const runs: Course[][] = [];
  for (const c of list) {
    const last = runs[runs.length - 1];
    if (last && c.work && last[0]!.work === c.work) last.push(c);
    else runs.push([c]);
  }
  const ol = (cs: Course[]) => `<ol class="gp-courses">${cs.map((c) => courseCard(ctx, c)).join('')}</ol>`;
  let flat: Course[] = [];
  let out = '';
  for (const run of runs) {
    if (run.length < FOLD_RUN) {
      flat.push(...run);
      continue;
    }
    if (flat.length) out += ol(flat);
    flat = [];
    const rows = run.flatMap((c) => c.rows);
    const title = `${ctx.subjectHtml(run[0]!.work as string)} <span class="ms-n">${num(run.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}</span>`;
    out += groupHtml(title, ol(run), { id: `w-${run[0]!.lang ?? 'x'}-${run[0]!.id}`, count: rows.length, hours: hoursOf(rows), level: 3, open: false });
  }
  return out + (flat.length ? ol(flat) : '');
}

/** params.outline: the loose rows of this hemshech's work are an outline by maamar, linking to the hemshech's pages. */
interface Outline { work: string; hemshech: string; route: string }

/**
 * A loose area on a hemshech the site has pages for: per run (lib.ts `runs`), the maamarim its rows are on
 * (`hemshech.maamar`, in the hemshech's order), each with its parts and hours and the years they state,
 * linking to the maamar's page at this run's place in this track's column (`#r-<l>-<run>`); rows on no
 * maamar listed. Keeps the track page within its size (its 85 chasidut.net Samach-Vav classes).
 */
function outlineHtml(ctx: SiteCtx, rows: RecordingDetail[], l: Lang, o: Outline): string {
  const pl = placed(ctx, o.hemshech);
  if (!pl) return runsHtml(ctx, rows, { flat: true });
  const at = new Map<string, number>();
  pl.by.forEach((rs, i) => rs.forEach((r) => at.set(r.id, i)));
  const rs = runs(ctx, rows);
  return rs.map((run) => {
    const on = run.rows.filter((r) => at.has(r.id));
    const off = run.rows.filter((r) => !at.has(r.id));
    const by = new Map<number, RecordingDetail[]>();
    for (const r of on) by.set(at.get(r.id) as number, [...(by.get(at.get(r.id) as number) ?? []), r]);
    const items = [...by.keys()].sort((a, b) => a - b).map((i) => {
      const m = pl.h.maamarim[i]!;
      const x = by.get(i) as RecordingDetail[];
      const ys = yearsSpan(x);
      return `<li><a href="${esc(`${ctx.base}${o.route}${encodeURIComponent(m.key)}/#r-${l}-${run.key}`)}"><span class="gp-no">${i + 1}</span> <span lang="he" dir="rtl">${esc(m.he)}</span></a> <span class="ms-n">${num(x.length)} ${x.length === 1 ? ctx.b({ en: 'part', he: 'חלק' }) : ctx.b({ en: 'parts', he: 'חלקים' })}${SEP}${num(hoursOf(x))} ${ctx.t('hours')}${ys ? `${SEP}${ys}` : ''}</span></li>`;
    }).join('');
    const rest = off.length ? `<p class="gp-note">${ctx.b({ en: 'Not placed at one maamar:', he: 'שלא שויכו למאמר אחד:' })}</p>${ctx.list(run.series ? seriesOrder(off) : off, { cls: 'ms-list-c' })}` : '';
    return groupHtml(runLabel(ctx, run), `${items ? `<ol class="gp-mlist">${items}</ol>` : ''}${rest}`, { count: run.rows.length, hours: hoursOf(run.rows), level: 3 });
  }).join('');
}

const TRACK: Record<Lang, Bilingual> = { yi: { en: 'In Yiddish', he: 'באידיש' }, he: { en: 'In Hebrew', he: 'בלשון הקודש' } };

/** A track's rows in no course, by area: the row's first work, else farbrengens, the year (a `cal` sid), the rest (topics). */
interface Area { key: string; slug: string; label: string; rows: RecordingDetail[] }

function areasOf(ctx: SiteCtx, l: Lang): Area[] {
  return ctx.cache(`gp:areas:${l}`, () => {
    const inCourse = new Set(courses(ctx).filter((c) => c.lang === l).flatMap((c) => c.rows.map((r) => r.id)));
    const by = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) {
      if (r.l !== l || inCourse.has(r.id)) continue;
      const k = r.work[0] ?? (isFarbrengen(r) ? ':farb' : r.cal.length ? ':cal' : ':other');
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const rank = (k: string) => (k === ':farb' ? 5e6 : k === ':cal' ? 1e7 : k === ':other' ? 2e7 : (ctx.subject(k)?.ord ?? 0));
    const name = (k: string) => (k === ':farb' ? ctx.b({ en: 'Farbrengens', he: 'התוועדויות' }) : k === ':cal' ? ctx.b({ en: 'Through the year', he: 'מועדי השנה' }) : k === ':other' ? ctx.b({ en: 'Topics', he: 'עניינים' }) : ctx.subjectHtml(k));
    const slug = (k: string) => (k === ':farb' ? 'farbrengens' : k === ':cal' ? 'year' : k === ':other' ? 'topics' : k.slice('work:'.length).replace(/[/_]/g, '-'));
    return [...by].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([key, rows]) => ({ key, slug: slug(key), label: name(key), rows: courseOrder(ctx, rows) }));
  });
}

const areaHref = (ctx: SiteCtx, l: Lang, a: Area): string => `${ctx.base}/${l}/${encodeURIComponent(a.slug)}/`;

/** An area's title for the document: its subject's names, or the fixed one. */
function areaTitle(ctx: SiteCtx, a: Area, l: Lang): Bilingual {
  const s = ctx.subject(a.key);
  const t: Bilingual = s ? { en: s.label_en ?? s.label_he ?? a.slug, he: s.label_he ?? s.label_en ?? a.slug }
    : a.key === ':farb' ? { en: 'Farbrengens', he: 'התוועדויות' } : a.key === ':cal' ? { en: 'Through the year', he: 'מועדי השנה' } : { en: 'Topics', he: 'עניינים' };
  return { en: `${t.en} (${l === 'yi' ? 'Yiddish' : 'Hebrew'})`, he: `${t.he} (${l === 'yi' ? 'אידיש' : 'לשון הקודש'})` };
}

/** An area's rows by run. Four or more series with one class here share a list: a group for each would hold one row. */
function areaRuns(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const ones = runs(ctx, rows).filter((x) => x.series && x.rows.length === 1).flatMap((x) => x.rows);
  if (ones.length < 4) return runsHtml(ctx, rows, { flat: true, idp: 'a-' });
  const out = new Set(ones.map((x) => x.id));
  const rest = rows.filter((x) => !out.has(x.id));
  const label = ctx.b({ en: 'Single classes from his series', he: 'שיעורים בודדים מתוך סדרות' });
  return `${rest.length ? runsHtml(ctx, rest, { flat: true, idp: 'a-' }) : ''}${groupHtml(label, ctx.list(ones, { cls: 'ms-list-c' }), { count: ones.length, hours: hoursOf(ones), level: 3 })}`;
}

function areaPage(ctx: SiteCtx, l: Lang, a: Area, outline: Outline | undefined): string {
  const all = areasOf(ctx, l);
  const i = all.indexOf(a);
  const nav = (x: Area | undefined) => (x ? { href: areaHref(ctx, l, x), label: x.label } : null);
  const body = a.key === outline?.work ? outlineHtml(ctx, a.rows, l, outline) : a.key === ':farb' ? farbIndex(ctx, a.rows) : areaRuns(ctx, a.rows);
  const note = `<p class="gp-note">${ctx.b({ en: 'Classes that are not in one of his courses.', he: 'שיעורים שאינם באחד הקורסים שלו.' })} <a href="${esc(`${ctx.base}/${l}/`)}">${ctx.b(TRACK[l])} →</a></p>`;
  return `<div class="gp-track" data-l="${l}">${pageHead(ctx, a.label, `${langChip(ctx, l)} ${ctx.statsHtml(a.rows)}`)}${note}${body}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}</div>`;
}

const mod: ModuleDef = {
  name: 'site:courses',
  pages(route, ctx) {
    const l = params(route)['lang'] as Lang | undefined;
    if (l && route.path.includes(':area')) return areasOf(ctx, l).map((a) => ({ path: route.path.replace(':area', encodeURIComponent(a.slug)), vars: { area: a.slug }, title: areaTitle(ctx, a, l), data: a.slug }));
    return [{ path: route.path, vars: {}, title: route.title ?? (l ? TRACK[l] : { en: 'Courses', he: 'קורסים' }) }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const l = p['lang'] as Lang | undefined;
    if (l && page.data) return areaPage(ctx, l, areasOf(ctx, l).find((a) => a.slug === page.data) as Area, p['outline'] as Outline | undefined);
    const all = courses(ctx);
    const intro = p['intro'] ? `<p class="gp-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    if (l) {
      const list = all.filter((c) => c.lang === l);
      const rows = ctx.rows.filter((r) => r.l === l);
      const areas = areasOf(ctx, l);
      const looseRows = areas.flatMap((a) => a.rows);
      const other = LANGS.find((x) => x !== l) as Lang;
      const lines = areas.map((a) => `<li><a href="${esc(areaHref(ctx, l, a))}">${a.label}</a> <span class="ms-n">${ctx.statsHtml(a.rows)}</span></li>`).join('');
      const looseLine = looseRows.length
        ? `<section class="gp-loose"><h2>${ctx.b({ en: 'Not in a course', he: 'שלא בקורס' })} <span class="ms-n">${ctx.statsHtml(looseRows)}</span></h2><p class="gp-note">${ctx.b({ en: `${num(looseRows.length)} of his ${num(rows.length)} recordings in this language are not in a course: holiday classes, farbrengens, concept classes, single lectures, and the chasidut.net series and @chassidus channel playlists, which are not yet divided into courses.`, he: `${num(looseRows.length)} מתוך ${num(rows.length)} ההקלטות בשפה זו אינן בקורס: שיעורים למועדים, התוועדויות, שיעורים בעניינים, הרצאות בודדות, והסדרות מאתר chasidut.net ומערוץ \u200e@chassidus, שעוד לא חולקו לקורסים.` })}</p><ul class="gp-farb-ix gp-areas">${lines}</ul></section>`
        : '';
      const sw = `<p class="gp-links"><a href="${esc(`${ctx.base}/${other}/`)}">${ctx.b(TRACK[other])} →</a></p>`;
      return `<div class="gp-track" data-l="${l}">${pageHead(ctx, ctx.b(page.title), `${langChip(ctx, l)} ${ctx.statsHtml(rows)}${SEP}${num(list.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}`)}${intro}${courseBoard(ctx, list)}${looseLine}${sw}</div>`;
    }
    const blocks = LANGS.map((x) => {
      const list = all.filter((c) => c.lang === x);
      const rows = list.flatMap((c) => c.rows);
      return `<section class="gp-track" data-l="${x}"><h2><a href="${esc(`${ctx.base}/${x}/`)}">${ctx.b(TRACK[x])}</a> <span class="ms-n">${num(list.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}${SEP}${num(hoursOf(rows))} ${ctx.t('hours')}</span></h2>${courseBoard(ctx, list)}</section>`;
    });
    const rows = all.flatMap((c) => c.rows);
    return `${pageHead(ctx, ctx.b(page.title), `${num(all.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}${SEP}${ctx.statsHtml([...new Map(rows.map((r) => [r.id, r])).values()])}`)}${intro}<div class="gp-tracks">${blocks.join('')}</div>`;
  },
};
export default mod;
