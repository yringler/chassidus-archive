/**
 * gurari `/c/:collection/`: one Drive collection, its folders (series) as a register: number,
 * name, the sefer when the name doesn't say it, track, classes and hours.
 * params:
 *   collections: [{name, slug, label:{he,en}, sub?:{he,en}}]   the known collections (collections.ts)
 *   links?: {"<slug>": [{href, label:{he,en}}]}                extra links under a collection's heading
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { collections, collectionTitle, normName, type Collection } from './collections';
import { dt, natCmp, oneTeacher, params, SEP, seriesName, seriesNo, seriesRows, seriesTrack, trackTag, withoutCopies } from './lib';

const collection: ModuleDef = {
  name: 'site:collection',
  pages(route, ctx0) {
    const ctx = withoutCopies(ctx0);
    return collections(ctx).map((c): PageSpec => {
      const t: Bilingual = c.label ?? { he: c.name, en: c.name };
      return { path: route.path.replace(':collection', c.slug), vars: { collection: c.slug }, title: t, data: c };
    });
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const c = page.data as Collection;
    const links = ((params(route)['links'] as Record<string, { href: string; label: Bilingual }[]> | undefined) ?? {})[c.slug] ?? [];
    const ids = [...new Set(c.rows.map((r) => r.series_id).filter((x): x is string => x !== null))];
    const items = ids
      .map((id) => ({ id, s: ctx.model.series.get(id), rows: seriesRows(ctx).get(id) ?? [] }))
      .filter((x) => x.s && x.rows.length)
      .sort((a, b) => (seriesNo(a.s!) ?? 1e6) - (seriesNo(b.s!) ?? 1e6) || natCmp(a.rows[0]?.teacher?.book ?? '', b.rows[0]?.teacher?.book ?? '') || natCmp(seriesName(a.s!), seriesName(b.s!)));
    const li = items.map(({ id, s, rows }) => {
      const name = seriesName(s!);
      const book = rows[0]?.teacher?.book;
      const showBook = book && !normName(name).includes(normName(book).replace(/^ד"ה\s*/, ''));
      const href = ctx.href('site:series', () => true, { series: id });
      const meta = [showBook ? dt(book) : '', trackTag(ctx, seriesTrack(rows)), oneTeacher(ctx, ctx.statsHtml(rows))].filter(Boolean).join(SEP);
      const no = seriesNo(s!);
      const inner = `<span class="t-no" aria-hidden="true">${no ?? ''}</span><span class="g-ser-main"><span class="g-ser-t" dir="auto">${esc(name)}</span><span class="g-ser-meta">${meta}</span></span>`;
      return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
    });
    const extra = links.length ? `<p class="t-tools">${links.map((l) => `<a class="ms-btn" href="${esc(ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>` : '';
    const sub = `${c.sub ? `${ctx.b(c.sub)}${SEP}` : ''}${oneTeacher(ctx, ctx.statsHtml(c.rows))}`;
    return `${pageHead(ctx, collectionTitle(ctx, c), sub)}${extra}<ol class="g-series">${li.join('')}</ol>`;
  },
};
export default collection;
