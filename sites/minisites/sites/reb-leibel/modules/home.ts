/**
 * reb-leibel's home: the framework `home` (hero, continue listening, doors) with a "Start here"
 * strip before the doors: a few hand-picked entry points into the curriculum (draft, for owner
 * review), each a course of the curriculum (`course: key`) or a page of the site (`href`).
 * params: those of `home`, and
 *   start?: { title: {he,en}, note?: {he,en}, items: [{ course?: key, href?: "/…/", label?: {he,en}, sub?: {he,en} }] }
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { num } from '../../../framework/shared/format';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { courseHref, curriculum, oneTeacher, params } from './lib';

interface StartItem { course?: string; href?: string; label?: Bilingual; sub?: Bilingual }
interface StartP { title?: Bilingual; note?: Bilingual; items: StartItem[] }

const rlHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    // Hero: the teacher's archive-wide total (Speaker.total); this collection is all of it.
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const s = params(route)['start'] as StartP | undefined;
    if (!s?.items?.length) return html;
    const list = curriculum(ctx);
    const items = s.items.map((it, i) => {
      const c = it.course ? list.find((x) => x.key === it.course) : undefined;
      const href = c ? courseHref(ctx, c) : it.href ? ctx.base + it.href : null;
      if (!href) return '';
      const title = it.label ? ctx.b(it.label) : c ? c.html : '';
      const meta = c ? `<span class="rl-start-m">${ctx.statsHtml(c.rows)}${c.lang ? ` <span class="ms-sep" aria-hidden="true">·</span> ${ctx.t(c.lang)}` : ''}</span>` : '';
      const sub = it.sub ? `<span class="rl-start-sub">${ctx.b(it.sub)}</span>` : '';
      return `<li><a href="${esc(href)}"><span class="rl-start-n" aria-hidden="true">${num(i + 1)}</span><span class="rl-start-t">${title}</span>${sub}${meta}</a></li>`;
    }).join('');
    const note = s.note ? `<p class="rl-start-note">${ctx.b(s.note)}</p>` : '';
    const block = `<section class="rl-start"><h2>${ctx.b(s.title ?? { en: 'Start here', he: 'להתחיל כאן' })}</h2><ol>${items}</ol>${note}</section>`;
    // Before the doors (or at the end when there are none).
    const at = html.indexOf('<nav class="ms-doors"');
    return at >= 0 ? html.slice(0, at) + block + html.slice(at) : html + block;
  },
};
export default rlHome;
