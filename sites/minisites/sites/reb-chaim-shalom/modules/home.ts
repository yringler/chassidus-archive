/**
 * The home page: the framework `home` (hero, continue listening, doors), then
 *   start?:   [{course: key | piece: sid, label:{he,en}, sub?:{he,en}}]   "Start here": up to three
 *             courses or maamarim named in site.json (an editorial choice), each opening its page
 *   rebbeim?: {title:{he,en}, href: "/courses/"}              the courses by Rebbe: one entry per
 *             group of the courses board, its count the rows of that group's courses, linking to
 *             the group on the board
 *   langs?:   [{lang: "he"|"yi", href, label:{he,en}}]         the language switch: each opens the
 *             courses in that language and counts their rows
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { num } from '../../../framework/shared/format';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { pieceKey } from './maamarim';
import { allCourses, byRebbe, courseByKey, courseHref, courseTitle, langChip, oneTeacher, params, rebbeAnchor, rebbeLabel } from './lib';

interface StartP { course?: string; piece?: string; label: Bilingual; sub?: Bilingual }
interface LangP { lang: string; href: string; label: Bilingual }

const rcHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    let html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const p = params(route);
    const blocks: string[] = [];

    const start = (Array.isArray(p['start']) ? p['start'] : []) as StartP[];
    if (start.length) {
      const items = start.map((s, i) => {
        let href: string | null;
        let what: string;
        let rows;
        if (s.piece) {
          // One maamar: his classes on it (`piece_sid`), on its maamar page.
          rows = ctx.rows.filter((r) => r.piece_sid === s.piece);
          if (!rows.length) throw new Error(`site:home: start piece ${s.piece} has no rows`);
          href = ctx.href('site:piece', () => true, { piece: pieceKey(ctx, s.piece) });
          const pc = ctx.model.pieces.get(s.piece);
          what = `<span dir="auto">${esc(pc?.label_he ?? s.piece)}</span>`;
        } else {
          const c = s.course ? courseByKey(ctx, s.course) : undefined;
          if (!c) throw new Error(`site:home: start course ${String(s.course)} is not a course of this site`);
          href = courseHref(ctx, c);
          rows = c.rows;
          what = `${courseTitle(ctx, c).html} ${langChip(ctx, c.lang)}`;
        }
        const inner = `<span class="rc-start-n" aria-hidden="true">${i + 1}</span><span class="rc-start-t">${ctx.b(s.label)}</span>${s.sub ? `<span class="rc-start-sub">${ctx.b(s.sub)}</span>` : ''}<span class="rc-start-c">${what}</span><span class="ms-n">${ctx.statsHtml(rows)}</span>`;
        return `<li>${href ? `<a class="rc-start" href="${esc(href)}">${inner}</a>` : `<span class="rc-start">${inner}</span>`}</li>`;
      }).join('');
      blocks.push(`<section class="rc-home-start"><h2>${ctx.b({ en: 'Start here', he: 'להתחיל כאן' })}</h2><ol class="rc-starts">${items}</ol></section>`);
    }

    const langs = (Array.isArray(p['langs']) ? p['langs'] : []) as LangP[];
    if (langs.length) {
      const items = langs.map((l) => {
        const cs = allCourses(ctx).filter((c) => c.lang === l.lang);
        return `<li><a href="${esc(ctx.base + l.href)}"><span class="rc-lang rc-lang-${esc(l.lang)}">${ctx.b(l.label)}</span> <span class="ms-n">${num(cs.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(cs.flatMap((c) => c.rows))}</span></a></li>`;
      }).join('');
      blocks.push(`<nav class="rc-langs" aria-label="language"><h2 class="rc-langs-h">${ctx.b({ en: 'Courses by language', he: 'קורסים לפי שפה' })}</h2><ul>${items}</ul></nav>`);
    }

    const rb = p['rebbeim'] as { title?: Bilingual; href: string } | undefined;
    if (rb) {
      const items = byRebbe(ctx, allCourses(ctx)).map((g) => {
        const rows = g.courses.flatMap((c) => c.rows);
        return `<li><a href="${esc(`${ctx.base}${rb.href}#${rebbeAnchor(g.rebbe)}`)}"><span class="rc-shelf-t">${rebbeLabel(ctx, g.rebbe)}</span><span class="ms-n">${num(g.courses.length)} ${ctx.b({ en: 'courses', he: 'קורסים' })} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}</span></a></li>`;
      }).join('');
      blocks.push(`<section class="rc-home-rebbeim"><h2>${ctx.b(rb.title ?? { en: 'By Rebbe', he: 'לפי רבי' })}</h2><ol class="rc-shelves">${items}</ol></section>`);
    }

    if (!blocks.length) return html;
    // After the hero, before the doors.
    const at = html.indexOf('</header>', html.indexOf('class="ms-hero"'));
    const startHtml = blocks[0] ?? '';
    const rest = blocks.slice(1).join('');
    if (at >= 0) html = html.slice(0, at + 9) + startHtml + html.slice(at + 9);
    else html = startHtml + html;
    return html + rest;
  },
};
export default rcHome;
