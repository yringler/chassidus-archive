/**
 * farkash's home: reb-yoel's single-teacher home (hero with his archive total, continue
 * listening, doors with counts) and, under the hero, "Start here": three ways in, hand-picked in
 * site.json `start`:
 *   week:   { label, sub }                  → /<slug>/today (the Worker sends the visitor to this
 *                                             week's `/parsha/:parsha/` page: the maamar on it and
 *                                             the Yiddish talk)
 *   course: { href, series, label, sub }    → a course from the top, with local progress over
 *                                             the series' rows (`series_id`)
 *   year:   { book, label, sub }            → one year of Sefer HaMaamarim (a `site:book` key), with
 *                                             a progress strip over its rows
 * A door names its rows with `door` (doors.ts).
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import ryHome from '../../reb-yoel/modules/home';
import { resolveDoor, resolved } from './doors';
import { books, nh, params, progress } from './lib';

interface Card { label: Bilingual; sub?: Bilingual; href?: string; series?: string; book?: string }

const home: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => ryHome.pages(route, ctx),
  render(page, route0, ctx) {
    const route = { ...route0, params: { ...route0.params, doors: ((route0.params?.['doors'] ?? []) as Record<string, unknown>[]).map((d) => resolveDoor(ctx, d)) } };
    const html = ryHome.render(page, route, ctx);
    const st = (params(route)['start'] ?? {}) as { week?: Card; course?: Card; year?: Card };
    const cards: string[] = [];
    const card = (n: number, href: string, c: Card, extra = '') =>
      `<li class="fk-start-c"><a href="${esc(href)}"><span class="fk-start-n" aria-hidden="true">${n}</span><span class="fk-start-t">${ctx.b(c.label)}</span>${c.sub ? `<span class="fk-start-s">${ctx.b(c.sub)}</span>` : ''}</a>${extra}</li>`;
    if (st.week) cards.push(card(cards.length + 1, `${ctx.base}/today`, st.week));
    if (st.course?.href) {
      const rows = st.course.series ? ctx.rows.filter((r) => r.series_id === st.course?.series) : [];
      cards.push(card(cards.length + 1, ctx.base + st.course.href, st.course, rows.length ? `<p class="fk-start-m">${nh(ctx, rows)}</p>${progress(ctx, `series-${st.course.series}`, rows)}` : ''));
    }
    if (st.year?.book) {
      const br = ctx.routes.find((r) => r.module === 'site:book');
      const where = br ? resolved(ctx, br).params?.['where'] : undefined;
      const b = books(ctx, where).find((x) => x.key === st.year?.book);
      const href = ctx.href('site:book', () => true, { book: st.year.book });
      if (b && href) cards.push(card(cards.length + 1, href, st.year, `<p class="fk-start-m">${nh(ctx, b.rows)}</p>${progress(ctx, `book-${b.key}`, b.rows)}`));
    }
    if (!cards.length) return html;
    const block = `<section class="fk-start" aria-labelledby="fk-start-h"><h2 id="fk-start-h">${ctx.b({ en: 'Start here', he: 'להתחיל כאן' })}</h2><ol class="fk-start-l">${cards.join('')}</ol></section>`;
    const at = html.indexOf('</header>', html.indexOf('class="ms-hero"'));
    return at >= 0 ? html.slice(0, at + 9) + block + html.slice(at + 9) : block + html;
  },
};
export default home;
