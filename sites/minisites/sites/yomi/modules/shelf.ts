/**
 * `site:shelf`: the framework `shelf` with a short note under the page heading, for a daily cycle
 * the site's calendar does not schedule (Sefer HaMitzvos: the luach's `learning` has no schedule for it,
 * so the page has no "Today" hero; the note says so and links to today's learning).
 * params: those of `shelf`, and
 *   note?:      {en, he}                          the note's text
 *   note_link?: {href: site path, label: {en, he}} a link after the note
 */
import type { Bilingual } from '@tlt/data/types';
import { afterPageHead, esc, type ModuleDef } from '../../../build/context';
import shelf from '../../../framework/modules/shelf/index';

const isBi = (x: unknown): x is Bilingual => typeof x === 'object' && x !== null && typeof (x as Bilingual).en === 'string' && typeof (x as Bilingual).he === 'string';

const mod: ModuleDef = {
  name: 'site:shelf',
  pages: (route, ctx) => shelf.pages(route, ctx),
  render(page, route, ctx) {
    const html = shelf.render(page, route, ctx);
    const p = (route.params ?? {}) as Record<string, unknown>;
    const note = p['note'];
    if (!isBi(note)) return html;
    const l = p['note_link'] as { href?: unknown; label?: unknown } | undefined;
    const link = l && typeof l.href === 'string' && l.href.startsWith('/') && isBi(l.label) ? ` <a href="${esc(ctx.base + l.href)}">${ctx.b(l.label)} <span class="ms-arr" aria-hidden="true">→</span></a>` : '';
    const out = `<p class="ms-sub yo-note" data-not-scheduled>${ctx.b(note)}${link}</p>`;
    return afterPageHead(html, out);
  },
};
export default mod;
