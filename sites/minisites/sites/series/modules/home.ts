/**
 * series' home (docs/minisites/series.md "Replan 2026-12" §3, its doors in order): the "continue"
 * row (courses this browser has started, filled from the shared heard set); the catalogue of
 * entries of 20 h or more with filters (language and length as no-script radio filters), grouped
 * by sefer as closed groups under an index, each group a table linking to that sefer's comparison
 * page; the yearly cycles; the teachers; the shorter entries (10–20 h), by sefer in closed groups;
 * what counts as a course (linking /how/). An entry is a course, or a cycle of a teacher's yearly
 * passes through one work (lib.ts entries).
 * params: { seferim?: 12, teachers?: 12 } — how many sefer / teacher links to show.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hours } from '../../../framework/shared/format';
import { allCycles, courseHref, cycleYears, indexShard, longCourses, longEntries, numP, params, scriptTag, seferHref, shortEntries, speakerLink, teacherHref, t2, T, yearHtml, type Course } from './lib';
import { courseTable, lenKey, tableNote, totals } from './table';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { scopeLabel } from '../../_lib/headline';

function radios(name: string, legend: string, opts: [string, string, number][]): string {
  const items = opts.map(([v, label, n], i) => `<input type="radio" name="${name}" id="${name}-${v || 'all'}" value="${v}"${i === 0 ? ' checked' : ''}><label for="${name}-${v || 'all'}">${label}${n >= 0 ? ` <span class="ms-n num">${num(n)}</span>` : ''}</label>`).join('');
  return `<fieldset class="sr-filter"><legend>${legend}</legend>${items}</fieldset>`;
}

/** Decorative transit map: six coloured lines with stations, drawn from the theme's tokens. */
function heroArt(): string {
  const lines = [1, 2, 3, 4, 5, 6].map((i) => {
    const y = 14 + i * 14;
    const x0 = 10 + ((i * 37) % 60);
    const stops = [0, 1, 2, 3, 4, 5, 6].map((k) => `<circle cx="${x0 + 30 + k * 34}" cy="${y}" r="4.5" class="${k < 7 - i ? 'on' : ''}"/>`).join('');
    return `<g style="--l: var(--ms-line-${i})"><path d="M${x0} ${y} H ${x0 + 260}"/>${stops}</g>`;
  });
  return `<svg class="sr-art" viewBox="0 0 360 110" aria-hidden="true" focusable="false">${lines.join('')}</svg>`;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name, data: null }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const long = longEntries(ctx);
    const short = shortEntries(ctx);
    // The hero counts courses (each yearly pass on its own), the catalogue lists entries (a cycle is one).
    const hero = `<header class="sr-hero"><div><h1>${ctx.b(ctx.site.name)}</h1><p class="sr-tagline">${ctx.b(ctx.site.tagline)}</p><p class="sr-totals">${scopeLabel(ctx)}${totals(ctx, longCourses(ctx))}</p></div>${heroArt()}</header>`;
    const howP = ctx.href('site:how');
    const cont = `<section class="sr-continue" data-sr-continue="${esc(indexShard(ctx))}" hidden><h2>${ctx.b({ en: 'Continue your courses', he: 'המשיכו את הקורסים שלכם' })}</h2><ol class="sr-cont-list"></ol>${howP ? `<p class="sr-q"><a href="${esc(howP)}">${ctx.b({ en: 'Progress is kept in this browser only. Back it up', he: 'ההתקדמות נשמרת בדפדפן זה בלבד. גבו אותה' })}</a></p>` : ''}</section>`;
    // Filters: language and length, counted over the 20 h courses.
    const count = (f: (c: Course) => boolean) => long.filter(f).length;
    const lang = radios('sr-l', t2(T.language), [
      ['', ctx.t('all'), long.length],
      ['he', ctx.t('he'), count((c) => c.l === 'he')],
      ['yi', ctx.t('yi'), count((c) => c.l === 'yi')],
      ['en', ctx.t('en'), count((c) => c.l === 'en')],
    ].filter((x) => x[2] !== 0) as [string, string, number][]);
    const len = radios('sr-len', t2(T.length), [
      ['', ctx.t('all'), long.length],
      ['s', ctx.b({ en: '20–50 h', he: '20–50 שעות' }), count((c) => lenKey(c) === 's')],
      ['m', ctx.b({ en: '50–100 h', he: '50–100 שעות' }), count((c) => lenKey(c) === 'm')],
      ['l', ctx.b({ en: '100 h +', he: '100 שעות ומעלה' }), count((c) => lenKey(c) === 'l')],
    ].filter((x) => x[2] !== 0) as [string, string, number][]);
    const tally = (key: (c: Course) => string | null) => {
      const m = new Map<string, number>();
      for (const c of long) {
        const k = key(c);
        if (k !== null) m.set(k, (m.get(k) ?? 0) + 1);
      }
      return [...m].sort((a, b) => b[1] - a[1]);
    };
    const seferim = tally((c) => c.work).slice(0, numP(p, 'seferim', 12))
      .map(([w, n]) => `<li><a class="ms-chip" href="${esc(seferHref(ctx, w) ?? '#')}">${ctx.subjectHtml(w)} <span class="ms-n num">${num(n)}</span></a></li>`).join('');
    const teachers = tally((c) => (c.speaker !== null ? String(c.speaker) : null)).slice(0, numP(p, 'teachers', 12))
      .map(([s, n]) => `<li><a class="ms-chip" href="${esc(teacherHref(ctx, Number(s)) ?? '#')}">${ctx.speakerHtml(Number(s))} <span class="ms-n num">${num(n)}</span></a></li>`).join('');
    const allS = ctx.href('site:shelf', (q) => q['by'] === 'work');
    const allT = ctx.href('site:shelf', (q) => q['by'] === 'speaker');
    void seferim;
    const chips = `<div class="sr-chiprow"><span class="sr-chiprow-k">${t2(T.teacher)}</span><ul class="sr-chips">${teachers}${allT ? `<li><a class="sr-more" href="${esc(allT)}">${ctx.b({ en: 'all', he: 'הכל' })}</a></li>` : ''}</ul></div>`;
    // The catalogue by sefer, most courses first; courses on no sefer last.
    const works = new Map<string | null, Course[]>();
    for (const c of long) works.set(c.work, [...(works.get(c.work) ?? []), c]);
    const secs: Sec[] = [...works].sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0) || b[1].length - a[1].length).map(([w, cs]) => {
      const href = w ? seferHref(ctx, w) : null;
      return {
        id: secId('g-', w ? w.replace(/^work:/, '') : 'other'), label: w ? ctx.subjectHtml(w) : ctx.t('other'), count: cs.length,
        ...(href ? { links: `<a href="${esc(href)}">${ctx.b({ en: 'Compare them on their own page', he: 'השוו ביניהם בעמוד משלהם' })}</a>` } : {}),
        body: courseTable(ctx, cs, { note: false }),
      };
    });
    const bySefer = sections(ctx, secs, { index: 'list' }) + (allS ? `<p class="sr-q"><a href="${esc(allS)}">${ctx.b({ en: 'All seferim, with the shorter courses', he: 'כל הספרים, עם הקורסים הקצרים' })}</a></p>` : '');
    // The filter pairs that match no course: theme.css shows the note for them (no script).
    const none = ['he', 'yi', 'en'].flatMap((l) => ['s', 'm', 'l'].map((n) => `${l}-${n}`)).filter((k) => !long.some((c) => `${c.l}-${lenKey(c)}` === k));
    const empty = `<p class="sr-none" data-e="${none.join(' ')}">${ctx.b({ en: 'No course matches both filters.', he: 'אין קורס שמתאים לשני המסננים.' })}</p>`;
    const catNote = `<p class="sr-q">${ctx.b({ en: `${num(long.length)} entries: a teacher's yearly passes through one sefer are one entry, a yearly cycle.`, he: `${num(long.length)} רשומות: המחזורים השנתיים של מגיד שיעור על ספר אחד הם רשומה אחת, מחזור שנתי.` })}</p>`;
    const cat = `<section class="sr-cat" aria-labelledby="sr-cat-h"><h2 id="sr-cat-h">${ctx.b({ en: 'The catalogue: courses of 20 hours or more', he: 'הקטלוג: קורסים של 20 שעות ומעלה' })}</h2>${catNote}<div class="sr-filters">${lang}${len}</div>${bySefer}${tableNote(ctx)}${empty}</section>`;
    // Yearly cycles: each with its years, passes and hours, linking to its page.
    const cycles = allCycles(ctx);
    const cyc = cycles.length
      ? `<section class="sr-cycles" aria-labelledby="sr-cyc-h"><h2 id="sr-cyc-h">${ctx.b({ en: 'Yearly cycles', he: 'מחזורים שנתיים' })} <span class="ms-n num">${num(cycles.length)}</span></h2><p class="sr-q">${ctx.b({ en: 'A teacher who taught a sefer through once a year: each year is a course of its own.', he: 'מגיד שיעור שלימד ספר פעם בשנה: כל שנה היא קורס בפני עצמו.' })}</p><ul class="sr-idx">${cycles.map((y) => {
        const [a, z] = cycleYears(y);
        return `<li style="--line: var(--ms-line-${y.line})"><a href="${esc(courseHref(ctx, y.id) ?? '#')}">${y.work ? ctx.subjectHtml(y.work) : ''}</a> <span class="sr-idx-m">${speakerLink(ctx, y.speaker)} <span class="ms-sep" aria-hidden="true">·</span> <span class="num">${num(y.passes.length)}</span> ${ctx.b({ en: 'passes', he: 'מחזורים' })}, ${yearHtml(a)}–${yearHtml(z)} <span class="ms-sep" aria-hidden="true">·</span> <span class="num">${num(hours(y.seconds))}</span> ${ctx.t('hours')}</span></li>`;
      }).join('')}</ul></section>`
      : '';
    const teach = `<section class="sr-teachers" aria-labelledby="sr-t-h"><h2 id="sr-t-h">${ctx.b({ en: 'Teachers', he: 'מגידי שיעור' })}</h2>${chips}</section>`;
    // The shorter entries by sefer, closed groups under an index (was one long table).
    const sworks = new Map<string | null, Course[]>();
    for (const c of short) sworks.set(c.work, [...(sworks.get(c.work) ?? []), c]);
    // A sefer with one shorter course is no group of its own: three or more of them share one, before "other".
    const lone = [...sworks].filter(([w, cs]) => w !== null && cs.length === 1);
    const gather = lone.length >= 3;
    const ssecs: Sec[] = [...sworks].filter(([w]) => !gather || !lone.some(([k]) => k === w)).sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0) || b[1].length - a[1].length).map(([w, cs]) => {
      const href = w ? seferHref(ctx, w) : null;
      return {
        id: secId('s-', w ? w.replace(/^work:/, '') : 'other'), label: w ? ctx.subjectHtml(w) : ctx.t('other'), count: cs.length,
        ...(href ? { links: `<a href="${esc(href)}">${ctx.b({ en: 'Compare them on their own page', he: 'השוו ביניהם בעמוד משלהם' })}</a>` } : {}),
        body: courseTable(ctx, cs, { note: false }),
      };
    });
    if (gather) {
      const cs = lone.flatMap(([, x]) => x);
      const at = sworks.has(null) ? ssecs.length - 1 : ssecs.length;
      ssecs.splice(at, 0, { id: 's-one', label: ctx.b({ en: 'Sefarim with one course', he: 'ספרים עם קורס אחד' }), count: cs.length, body: courseTable(ctx, cs, { note: false }) });
    }
    const shorter = short.length
      ? `<section class="sr-shorter-s" aria-labelledby="sr-sh-h"><h2 id="sr-sh-h">${ctx.b({ en: 'Shorter courses (10–20 hours), by sefer', he: 'קורסים קצרים יותר (10–20 שעות), לפי ספר' })} <span class="ms-n num">${num(short.length)}</span></h2>${sections(ctx, ssecs, { index: 'list', closed: true })}</section>`
      : '';
    const how = ctx.href('site:how');
    const what = how ? `<section class="sr-what" aria-labelledby="sr-what-h"><h2 id="sr-what-h">${ctx.b({ en: 'What counts as a course', he: 'מה נחשב קורס' })}</h2><p>${ctx.b({ en: 'A course is one teacher’s run through a text, in order: a series of Heichal Menachem or Otzer HaChassidus, a chasidut.net series the data marks as a course, or one year’s pass through a sefer. Halacha subjects, farbrengens, single chapters across years and collections are not courses; they are on other sites.', he: 'קורס הוא לימוד רציף של מגיד שיעור אחד על טקסט, לפי הסדר: סדרה של היכל מנחם או אוצר החסידות, סדרה של chasidut.net שהנתונים מסמנים כקורס, או מחזור של שנה אחת על ספר. נושאי הלכה, התוועדויות, פרק אחד לאורך שנים ואוספים אינם קורסים; הם באתרים אחרים.' })} <a href="${esc(how)}#course">${ctx.b({ en: 'More, with the counts', he: 'עוד, עם המספרים' })}</a></p></section>` : '';
    return `${hero}${cont}${cat}${cyc}${teach}${shorter}${what}${scriptTag(ctx)}`;
  },
};
export default home;
