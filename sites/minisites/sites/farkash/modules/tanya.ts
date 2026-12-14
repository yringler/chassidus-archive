/**
 * `/tanya/`: reb-yoel's `site:toc` over Tanya (only the chapters he taught, `hide_empty`), with
 * the course's local progress, and under it the classes of the selection that sit under no
 * chapter (`extra.where`: Kuntres Inyana shel Toras HaChassidus), so the page holds every class
 * the home page's Tanya door counts.
 * params: those of `toc`, and intro?: {he,en}, series?: id (progress), extra?: { where, title }
 */
import type { Bilingual } from '@tlt/data/types';
import { afterPageHead, type ModuleDef } from '../../../build/context';
import ryToc from '../../reb-yoel/modules/toc';
import { group, rowsUnder } from '../../../framework/modules/util';
import { inClassOrder, params, partX } from './lib';

const tanya: ModuleDef = {
  name: 'site:tanya',
  pages: (route, ctx) => ryToc.pages(route, ctx),
  render(page, route, ctx) {
    const p = params(route);
    let html = ryToc.render(page, route, ctx);
    if (p['intro']) html = afterPageHead(html, `<p class="fk-intro">${ctx.b(p['intro'] as Bilingual)}</p>`);
    const extra = p['extra'] as { where?: unknown; title?: Bilingual } | undefined;
    if (extra?.where) {
      const rows = inClassOrder(ctx.filter(ctx.rows, extra.where));
      // The page head counts the toc's classes; this page holds these too.
      const toc = rowsUnder(ctx, ctx.rows, String(p['work']));
      const head = ctx.statsHtml(toc);
      if (rows.length && html.includes(head)) html = html.replace(head, ctx.statsHtml([...toc, ...rows]));
      if (rows.length) html += `<div class="fk-extra">${group(ctx.b(extra.title ?? { en: 'Also', he: 'ועוד' }), ctx.list(rows, { x: partX }), { open: false, count: rows.length, hours: ctx.stats(rows).h, id: 'g-extra' })}</div>`;
    }
    return html;
  },
};
export default tanya;
