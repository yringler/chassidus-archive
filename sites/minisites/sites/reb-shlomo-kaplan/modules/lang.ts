/**
 * One language's door (`/english/`, `/yiddish/`, `/hebrew/`): the courses in that language (`l`), grouped by
 * sefer (and the sefer's classes in no course); farbrengens and his talks after them. Each count is
 * that language's sessions of the course and links to that language's track on the course page.
 * params: l: "en" | "yi" | "he"
 */
import type { LangCode } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { courseItem, courses, farbrengens, hours, LANG_T, loose, looseHtml, params, sessionList, t2, talkCourses, talks as talkRows, workHref, workHtml, works, type Row } from './lib';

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
    const add = (id: string, title: string, body: string, href: string | null, rs: Row[], more = t2('The whole sefer, every language', 'כל הספר, בכל השפות')) => {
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
      const lo = (loose(ctx).get(w.work) ?? []).filter((r) => r.l === l);
      if (items.length || lo.length) add(`w-${w.key}`, workHtml(ctx, w.work), `${items.length ? `<ol class="kp-courses">${items.join('')}</ol>` : ''}${looseHtml(ctx, w.work, lo, { heading: items.length > 0, id: `loose-${w.key}` })}`, workHref(ctx, w.work), [...got, ...lo]);
    }
    const farb = farbrengens(ctx).filter((c) => c.rows.some((r) => r.l === l));
    if (farb.length) add('farbrengens', t2('Farbrengens', 'התוועדויות'), `<ol class="kp-courses">${farb.map((c) => courseItem(ctx, c, { lang: false })).join('')}</ol>`, ctx.href('site:farbrengens'), farb.flatMap((c) => c.rows), t2('All farbrengens, by occasion and year', 'כל ההתוועדויות, לפי מועד ושנה'));
    const talks = talkRows(ctx).filter((r) => r.l === l);
    const talkCs = talkCourses(ctx).map((c) => ({ c, rows: c.rows.filter((r) => r.l === l) })).filter((x) => x.rows.length);
    if (talks.length || talkCs.length) {
      const items = talkCs.map((x) => courseItem(ctx, x.c, { rows: x.rows, lang: false })).join('');
      add('talks', t2('Talks', 'שיחות'), `${items ? `<ol class="kp-courses">${items}</ol>` : ''}${sessionList(ctx, talks)}`, ctx.href('site:year', () => true), [...talkCs.flatMap((x) => x.rows), ...talks], t2('Through the year', 'במשך השנה'));
    }
    const others = (['en', 'yi', 'he'] as const).filter((x) => x !== l).map((other) => {
      const href = ctx.href('site:lang', (q) => q['l'] === other);
      return href ? ` <a class="kp-switch" href="${esc(href)}">${t2(`In ${LANG_T[other]?.en}`, `ב${LANG_T[other]?.he}`)} <span class="kp-arr" aria-hidden="true">→</span></a>` : '';
    }).join('');
    const sub = `${ctx.statsHtml(rows)}${others}`;
    return `${pageHead(ctx, ctx.b(page.title), sub)}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default lang;
