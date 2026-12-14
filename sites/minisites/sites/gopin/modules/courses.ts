/**
 * The course catalogue: `/yi/` and `/he/` (one track, params `{lang}`) and `/courses/` (both).
 * Each course in reading order (`Series.series_ord`) with its span (`start_section` …
 * `end_section`), classes, parts, hours and local progress; the row of a course links to its
 * page (`site:course`). Courses are series folded with their mirror (lib.ts `courses`).
 * params: lang?: "yi" | "he"; intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byClass, courseHref, courseName, courses, hoursOf, langChip, LANGS, params, SEP, spanHtml, type Course, type Lang } from './lib';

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
  return `<li class="gp-course" data-l="${c.lang ?? ''}"><a href="${esc(courseHref(ctx, c))}"><span class="gp-big" aria-hidden="true">${num(Math.round(hoursOf(c.rows)))}</span><span class="gp-course-t">${courseName(ctx, c)}${span ? ` <span class="gp-span">${span}</span>` : ''}</span><span class="gp-course-m">${langChip(ctx, c.lang)} ${meta}</span></a>${progressHtml(ctx, c.id, c.rows.map((r) => r.id))}</li>`;
}

export function courseBoard(ctx: SiteCtx, list: Course[]): string {
  return `<ol class="gp-courses">${list.map((c) => courseCard(ctx, c)).join('')}</ol>`;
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
      const loose = rows.filter((r) => !inCourse.has(r.id)).length;
      const other = LANGS.find((x) => x !== l) as Lang;
      const looseLine = loose
        ? `<p class="gp-note">${ctx.b({ en: `${num(loose)} of his ${num(rows.length)} recordings in this language are not in a course: holiday classes, concept classes and single lectures. They are on the pages by sefer, `, he: `${num(loose)} מתוך ${num(rows.length)} ההקלטות בשפה זו אינן בקורס: שיעורים למועדים, שיעורים בעניינים והרצאות בודדות. הן בדפים לפי ספר, ` })}<a href="${esc(`${ctx.base}/moadim/`)}">${ctx.b({ en: 'through the year', he: 'במועדי השנה' })}</a> ${ctx.b({ en: 'and', he: 'וב' })}<a href="${esc(`${ctx.base}/inyanim/`)}">${ctx.b({ en: 'by topic', he: 'עניינים' })}</a>.</p>`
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
