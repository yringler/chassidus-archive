/**
 * The shelf of sefarim: one entry per sefer he taught, with recordings, hours and the number of
 * classes (maamar-courses, lib.ts `maamarGroups`), linking to the page that holds exactly those rows.
 * params:
 *   works: [{ sid, href, where, label?: {he,en}, sub?: {he,en} }]   in shelf order; the label is the sid's unless given
 *   intro?: {he,en}
 * The build warns when a row with a `work` is on no entry.
 */
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { bil, maamarGroups, oneTeacher, params, SEP } from './lib';

interface Entry { sid: string; href: string; where: unknown; label?: Bilingual; sub?: Bilingual }

const shelf: ModuleDef = {
  name: 'site:shelf',
  pages(route, ctx) {
    const works = (params(route)['works'] ?? []) as Entry[];
    const seen = new Set<string>();
    for (const w of works) for (const r of ctx.filter(ctx.rows, w.where)) seen.add(r.id);
    const lost = ctx.rows.filter((r) => r.work.length && !seen.has(r.id));
    if (lost.length) console.warn(`ofen: ${lost.length} rows with a work are on no shelf entry (${[...new Set(lost.map((r) => r.work.join('+')))].join(', ')})`);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'ספרים', en: 'Sefarim' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const works = (p['works'] ?? []) as Entry[];
    const items = works.map((w, i) => {
      const rows = ctx.filter(ctx.rows, w.where);
      if (!rows.length) return '';
      const groups = maamarGroups(ctx, rows).length;
      const name = w.label ? ctx.b(w.label) : ctx.subjectHtml(w.sid);
      const langs = [...new Set(rows.map((r) => r.l).filter((l): l is 'he' | 'yi' | 'en' => !!l))].map((l) => ctx.t(l)).join(', ');
      const sub = w.sub ? `<span class="of-shelf-sub">${ctx.b(w.sub)}</span>` : '';
      const meta = `<span class="of-shelf-meta">${bi(`${num(groups)} courses`, `${num(groups)} קורסים`)}${SEP}${oneTeacher(ctx, ctx.statsHtml(rows))}${langs ? `${SEP}${langs}` : ''}</span>`;
      return `<li><a class="of-spine" href="${esc(ctx.base + w.href)}"><span class="of-spine-no" aria-hidden="true">${num(i + 1)}</span><span class="of-spine-t">${name}</span>${sub}${meta}</a></li>`;
    }).join('');
    const intro = bil(p['intro']);
    return `${pageHead(ctx, ctx.b(page.title))}${intro ? `<p class="of-intro">${ctx.b(intro)}</p>` : ''}<ol class="of-shelf">${items}</ol>`;
  },
};
export default shelf;
