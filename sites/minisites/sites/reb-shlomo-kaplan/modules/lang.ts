/**
 * One language's door (`/english/`, `/yiddish/`): the courses in that language (`l`), grouped by
 * sefer; farbrengens and the festival talks after them. Each count is that language's sessions of
 * the course and links to that language's track on the course page.
 * params: l: "en" | "yi"
 */
import type { LangCode } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { courseItem, courses, hours, ideas, LANG_T, params, sessionList, t2, workHref, works, type Row } from './lib';

const lang: ModuleDef = {
  name: 'site:lang',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? LANG_T[String(params(route)['l'])] ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const l = String(params(route)['l']) as LangCode;
    const rows = ctx.rows.filter((r) => r.l === l);
    const all = courses(ctx);
    const secs: Sec[] = [];
    const add = (id: string, title: string, body: string, href: string | null, rs: Row[], more = t2('The whole sefer, both languages', 'כל הספר, בשתי השפות')) => {
      secs.push({ id, label: title, count: rs.length, hours: hours(rs), body: (href ? `<p class="kp-more"><a href="${esc(href)}">${more} <span class="kp-arr" aria-hidden="true">→</span></a></p>` : '') + body });
    };
    for (const w of works(ctx)) {
      const got: Row[] = [];
      const items = all.filter((c) => c.work === w.work).map((c) => {
        const tracks = c.tracks.filter((t) => t.l === l);
        const rs = tracks.flatMap((t) => t.rows);
        got.push(...rs);
        return rs.length ? courseItem(ctx, c, { rows: rs, track: tracks[0] ?? null, lang: false }) : '';
      }).filter(Boolean);
      if (items.length) add(`w-${w.key}`, ctx.subjectHtml(w.work), `<ol class="kp-courses">${items.join('')}</ol>`, workHref(ctx, w.work), got);
    }
    const farb = all.filter((c) => c.farbrengen && c.rows.some((r) => r.l === l));
    if (farb.length) add('farbrengens', t2('Farbrengens', 'התוועדויות'), `<ol class="kp-courses">${farb.map((c) => courseItem(ctx, c, { lang: false })).join('')}</ol>`, ctx.href('site:year', () => true), farb.flatMap((c) => c.rows), t2('Through the year', 'במשך השנה'));
    const talks = ideas(ctx).filter((r) => r.l === l);
    if (talks.length) add('talks', t2('Talks for the festivals', 'שיחות למועדים'), sessionList(ctx, talks), null, talks);
    const other = l === 'en' ? 'yi' : 'en';
    const otherHref = ctx.href('site:lang', (q) => q['l'] === other);
    const sub = `${ctx.statsHtml(rows)}${otherHref ? ` <a class="kp-switch" href="${esc(otherHref)}">${t2(`In ${LANG_T[other]?.en}`, `ב${LANG_T[other]?.he}`)} <span class="kp-arr" aria-hidden="true">→</span></a>` : ''}`;
    return `${pageHead(ctx, ctx.b(page.title), sub)}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default lang;
