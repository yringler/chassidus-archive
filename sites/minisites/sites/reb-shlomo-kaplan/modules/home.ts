/**
 * reb-shlomo-kaplan's home (docs/minisites/reb-shlomo-kaplan.md "Pages"): who he is in one line and
 * the totals; a door per language (nobody listens across them); "start here", an editorial pick per
 * language held in site.json; the long courses; the sefarim; this week's parsha (the today box,
 * filled from the parsha page the Worker's /today leads to); the farbrengens; the parsha, the year and
 * the year taught.
 * params:
 *   start: {en: [{course, l, why}], yi: [...], he: [...]}   course = a course's URL key
 *   long_min?: 8                                  sessions a course needs to be a "long course"
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { todayBoxHtml } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseHref, courses, farbrengens, farbYear, LANG_T, langTags, loose, params, sessions, SEP, t2, talkCourses, talks, workHref, workHtml, works, yearSpan, type Course } from './lib';

/** The languages he teaches in, in the order of the doors. */
const LANGS = ['en', 'yi', 'he'] as const;

interface Pick { course: string; l: string; why?: Bilingual }

function door(ctx: SiteCtx, href: string, title: string, sub: string, n: string, cls = ''): string {
  return `<li><a class="ms-door${cls}" href="${esc(href)}"><span class="ms-door-t">${title}</span>${sub ? `<span class="ms-door-sub">${sub}</span>` : ''}<span class="ms-door-n">${n}</span></a></li>`;
}

