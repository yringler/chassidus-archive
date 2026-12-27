/**
 * `/class/`: the daily class as one path, a line a course (name, classes, hours, months, progress). `by` "year": under
 * the year each course began; `by` "author": under whose text it is (`rebbe`, in the order of the generations). The
 * daily-class recordings the data puts in no course come last, so the page holds every one.
 * params: by: "year" | "author"; intro: {he,en}
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { checkReach, classes, courseHref, courseName, courses, daily, intro, list, loose, params, SEP, span, type Course } from './lib';

function line(ctx: SiteCtx, c: Course): string {
  return `<li><a href="${esc(courseHref(ctx, c))}">${courseName(c)}</a><span class="df-meta">${classes(ctx, c.rows.length)}${SEP}${num(ctx.stats(c.rows).h)} ${ctx.t('hours')}${SEP}${span(ctx, c.rows)}</span></li>`;
}

const mod: ModuleDef = {
  name: 'site:class',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const by = p['by'] === 'author' ? 'author' : 'year';
    const m = new Map<string, Course[]>();
    for (const c of courses(ctx)) {
      const k = by === 'year' ? c.from.slice(0, 4) : (c.author ?? '');
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    const ord = (k: string) => (k === '' ? 1e9 : (ctx.subject(k)?.ord ?? 1e8));
    const keys = by === 'year' ? [...m.keys()].sort() : [...m.keys()].sort((a, b) => ord(a) - ord(b));
    const secs: Sec[] = keys.map((k) => {
      const cs = m.get(k) as Course[];
      const rows = cs.flatMap((c) => c.rows);
      const label = by === 'year' ? k : k ? ctx.subjectHtml(k) : ctx.b({ en: 'Other texts', he: 'טקסטים אחרים' });
      return { id: by === 'year' ? `y-${k}` : secId('a-', k ? ctx.sectionKey(k) : 'other'), label, count: rows.length, hours: ctx.stats(rows).h, body: `<ul class="df-courses">${cs.map((c) => line(ctx, c)).join('')}</ul>` };
    });
    const rest = loose(ctx);
    if (rest.length) secs.push({ id: 'loose', label: ctx.b({ en: 'Classes not in a course', he: 'שיעורים שאינם בקורס' }), count: rest.length, hours: ctx.stats(rest).h, body: list(ctx, rest) });
    const n = secs.reduce((a, s) => a + s.count, 0);
    if (n !== daily(ctx).length) throw new Error(`dalfin ${route.path}: groups hold ${n} of ${daily(ctx).length} classes`);
    const tab = (key: string, l: { en: string; he: string }) => {
      const href = ctx.href('site:class', (q) => q['by'] === key) as string;
      return `<li><a href="${esc(href)}"${key === by ? ' aria-current="page"' : ''}>${ctx.b(l)}</a></li>`;
    };
    const tabs = `<nav class="df-tabs" aria-label="Order"><ul>${tab('year', { en: 'In the order he taught', he: 'לפי סדר הלימוד' })}${tab('author', { en: 'By author', he: 'לפי מחבר' })}</ul></nav>`;
    return `${pageHead(ctx, ctx.b(page.title), `${num(courses(ctx).length)} ${ctx.b({ en: 'courses', he: 'קורסים' })}${SEP}${ctx.statsHtml(daily(ctx))}`)}${intro(ctx, p)}${tabs}${sections(ctx, secs, { index: 'none', open: [secs[by === 'year' ? secs.length - 2 : 0]?.id ?? ''] })}`;
  },
};
export default mod;
