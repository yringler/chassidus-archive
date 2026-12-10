/**
 * series' home: the "continue" row (courses this browser has started, filled from the shared
 * heard set), then the catalogue of courses of 20 h or more with filters (language and
 * length as no-script radio filters; teachers as links to their comparison pages), grouped by
 * sefer as closed groups under an index (DESIGN C1, C2: 74 rows do not fit two screens), each
 * group a table linking to that sefer's comparison page; then the shorter courses (10–20 h).
 * params: { seferim?: 12, teachers?: 12 } — how many sefer / teacher links to show.
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { indexShard, longCourses, numP, params, scriptTag, seferHref, shortCourses, teacherHref, t2, T, type Course } from './lib';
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
    const long = longCourses(ctx);
    const short = shortCourses(ctx);
    const hero = `<header class="sr-hero"><div><h1>${ctx.b(ctx.site.name)}</h1><p class="sr-tagline">${ctx.b(ctx.site.tagline)}</p><p class="sr-totals">${scopeLabel(ctx)}${totals(ctx, long)}</p></div>${heroArt()}</header>`;
    const how = ctx.href('site:how');
    const cont = `<section class="sr-continue" data-sr-continue="${esc(indexShard(ctx))}" hidden><h2>${ctx.b({ en: 'Continue your courses', he: 'המשיכו את הקורסים שלכם' })}</h2><ol class="sr-cont-list"></ol>${how ? `<p class="sr-q"><a href="${esc(how)}">${ctx.b({ en: 'Progress is kept in this browser only. Back it up', he: 'ההתקדמות נשמרת בדפדפן זה בלבד. גבו אותה' })}</a></p>` : ''}</section>`;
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
    const cat = `<section class="sr-cat" aria-labelledby="sr-cat-h"><h2 id="sr-cat-h">${ctx.b({ en: 'The catalogue: courses of 20 hours or more', he: 'הקטלוג: קורסים של 20 שעות ומעלה' })}</h2><div class="sr-filters">${lang}${len}</div>${chips}${bySefer}${tableNote(ctx)}${empty}</section>`;
    const shorter = short.length
      ? `<details class="sr-shorter"><summary><h2>${ctx.b({ en: 'Shorter courses (10–20 hours)', he: 'קורסים קצרים יותר (10–20 שעות)' })} <span class="ms-n num">${num(short.length)}</span></h2></summary>${courseTable(ctx, short)}</details>`
      : '';
    return `${hero}${cont}${cat}${shorter}${scriptTag(ctx)}`;
  },
};
export default home;
