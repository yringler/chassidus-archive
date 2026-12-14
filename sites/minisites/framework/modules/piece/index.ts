/**
 * piece: one maamar — the source recording first, then every class on it, by teacher.
 * params:
 *   where?: expr
 *   source_speaker?: 87      whose recording is "the source"
 *   min?: 1                  pieces with fewer canonical rows in the selection are left out
 *   outline?: [levels]       a piece with over 400 rows becomes an outline (framework/modules/
 *                            outline.ts; default speaker, series, decade, year); up to 400 rows:
 *                            200 a page at /page/2/.
 * Without `:piece` in the path: the list of pieces with counts (200 per page).
 */
import type { Piece, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../outline';
import { bySpeaker, chunkGroups, chunkList, group, hebYear, INDEX_SIZE, numParam, pagePath, pagerHtml, PAGE_SIZE, pageTitle, runSections, sortInClass, type Chunk, type Paging, type Params } from '../util';

type G = number | null | 'source';
interface PiecePage { sid: string; rows: RecordingDetail[]; chunks: Chunk<G>[]; paging: Paging; trail: Crumb[]; label: string | null; unsplit?: boolean }
interface IndexPage { items: [string, RecordingDetail[]][]; paging: Paging }

function indexItems(ctx: SiteCtx, p: Params): [string, RecordingDetail[]][] {
  const min = numParam(p, 'min', 1);
  return [...pieceRows(ctx, p).entries()].filter(([, rs]) => rs.length >= min).sort((a, b) => b[1].length - a[1].length);
}

function pieceRows(ctx: SiteCtx, p: Params): Map<string, RecordingDetail[]> {
  return ctx.cache(`pieces:${JSON.stringify(p['where'] ?? null)}`, () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, p['where'])) if (r.piece_sid) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    return m;
  });
}

function key(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

function label(ctx: SiteCtx, sid: string): string {
  const pc: Piece | undefined = ctx.model.pieces.get(sid);
  const s = ctx.subject(sid);
  const t = pc?.label_he ?? s?.label_he ?? s?.label_en ?? sid;
  return `<span dir="auto">${esc(t)}</span>${pc?.year ? ` <span class="ms-year" lang="he" dir="rtl">${hebYear(pc.year)}</span>` : ''}`;
}

const piece: ModuleDef = {
  name: 'piece',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const title = route.title ?? { he: 'מאמרים', en: 'Maamarim' };
    if (!route.path.includes(':piece')) {
      const pages = chunkList(indexItems(ctx, p), INDEX_SIZE);
      return pages.map((items, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { items, paging: { base: route.path, page: i + 1, pages: pages.length } } satisfies IndexPage }));
    }
    const min = numParam(p, 'min', 1);
    const src = numParam(p, 'source_speaker', 87);
    const size = PAGE_SIZE;
    const levels = outlineLevels(ctx, p, ['speaker', 'series', 'decade', 'year']);
    return [...pieceRows(ctx, p).entries()].filter(([, rs]) => rs.length >= min).flatMap(([sid, all]) => {
      const s = ctx.subject(sid);
      const t = ctx.model.pieces.get(sid)?.label_he ?? s?.label_he ?? sid;
      return outlinePages(ctx, all, {
        path: route.path.replace(':piece', key(ctx, sid)),
        title: { he: t, en: s?.label_en ?? t },
        vars: { piece: key(ctx, sid) },
        levels,
        stamp: { sid },
        leaf: (rows, at) => {
          const groups: { group: G; rows: RecordingDetail[] }[] = [
            { group: 'source', rows: sortInClass(rows.filter((r) => r.speaker_id === src)) },
            ...bySpeaker(rows.filter((r) => r.speaker_id !== src)).map(([sp, rs]) => ({ group: sp as G, rows: sortInClass(rs) })),
          ];
          const pages = chunkGroups(ctx, groups, size);
          return pages.map((chunks, i) => ({
            path: pagePath(at.path, i + 1),
            vars: at.vars,
            title: pageTitle(at.title, i + 1),
            data: { sid, rows, chunks, paging: { base: at.path, page: i + 1, pages: pages.length }, trail: at.trail, label: at.label, unsplit: at.unsplit === true } satisfies PiecePage,
          }));
        },
      });
    });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (isOutline(page.data)) return renderOutline(ctx, page);
    if (!route.path.includes(':piece')) {
      const ix = page.data as IndexPage;
      const items = ix.items.map(([sid, rs]) => {
        const href = ctx.href('piece', () => true, { piece: key(ctx, sid) });
        const inner = `<span class="ms-idx-t">${label(ctx, sid)}</span> <span class="ms-n">${num(rs.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
      });
      return pageHead(ctx, ctx.b(route.title ?? { he: 'מאמרים', en: 'Maamarim' })) + (items.length ? `<ul class="ms-index">${items.join('')}</ul>` : '') + pagerHtml(ctx, ix.paging);
    }
    const { sid, rows, chunks, paging, trail, unsplit, label: sub } = page.data as PiecePage;
    const source = chunks.filter((c) => c.group === 'source').flatMap((c) => c.rows);
    const classes = chunks.filter((c) => c.group !== 'source');
    const pc = ctx.model.pieces.get(sid);
    const owner = pc?.owner ? `<p class="ms-sub">${ctx.subjectHtml(pc.owner)}</p>` : '';
    const srcHtml = source.length ? `<section class="ms-piece-source"><h2>${ctx.t('source_recording')}</h2>${ctx.list(source, { toolbar: false })}</section>` : '';
    const cls = classes.length
      ? `<section class="ms-piece-classes"><h2>${ctx.t('classes')}</h2>${classes.map((c) => group(ctx.speakerHtml(c.group as number | null), runSections(ctx, c.rows, (rs) => ctx.list(rs, { toolbar: false }), { id: `p${c.group ?? 'x'}-` }), { count: rows.filter((r) => r.speaker_id === c.group).length })).join('')}</section>`
      : '';
    return `${pageHead(ctx, `${label(ctx, sid)}${sub ? ` · ${sub}` : ''}`, ctx.statsHtml(rows, true))}${trailHtml(ctx, trail, unsplit)}${owner}<div class="ms-piece" data-ms-queue>${srcHtml}${cls}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default piece;
