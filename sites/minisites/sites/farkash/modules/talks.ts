/**
 * `/parsha/`: his talks and classes on the parsha and the yamim tovim (doors.ts `talks`), most of them in Yiddish, in the order of the year
 * (lib `byPlace`: `parsha`, else `cal`), titles shown large. Above them, a line per chumash with
 * its parshiyos, each linking to the parsha's page (`/parsha/:parsha/`, the framework `today`
 * route: the talk and the maamarim on that parsha), and "this week" (`/<slug>/today`).
 * Over 200 rows it runs to a second page, whose groups the first page's index names too.
 * params: door, intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, hebYear, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sections, secId, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { doorRows } from './doors';
import { byPlace, params, placeLabel, placeTag, taughtTag } from './lib';

/** The row's parsha or day, then the year the class was given where the data states it. */
function tag(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  const parts = [placeTag(ctx, [r]), taughtTag(r)].filter((x): x is [string, string] => x !== null);
  return parts.length ? [parts.map((x) => x[0]).join(' · '), parts.map((x) => x[1]).join(' · ')] : null;
}

interface TalksPage { page: number; pages: { group: string; cont: boolean; rows: RecordingDetail[] }[][] }

const talks: ModuleDef = {
  name: 'site:talks',
  pages(route, ctx) {
    const groups = byPlace(ctx, doorRows(ctx, 'talks'), (r) => [r]);
    const pages = chunkGroups(ctx, groups.map((g) => ({ group: g.group, rows: g.items })), PAGE_SIZE);
    return pages.map((chunks, i): PageSpec => ({
      path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(route.title ?? { he: 'פרשה ומועדים', en: 'Parsha and yom tov' }, i + 1),
      data: { page: i + 1, pages: pages.map((cs) => cs.map((c) => ({ group: c.group, cont: c.cont, rows: c.rows }))) } satisfies TalksPage,
    }));
  },
  render(page, route, ctx) {
    const p = params(route);
    const d = page.data as TalksPage;
    const rows = doorRows(ctx, 'talks');
    const secs: Sec[] = d.pages.flatMap((cs, i) => cs.map((c): Sec => {
      const id = `${secId('g-', c.group)}${c.cont ? '-c' : ''}`;
      const label = `${placeLabel(ctx, c.group)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      if (i + 1 !== d.page) return { id, label, count: c.rows.length, href: `${ctx.base}${pagePath(route.path, i + 1)}#${id}` };
      return { id, label, count: c.rows.length, hours: ctx.stats(c.rows).h, body: ctx.list(c.rows, { cls: 'fk-talks', x: (r: RecordingDetail) => tag(ctx, r) }) };
    }));
    // The parshiyos he has a page for, by chumash (the parsha pages are the `today` route's).
    const chumashim = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const r of ctx.rows) for (const s of r.parsha) {
      if (seen.has(s)) continue;
      seen.add(s);
      const sub = ctx.subject(s);
      const c = sub?.parent !== null && sub?.parent !== undefined ? ctx.model.subjects[sub.parent]?.sid : undefined;
      if (c) chumashim.set(c, [...(chumashim.get(c) ?? []), s]);
    }
    const lines = [...chumashim.entries()].sort((a, b) => (ctx.subject(a[0])?.ord ?? 0) - (ctx.subject(b[0])?.ord ?? 0)).map(([c, ps]) => {
      const links = ps.sort((a, b) => (ctx.subject(a)?.ord ?? 0) - (ctx.subject(b)?.ord ?? 0)).map((s) => {
        const href = ctx.href('site:parsha', (q) => q['by'] === 'parsha', { parsha: ctx.sectionKey(s) });
        return href ? `<li><a href="${esc(href)}">${ctx.subjectHtml(s)}</a></li>` : '';
      }).join('');
      return `<li><span class="fk-pz-c">${ctx.subjectHtml(c)}</span><ul>${links}</ul></li>`;
    }).join('');
    const week = `<p class="fk-week"><a class="ms-btn" href="${esc(ctx.base)}/today">${ctx.b({ en: "This week's parsha", he: 'פרשת השבוע' })} <span class="ms-arr" aria-hidden="true">→</span></a></p>`;
    const pz = lines ? `<nav class="fk-parshiyos" aria-labelledby="fk-pz-h"><h2 id="fk-pz-h">${ctx.b({ en: 'Each parsha: his talks and the maamarim on it', he: 'כל פרשה: השיעורים והמאמרים עליה' })}</h2><ul>${lines}</ul></nav>` : '';
    // When they were given: the years the data states (`class_date.taught_year`), with the coverage.
    const ys = [...new Set(rows.map((r) => r.class_date?.taught_year).filter((y): y is number => !!y))].sort();
    const dated = rows.filter((r) => r.class_date?.taught_year).length;
    const when = dated ? `<p class="fk-note">${ctx.b({
      en: `${num(dated)} of the ${num(rows.length)} classes carry the year they were given, ${ys[0]}–${ys[ys.length - 1]}. The year is on the row.`,
      he: `ל־${num(dated)} מתוך ${num(rows.length)} השיעורים ידועה השנה שבה נאמרו, ${hebYear(ys[0] as number)}–${hebYear(ys[ys.length - 1] as number)}. השנה מופיעה בשורה.`,
    })}</p>` : '';
    const why = d.pages.length > 1 ? `<p class="fk-note" data-paged-why>${ctx.b({ en: 'In the order of the Torah, then the year, over two pages. The list of groups covers both.', he: 'לפי סדר התורה ואחר כך לפי סדר השנה, בשני עמודים. רשימת הקבוצות כוללת את שניהם.' })}</p>` : '';
    const intro = p['intro'] ? `<p class="fk-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${d.page === 1 ? intro + when + week : ''}${why}<div data-ms-queue>${sections(ctx, secs, { index: 'list', closed: true })}</div>${pagerHtml(ctx, { base: route.path, page: d.page, pages: d.pages.length })}${pz}`;
  },
};
export default talks;
