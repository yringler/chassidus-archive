/**
 * `/parsha/`: his Yiddish talks on the parsha and the yamim tovim, in the order of the year
 * (lib `byPlace`: `parsha`, else `cal`), titles shown large. Above them, a line per chumash with
 * its parshiyos, each linking to the parsha's page (`/parsha/:parsha/`, the framework `today`
 * route: the talk and the maamarim on that parsha), and "this week" (`/<slug>/today`).
 * params: where, intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear, sections, secId, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byPlace, params, placeLabel, placeTag, taughtTag } from './lib';

/** The row's parsha or day, then the year the class was given where the data states it. */
function tag(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  const parts = [placeTag(ctx, [r]), taughtTag(r)].filter((x): x is [string, string] => x !== null);
  return parts.length ? [parts.map((x) => x[0]).join(' · '), parts.map((x) => x[1]).join(' · ')] : null;
}

const talks: ModuleDef = {
  name: 'site:talks',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'פרשה ומועדים', en: 'Parsha and yom tov' } }],
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const groups = byPlace(ctx, rows, (r) => [r]);
    const secs: Sec[] = groups.map((g) => ({
      id: secId('g-', g.group), label: placeLabel(ctx, g.group), count: g.items.length, hours: ctx.stats(g.items).h,
      body: ctx.list(g.items, { cls: 'fk-talks', x: (r: RecordingDetail) => tag(ctx, r) }),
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
        const href = ctx.href('today', (q) => q['by'] === 'parsha', { parsha: ctx.sectionKey(s) });
        return href ? `<li><a href="${esc(href)}">${ctx.subjectHtml(s)}</a></li>` : '';
      }).join('');
      return `<li><span class="fk-pz-c">${ctx.subjectHtml(c)}</span><ul>${links}</ul></li>`;
    }).join('');
    const week = `<p class="fk-week"><a class="ms-btn" href="${esc(ctx.base)}/today">${ctx.b({ en: "This week's parsha", he: 'פרשת השבוע' })} <span class="ms-arr" aria-hidden="true">→</span></a></p>`;
    const pz = lines ? `<nav class="fk-parshiyos" aria-labelledby="fk-pz-h"><h2 id="fk-pz-h">${ctx.b({ en: 'Each parsha: the talk and the maamarim on it', he: 'כל פרשה: השיחה והמאמרים עליה' })}</h2><ul>${lines}</ul></nav>` : '';
    // When they were given: the years the data states (`class_date.taught_year`), with the coverage.
    const ys = [...new Set(rows.map((r) => r.class_date?.taught_year).filter((y): y is number => !!y))].sort();
    const dated = rows.filter((r) => r.class_date?.taught_year).length;
    const when = dated ? `<p class="fk-note">${ctx.b({
      en: `${num(dated)} of the ${num(rows.length)} talks carry the year they were given: ${ys.join(', ')}. The year is on the row.`,
      he: `ל־${num(dated)} מתוך ${num(rows.length)} השיחות ידועה השנה שבה נאמרו: ${ys.map(hebYear).join(', ')}. השנה מופיעה בשורה.`,
    })}</p>` : '';
    const intro = p['intro'] ? `<p class="fk-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}${when}${week}${sections(ctx, secs)}${pz}`;
  },
};
export default talks;
