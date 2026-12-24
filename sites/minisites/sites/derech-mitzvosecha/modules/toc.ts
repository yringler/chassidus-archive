/**
 * derech-mitzvosecha's table of contents: the mitzvos that have classes, in the order of the printed sefer
 * (data/order.json), each with its count and teachers. The sefer has no numbers, so a cell shows the mitzvah's name.
 * params: { work: sid }
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Subject } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import toc from '../../../framework/modules/toc/index';
import { need, rowsUnder } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

function order(ctx: SiteCtx): string[] {
  return ctx.cache('dm:order', () => (JSON.parse(readFileSync(join(dirname(ctx.contentDir), 'data', 'order.json'), 'utf8')) as { order: string[] }).order);
}

/** The work's mitzvos (and the one maamar with an id of its own) with classes, in the sefer's order. A section the file does not list stops the build: it has no place. */
export function mitzvos(ctx: SiteCtx, work: string): Subject[] {
  const at = order(ctx);
  const parent = ctx.subject(work) as Subject;
  const live = (ctx.model.children.get(parent.i) ?? []).filter((s) => rowsUnder(ctx, ctx.rows, s.sid).length);
  const lost = live.filter((s) => !at.includes(s.sid));
  if (lost.length) throw new Error(`derech-mitzvosecha: not in data/order.json: ${lost.map((s) => s.sid).join(', ')}`);
  return live.sort((a, b) => at.indexOf(a.sid) - at.indexOf(b.sid));
}

const mitzvosToc: ModuleDef = {
  name: 'site:toc',
  pages: (route, ctx) => toc.pages(route, ctx),
  render(page, route, ctx) {
    const work = need(route.params ?? {}, 'work', 'site:toc');
    const cells = mitzvos(ctx, work).map((s) => {
      const rows = rowsUnder(ctx, ctx.rows, s.sid);
      const href = ctx.href('site:section', (p) => p['work'] === work, { n: ctx.sectionKey(s.sid) }) as string;
      const st = ctx.stats(rows);
      return `<li class="ms-cell" data-sid="${esc(s.sid)}"><a href="${esc(href)}"><span class="ms-cell-label">${ctx.subjectHtml(s.sid)}</span><span class="ms-cell-meta"><span class="ms-n">${num(st.n)}</span>${st.speakers ? ` <span class="ms-cell-sp">· ${num(st.speakers)} ${ctx.t('speakers')}</span>` : ''}</span></a></li>`;
    }).join('');
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rowsUnder(ctx, ctx.rows, work), true))}<div class="ms-toc"><ul class="ms-toc-front">${cells}</ul></div>`;
  },
};
export default mitzvosToc;
