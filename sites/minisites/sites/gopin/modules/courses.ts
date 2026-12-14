/**
 * The course catalogue: `/yi/` and `/he/` (one track, params `{lang}`) and `/courses/` (both).
 * Each course in reading order (`Series.series_ord`) with its span (`start_section` …
 * `end_section`), classes, parts, hours and local progress; the row of a course links to its
 * page (`site:course`). Courses are series folded with their mirror (lib.ts `courses`).
 * params: lang?: "yi" | "he"; intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byClass, closedGroups, courseOrder, courseHref, courseName, courses, groupHtml, hoursOf, langChip, LANGS, params, SEP, spanHtml, type Course, type Lang } from './lib';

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

const TRACK: Record<Lang, Bilingual> = { yi: { en: 'In Yiddish', he: 'באידיש' }, he: { en: 'In Hebrew', he: 'בלשון הקודש' } };

const mod: ModuleDef = {
  name: 'site:courses',
  pages(route) {
    const l = params(route)['lang'] as Lang | undefined;
    return [{ path: route.path, vars: {}, title: route.title ?? (l ? TRACK[l] : { en: 'Courses', he: 'קורסים' }) }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const l = p['lang'] as Lang | undefined;
    const all = courses(ctx);
    const intro = p['intro'] ? `<p class="gp-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    if (l) {
      const list = all.filter((c) => c.lang === l);
      const rows = ctx.rows.filter((r) => r.l === l);
      const inCourse = new Set(list.flatMap((c) => c.rows.map((r) => r.id)));
      const looseRows = rows.filter((r) => !inCourse.has(r.id));
      const other = LANGS.find((x) => x !== l) as Lang;
      // The rows of this track in no course, listed here so the track's count is all on this page:
      // by sefer (the row's first work), then the year (a cal sid), then the rest (topics).
      const areas = new Map<string, RecordingDetail[]>();
      for (const r of looseRows) {
        const k = r.work[0] ?? (r.cal.length ? ':cal' : ':other');
        areas.set(k, [...(areas.get(k) ?? []), r]);
      }
      const rank = (k: string) => (k === ':cal' ? 1e7 : k === ':other' ? 2e7 : (ctx.subject(k)?.ord ?? 0));
      const areaKeys = [...areas.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
      const areaHead = (k: string) => (k === ':cal' ? ctx.b({ en: 'Through the year', he: 'מועדי השנה' }) : k === ':other' ? ctx.b({ en: 'Topics', he: 'עניינים' }) : ctx.subjectHtml(k));
      const looseLine = looseRows.length
        ? `<section class="gp-loose"><h2>${ctx.b({ en: 'Not in a course', he: 'שלא בקורס' })} <span class="ms-n">${ctx.statsHtml(looseRows)}</span></h2><p class="gp-note">${ctx.b({ en: `${num(looseRows.length)} of his ${num(rows.length)} recordings in this language are not in a course: holiday classes, concept classes and single lectures.`, he: `${num(looseRows.length)} מתוך ${num(rows.length)} ההקלטות בשפה זו אינן בקורס: שיעורים למועדים, שיעורים בעניינים והרצאות בודדות.` })}</p>${closedGroups(areaKeys.map((k) => { const rs = courseOrder(ctx, areas.get(k) as RecordingDetail[]); return { id: `loose-${l}-${ctx.subject(k)?.i ?? (k === ':cal' ? 'cal' : 'other')}`, label: areaHead(k), count: rs.length, hours: hoursOf(rs), body: ctx.list(rs, { cls: 'ms-list-c' }) }; }))}</section>`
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
