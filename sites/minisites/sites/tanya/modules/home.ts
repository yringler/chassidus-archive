/**
 * tanya's home: the framework `home`, with a link under the hero to today's daily-Tanya portion
 * on the sister site `yomi` (tanya.md, "Link to today's portion in yomi"). The Worker's
 * /yomi/today redirect picks the visitor's day, so the link stays right without a rebuild.
 * The hero states Tanya's archive-wide total (Subject.total, docs/data-layer.md#totals) and,
 * labelled, this collection's count: the same rows less the daily Tanya-yomi classes, which
 * live on `yomi`.
 * `also` (tanya.md "Replan 2026-12"): small links under the doors, each with the count of its `where` (the
 * expression its page lists, so the count opens exactly what it counts), e.g. "On the Tanya as a whole".
 * params: those of `home`, `today?: {href, label: {he,en}}`, `also?: [{href, label: {he,en}, where}]`.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, subjectTotal, swapHeroStats } from '../../_lib/headline';

const tanyaHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    let html = home.render(page, route, ctx);
    const daily = ctx.model.rows.filter((r) => r.canonical && !r.teacher?.duplicate_of && r.work.includes('work:tanya/daily')).length;
    const why = { en: `(without the ${daily.toLocaleString('en-US')} daily Tanya classes, which are in Today’s Learning)`, he: `(בלי ${daily.toLocaleString('en-US')} שיעורי התניא היומי, שבאתר השיעורים של היום)` };
    html = swapHeroStats(ctx, html, heroLines(ctx, archiveHtml(ctx, ctx.b({ en: 'Tanya', he: 'תניא' }), subjectTotal(ctx, 'work:tanya')), ctx.rows, true, why));
    const also = (route.params?.['also'] ?? []) as { href: string; label: Bilingual; where?: unknown }[];
    const links = also.map((a) => {
      const n = ctx.filter(ctx.rows, a.where).length;
      return n ? `<a href="${esc(ctx.base + a.href)}">${ctx.b(a.label)}</a> <span class="ms-n">${num(n)}</span>` : '';
    }).filter(Boolean);
    if (links.length) {
      const nav = html.indexOf('</nav>', html.indexOf('<nav class="ms-doors"'));
      const line = `<p class="ms-note tn-also">${links.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</p>`;
      html = nav < 0 ? html + line : html.slice(0, nav + 6) + line + html.slice(nav + 6);
    }
    const t = route.params?.['today'] as { href?: unknown; label?: Bilingual } | undefined;
    if (!t || typeof t.href !== 'string' || !t.label) return html;
    const link = `<p class="ms-today-link"><a class="ms-btn" href="${esc(t.href)}">${ctx.b(t.label)} <span aria-hidden="true">→</span></a></p>`;
    const at = html.indexOf('</header>');
    return at < 0 ? link + html : html.slice(0, at + 9) + link + html.slice(at + 9);
  },
};
export default tanyaHome;
