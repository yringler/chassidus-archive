/**
 * series' comparison pages. `by: "work"` → `/sefer/:work/`: every course on one sefer in one
 * table (hours, classes, average class, language, gaps), the 20 h courses first and the
 * shorter ones below. `by: "speaker"` → `/teacher/:speaker/`: one teacher's courses; over 20
 * entries, by sefer in closed groups under an index. An entry is a course or a yearly cycle (one
 * row for a teacher's passes through one sefer, lib.ts entries).
 * Without the path var the route is the index of values (seferim or teachers) with counts.
 * params: by: "work" | "speaker".
 */
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { entries, params, scriptTag, seferHref, teacherHref, t2, T, workKey, type Course } from './lib';
import { courseTable, tableNote, totals } from './table';

/** A teacher with more entries than this gets them by sefer, in closed groups. */
const GROUPED = 20;

type By = 'work' | 'speaker';

function groups(ctx: SiteCtx, by: By): Map<string, Course[]> {
  return ctx.cache(`sr:groups:${by}`, () => {
    const m = new Map<string, Course[]>();
    for (const c of entries(ctx)) {
      const k = by === 'work' ? c.work : c.speaker !== null ? String(c.speaker) : null;
      if (k === null) continue;
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  });
}

function nameHtml(ctx: SiteCtx, by: By, k: string): string {
  return by === 'work' ? ctx.subjectHtml(k) : ctx.speakerHtml(Number(k));
}
function namePlain(ctx: SiteCtx, by: By, k: string): { en: string; he: string } {
  if (by === 'work') {
    const s = ctx.subject(k);
    return { en: s?.label_en ?? s?.label_he ?? k, he: s?.label_he ?? s?.label_en ?? k };
  }
  const s = ctx.model.speakers.get(Number(k));
  return { en: s?.name_en ?? s?.name_he ?? k, he: s?.name_he ?? s?.name_en ?? k };
}

function by(route: { params?: Record<string, unknown> }): By {
  const b = params(route as never)['by'];
  if (b !== 'work' && b !== 'speaker') throw new Error('site:shelf: params.by must be "work" or "speaker"');
  return b;
}

const shelf: ModuleDef = {
  name: 'site:shelf',
  pages(route, ctx): PageSpec[] {
    const b = by(route);
    const v = b === 'work' ? ':work' : ':speaker';
    if (!route.path.includes(v)) return [{ path: route.path, vars: {}, title: route.title ?? (b === 'work' ? { en: 'Seferim', he: 'ספרים' } : { en: 'Teachers', he: 'מגידי שיעור' }), data: null }];
    const out: PageSpec[] = [];
    for (const k of groups(ctx, b).keys()) {
      const key = b === 'work' ? workKey(k) : k;
      out.push({ path: route.path.replace(v, key), vars: { [b]: key }, title: namePlain(ctx, b, k), data: k });
    }
    return out;
  },
  render(page, route, ctx) {
    const b = by(route);
    const g = groups(ctx, b);
    if (page.data === null) {
      // The index: values with their long and shorter course counts.
      const items = [...g]
        .map(([k, cs]) => ({ k, cs, s: cs.reduce((a, c) => a + c.seconds, 0) }))
        .sort((a, z) => z.s - a.s)
        .map(({ k, cs, s }) => {
          const href = b === 'work' ? seferHref(ctx, k) : teacherHref(ctx, Number(k));
          const long = cs.filter((c) => c.long).length;
          const meta = `<span class="num">${num(long)}</span> ${t2(T.courses)}${cs.length > long ? ` <span class="sr-q">(+${num(cs.length - long)} ${ctx.b({ en: 'shorter', he: 'קצרים' })})</span>` : ''} <span class="ms-sep" aria-hidden="true">·</span> <span class="num">${num(hours(s))}</span> ${ctx.t('hours')}`;
          return `<li><a href="${esc(href ?? '#')}">${nameHtml(ctx, b, k)}</a> <span class="sr-idx-m">${meta}</span></li>`;
        })
        .join('');
      const intro = b === 'work'
        ? ctx.b({ en: 'Every sefer with a course of 10 hours or more. Open one to compare its courses side by side.', he: 'כל ספר שיש עליו קורס של 10 שעות ומעלה. פתחו ספר כדי להשוות בין הקורסים עליו.' })
        : ctx.b({ en: 'Every teacher with a course of 10 hours or more.', he: 'כל מגיד שיעור שיש לו קורס של 10 שעות ומעלה.' });
      return `${pageHead(ctx, ctx.b(page.title), intro)}<ul class="sr-idx">${items}</ul>${scriptTag(ctx)}`;
    }
    const k = page.data as string;
    const cs = g.get(k) ?? [];
    const long = cs.filter((c) => c.long);
    const short = cs.filter((c) => !c.long);
    const intro = b === 'work'
      ? ctx.b({ en: 'The courses on this sefer side by side: how long each is, how long its classes are, its language, and whether its recording set has gaps in the part numbers. Sort by any column.', he: 'הקורסים על ספר זה זה לצד זה: אורך כל קורס, אורך השיעורים, השפה, והאם חסרים חלקים בהקלטות. אפשר למיין לפי כל עמודה.' })
      : ctx.b({ en: 'This teacher’s courses of 10 hours or more.', he: 'הקורסים של מגיד שיעור זה, 10 שעות ומעלה.' });
    if (b === 'speaker' && cs.length > GROUPED) {
      // Many entries: by sefer, closed groups under an index; inside each, the 20 h entries first.
      const ws = new Map<string | null, Course[]>();
      for (const c of cs) ws.set(c.work, [...(ws.get(c.work) ?? []), c]);
      const secs: Sec[] = [...ws].sort((x, z) => (x[0] === null ? 1 : 0) - (z[0] === null ? 1 : 0) || z[1].length - x[1].length).map(([w, xs]) => ({
        id: secId('g-', w ? w.replace(/^work:/, '') : 'other'), label: w ? ctx.subjectHtml(w) : ctx.t('other'), count: xs.length,
        body: courseTable(ctx, [...xs.filter((c) => c.long), ...xs.filter((c) => !c.long)], { hide: ['teacher'], note: false }),
      }));
      const back = ctx.href('site:shelf', (p) => p['by'] === b);
      const up = back ? `<p class="sr-up"><a href="${esc(back)}">${ctx.b({ en: 'All teachers', he: 'כל מגידי השיעור' })}</a></p>` : '';
      const note = `<p class="sr-intro">${ctx.b({ en: `This teacher’s ${num(cs.length)} courses of 10 hours or more (${num(long.length)} of 20 hours or more), by sefer. A yearly cycle is one row for his passes through the sefer, one a year.`, he: `${num(cs.length)} הקורסים של מגיד שיעור זה, 10 שעות ומעלה (${num(long.length)} של 20 שעות ומעלה), לפי ספר. מחזור שנתי הוא שורה אחת למחזורים שלו על הספר, אחד בשנה.` })}</p>`;
      return `${pageHead(ctx, nameHtml(ctx, b, k), `${totals(ctx, cs)}`)}${note}${sections(ctx, secs, { index: 'list', closed: true })}${tableNote(ctx)}${up}${scriptTag(ctx)}`;
    }
    const t1 = long.length ? `<h2>${ctx.b({ en: 'Courses of 20 hours or more', he: 'קורסים של 20 שעות ומעלה' })}</h2>${courseTable(ctx, long, b === 'speaker' ? { hide: ['teacher'] } : {})}` : '';
    // The shorter courses: open when they are the only table, else a closed fold as on the home page.
    const sh = `<h2>${ctx.b({ en: 'Shorter courses (10–20 hours)', he: 'קורסים קצרים יותר (10–20 שעות)' })} <span class="ms-n num">${num(short.length)}</span></h2>`;
    const st = short.length ? courseTable(ctx, short, b === 'speaker' ? { hide: ['teacher'] } : {}) : '';
    const t2h = !short.length ? '' : long.length ? `<details class="sr-shorter"><summary>${sh}</summary>${st}</details>` : sh + st;
    const back = ctx.href('site:shelf', (p) => p['by'] === b);
    const up = back ? `<p class="sr-up"><a href="${esc(back)}">${b === 'work' ? ctx.b({ en: 'All seferim', he: 'כל הספרים' }) : ctx.b({ en: 'All teachers', he: 'כל מגידי השיעור' })}</a></p>` : '';
    return `${pageHead(ctx, nameHtml(ctx, b, k), `${totals(ctx, cs)}`)}<p class="sr-intro">${intro}</p>${t1}${t2h}${up}${scriptTag(ctx)}`;
  },
};
export default shelf;