function startHere(ctx: SiteCtx, picks: Pick[], all: Course[]): string {
  return picks.map((p, i) => {
    const c = all.find((x) => x.key === p.course);
    if (!c) throw new Error(`reb-shlomo-kaplan: start-here course ${p.course} does not exist`);
    const tr = c.tracks.find((t) => t.l === p.l) ?? null;
    const rows = c.tracks.filter((t) => t.l === p.l).flatMap((t) => t.rows);
    return `<li class="kp-start-i"><a href="${esc(courseHref(ctx, c, tr))}"><span class="kp-start-n" aria-hidden="true">${i + 1}</span><span class="kp-course-t">${ctx.b(c.label)}</span><span class="kp-course-m">${sessions(ctx, rows.length ? rows : c.rows)}</span>${p.why ? `<span class="kp-why">${ctx.b(p.why)}</span>` : ''}</a></li>`;
  }).join('');
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const all = courses(ctx);
    const out: string[] = [];
    const nCourses = all.filter((c) => !c.farbrengen).length;
    out.push(`<header class="ms-hero kp-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>
<p class="kp-total">${ctx.statsHtml(ctx.rows)}${SEP}${t2(`${num(nCourses)} courses`, `${num(nCourses)} קורסים`)}</p></header>`);

    // Language doors.
    const langs = LANGS.map((l) => {
      const rows = ctx.rows.filter((r) => r.l === l);
      const href = ctx.href('site:lang', (q) => q['l'] === l);
      if (!href || !rows.length) return '';
      // What that language holds, from the data: its sefarim by sessions, most first, then farbrengens.
      const ws = works(ctx).map((w) => ({ w, n: [...all.filter((c) => c.work === w.work).flatMap((c) => c.rows), ...(loose(ctx).get(w.work) ?? [])].filter((r) => r.l === l).length })).filter((x) => x.n).sort((a, b) => b.n - a.n);
      const farbN = all.filter((c) => c.farbrengen).flatMap((c) => c.rows).filter((r) => r.l === l).length;
      const sub = [...ws.slice(0, 4).map((x) => workHtml(ctx, x.w.work)), ...(farbN ? [t2('farbrengens', 'התוועדויות')] : [])].join(', ');
      return door(ctx, href, ctx.b(LANG_T[l]), sub, ctx.statsHtml(rows), ` kp-door-${l}`);
    }).join('');
    out.push(`<section class="kp-langs" aria-label="Languages"><p class="kp-label">${t2('Choose a language', 'בחרו שפה')}</p><nav class="ms-doors kp-langdoors"><ul>${langs}</ul></nav></section>`);

    // Start here.
    const start = (p['start'] ?? {}) as Record<string, Pick[]>;
    const cols = LANGS.filter((l) => start[l]?.length).map((l) =>
      `<div class="kp-start-col kp-col-${l}"><h3>${ctx.b(LANG_T[l])}</h3><ol class="kp-start">${startHere(ctx, start[l] as Pick[], all)}</ol></div>`).join('');
    if (cols) out.push(`<section class="kp-start-s" aria-labelledby="kp-start-h"><h2 id="kp-start-h">${t2('Start here', 'התחילו כאן')}</h2><div class="kp-start-cols">${cols}</div></section>`);

    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    // The long courses.
    const min = typeof p['long_min'] === 'number' ? p['long_min'] : 8;
    const long = all.filter((c) => !c.farbrengen && c.rows.length >= min).sort((a, b) => b.rows.length - a.rows.length || a.ord - b.ord);
    if (long.length) {
      const items = long.map((c) => `<li class="kp-course"><a href="${esc(courseHref(ctx, c))}"><span class="kp-big" aria-hidden="true">${num(c.rows.length)}</span><span class="kp-course-t">${ctx.b(c.label)}</span><span class="kp-course-m">${sessions(ctx, c.rows)} ${langTags(ctx, c.rows)}</span></a></li>`).join('');
      out.push(`<section class="kp-long" aria-labelledby="kp-long-h"><h2 id="kp-long-h">${t2(`The long courses: ${min} sessions or more`, `הקורסים הארוכים: ${min} שיעורים ומעלה`)}</h2><ol class="kp-courses">${items}</ol></section>`);
    }

    // Sefarim.
    const sef = works(ctx).map((w) => {
      const cs = all.filter((c) => c.work === w.work);
      const lo = loose(ctx).get(w.work) ?? [];
      const href = workHref(ctx, w.work);
      if ((!cs.length && !lo.length) || !href) return '';
      const rows = [...cs.flatMap((c) => c.rows), ...lo];
      const sub = cs.length
        ? t2(`${cs.length} ${cs.length === 1 ? 'course' : 'courses'}`, `${cs.length} ${cs.length === 1 ? 'קורס' : 'קורסים'}`)
        : t2('classes not yet in a course', 'שיעורים שעוד אינם בקורס');
      return door(ctx, href, workHtml(ctx, w.work), sub, ctx.statsHtml(rows));
    }).join('');
    const sefHref = ctx.href('site:sefarim', (q) => Array.isArray(q['works']));
    out.push(`<section class="kp-sefarim" aria-labelledby="kp-sef-h"><h2 id="kp-sef-h">${sefHref ? `<a href="${esc(sefHref)}">${t2('By sefer', 'לפי ספר')}</a>` : t2('By sefer', 'לפי ספר')}</h2><nav class="ms-doors kp-sefdoors"><ul>${sef}</ul></nav></section>`);

    // This week, and the year.
    const parshaHref = ctx.href('site:parsha');
    const yearHref = ctx.href('site:year', () => true);
    const onParsha = ctx.rows.filter((r) => r.parsha.length);
    const onDay = ctx.rows.filter((r) => r.cal.length);
    const farb = farbrengens(ctx);
    const farbHref = ctx.href('site:farbrengens');
    const fy = yearSpan([...new Set(farb.map(farbYear).filter((y): y is number => y !== null))].sort((a, b) => a - b));
    const taughtHref = ctx.href('site:taught');
    const dated = ctx.rows.filter((r) => typeof r.class_date?.taught_year === 'number');
    const nTalks = talks(ctx).length + talkCourses(ctx).length;
    out.push(`<section class="kp-week" aria-labelledby="kp-week-h"><h2 id="kp-week-h">${t2('This week and through the year', 'השבוע ובמשך השנה')}</h2>
${todayBoxHtml(ctx, { fallback: t2('This week’s parsha', 'פרשת השבוע') })}
<nav class="ms-doors kp-yeardoors"><ul>
${farbHref && farb.length ? door(ctx, farbHref, t2('Farbrengens', 'התוועדויות'), t2(`${farb.length} farbrengens${fy ? `, ${fy[0]}` : ''}, by occasion and year`, `${farb.length} התוועדויות${fy ? `, ${fy[1]}` : ''}, לפי מועד ושנה`), ctx.statsHtml(farb.flatMap((c) => c.rows))) : ''}
${parshaHref ? door(ctx, parshaHref, t2('By parsha', 'לפי פרשה'), t2('Torah Or, Likkutei Torah and Likkutei Sichos on each parsha', 'תורה אור, לקוטי תורה ולקוטי שיחות על כל פרשה'), ctx.statsHtml(onParsha)) : ''}
${yearHref ? door(ctx, yearHref, t2('Through the year', 'במשך השנה'), t2(`Month by month: ${nTalks} talks, farbrengens, and maamarim tied to a day`, `חודש בחודשו: ${nTalks} שיחות, התוועדויות, ומאמרים השייכים ליום`), ctx.statsHtml(onDay)) : ''}
${taughtHref && dated.length ? door(ctx, taughtHref, t2('By the year taught', 'לפי שנת הלימוד'), t2(`${num(dated.length)} of ${num(ctx.rows.length)} sessions carry their year`, `${num(dated.length)} מתוך ${num(ctx.rows.length)} שיעורים נושאים את שנתם`), ctx.statsHtml(dated)) : ''}
</ul></nav></section>`);
    return out.join('\n');
  },
};
export default home;
