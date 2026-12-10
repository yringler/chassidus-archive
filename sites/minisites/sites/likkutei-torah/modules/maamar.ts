/**
 * likkutei-torah's maamar page: one maamar (piece) of a sefer, every class on it grouped by
 * teacher, each group in class order with a link to the teacher's run through the sefer.
 * Prev / next walk the maamarim in the sefer's order.
 * path: /<sefer>/:section/:piece/ ; params: { sefer } (200 rows a page)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { bySpeaker, chunkGroups, group, need, pagePath, pagerHtml, pageSize, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { pieceHref, pieceName, secName, sectionHref, sefer, teacherHref, type PieceAt, type SectionAt } from './sefer';

interface Data { sec: string; piece: string; chunks: Chunk<number | null>[]; paging: Paging }

const maamar: ModuleDef = {
  name: 'site:maamar',
  pages(route, ctx) {
    const p = route.params ?? {};
    const sf = sefer(ctx, need(p, 'sefer', 'site:maamar'));
    const size = pageSize(p);
    return sf.sections.flatMap((at) => at.pieces.filter((pc) => pc.rows.length).flatMap((pc) => {
      const base = route.path.replace(':section', at.def.key).replace(':piece', pc.key);
      const groups = bySpeaker(pc.rows).map(([sp, rows]) => ({ group: sp, rows }));
      const pages = chunkGroups(ctx, groups, size);
      return pages.map((chunks, n) => ({
        path: pagePath(base, n + 1),
        vars: { section: at.def.key, piece: pc.key },
        title: pageTitle({ he: pc.label, en: pc.label }, n + 1),
        data: { sec: at.def.key, piece: pc.key, chunks, paging: { base, page: n + 1, pages: pages.length } } satisfies Data,
      }));
    }));
  },
  render(page, route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:maamar'));
    const { sec, piece, chunks, paging } = page.data as Data;
    const at = sf.sections.find((s) => s.def.key === sec) as SectionAt;
    const pc = at.pieces.find((x) => x.key === piece) as PieceAt;
    const key = sf.def.key;
    const crumb = `<p class="lt-crumb"><a href="${esc(`${ctx.base}/${key}/`)}">${ctx.b(sf.def.name)}</a> · <a href="${esc(sectionHref(ctx, key, at.def))}">${secName(at.def)}</a></p>`;
    const count = (sp: number | null) => pc.rows.filter((r: RecordingDetail) => r.speaker_id === sp).length;
    const body = chunks.map((c) => {
      const run = c.group !== null && !c.cont ? `<a class="lt-run" href="${esc(teacherHref(ctx, c.group))}"><span class="ui-en">his classes through the sefer</span><span class="ui-he" lang="he" dir="rtl">כל שיעוריו על הספר</span> →</a>` : '';
      const t = `${ctx.speakerHtml(c.group)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      // `#t<speaker>`: the section page's per-teacher counts open this group.
      const anchor = c.group !== null && !c.cont ? `<span id="t${c.group}"></span>` : '';
      return anchor + group(t, ctx.list(c.rows, { toolbar: false }) + run, { count: count(c.group), sp: c.group });
    }).join('');
    // Prev / next over every maamar of the sefer with recordings, in order.
    const flat: [SectionAt, PieceAt][] = sf.sections.flatMap((s) => s.pieces.filter((x) => x.rows.length).map((x) => [s, x] as [SectionAt, PieceAt]));
    const i = flat.findIndex(([, x]) => x === pc);
    const nav = (j: number) => {
      const f = flat[j];
      return f ? { href: pieceHref(ctx, key, f[0].def, f[1]), label: pieceName(f[1]) } : null;
    };
    const playAll = pc.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const sub = ctx.statsHtml(pc.rows, true);
    return `${crumb}${pageHead(ctx, pieceName(pc), sub)}<div class="lt-maamar" data-ms-queue>${playAll}${body}</div>${pagerHtml(ctx, paging)}${prevNext(ctx, nav(i - 1), nav(i + 1))}`;
  },
};
export default maamar;
