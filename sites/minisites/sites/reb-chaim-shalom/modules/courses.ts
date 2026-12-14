/**
 * The courses board: every course (lib.ts `allCourses`) as a numbered card (title, language,
 * classes · recordings · hours, the coverage tick bar, local progress), grouped by Rebbe in
 * chronological order, whole-sefer courses first in each group.
 * params:
 *   lang?: "he" | "yi"      only the courses in that language (`Series.lang`, or the class's rows' `l`)
 *   path?: [course key…]    instead of the Rebbe groups: these courses in this order, numbered
 *                           (an editorial reading path; the page says so through `intro`)
 *   more?: [{href, label:{he,en}, where?: expr}]   links after the cards (with the count of `where`)
 *   intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { sections, type Sec } from '../../../framework/modules/util';
import { allCourses, byRebbe, courseCards, coursesHtml, params, rebbeAnchor, rebbeLabel, strList, type Course } from './lib';

const rcCourses: ModuleDef = {
  name: 'site:courses',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'קורסים', en: 'Courses' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const lang = typeof p['lang'] === 'string' ? p['lang'] : null;
    const path = strList(p, 'path');
    let list: Course[] = allCourses(ctx).filter((c) => !lang || c.lang === lang);
    if (path.length) list = path.map((k) => list.find((c) => c.key === k)).filter((c): c is Course => c !== undefined);
    const rows = list.flatMap((c) => c.rows);
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const head = pageHead(ctx, ctx.b(page.title), `${coursesHtml(ctx, list.length)} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}`);
    let body: string;
    if (path.length) body = courseCards(ctx, list);
    else {
      const groups = byRebbe(ctx, list);
      const nav = groups.length > 2
        ? `<nav class="ry-jump" aria-label="${esc(page.title.en)}"><ul class="chips">${groups.map((g) => `<li><a href="#${rebbeAnchor(g.rebbe)}">${rebbeLabel(ctx, g.rebbe)} <span class="ms-n">${num(g.courses.length)}</span></a></li>`).join('')}</ul></nav>`
        : '';
      // A closed group per Rebbe (the largest open), so the board fits in two screens; the chips above are its index.
      const secs: Sec[] = groups.map((g) => {
        const gr = g.courses.flatMap((c) => c.rows);
        return { id: rebbeAnchor(g.rebbe), label: rebbeLabel(ctx, g.rebbe), count: gr.length, hours: Math.round(gr.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 360) / 10, body: `<div class="rc-rebbe-g">${courseCards(ctx, g.courses)}</div>` };
      });
      const big = [...secs].sort((a, b) => b.count - a.count)[0];
      body = nav + sections(ctx, secs, { index: 'none', closed: secs.length > 1, open: big ? [big.id] : [] });
    }
    const more = (Array.isArray(p['more']) ? p['more'] : []) as { href: string; label: Bilingual; where?: unknown }[];
    const moreHtml = more.length
      ? `<ul class="rc-more">${more.map((m) => `<li><a href="${esc(ctx.base + m.href)}">${ctx.b(m.label)}</a>${m.where !== undefined ? ` <span class="ms-n">${ctx.statsHtml(ctx.filter(ctx.rows, m.where))}</span>` : ''}</li>`).join('')}</ul>`
      : '';
    return `${head}${intro}${body}${moreHtml}`;
  },
};
export default rcCourses;
