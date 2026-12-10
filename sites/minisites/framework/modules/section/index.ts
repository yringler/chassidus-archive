/**
 * section: one section of a work — its recordings grouped by speaker, then series, in part order.
 * route path has `:n`, the section key (numeric tail, ASCII tail, or subject slug).
 * params: { work: sid (the parent), group?: "speaker" | "series" | "none", page_size?: 75 }
 * If the visitor chose "my teacher" (course `my_teacher`), his group comes first, open.
 * A section with more rows than page_size is split at /page/2/ … (groups continue across pages).
 */
import type { RecordingDetail, Subject } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { bigNumber, bySeries, bySpeaker, chunkGroups, group, langChips, need, numericTail, pagePath, pagerHtml, pageSize, pageTitle, rowsUnder, seriesTitle, sortInClass, str, type Chunk, type Paging, type Params } from '../util';

function sections(ctx: SiteCtx, work: string): Subject[] {
  return ctx.cache(`sections:${work}`, () => {
    const s = ctx.subject(work);
    if (!s) throw new Error(`module section: subject ${work} is not in subjects.json`);
    const kids = [...(ctx.model.children.get(s.i) ?? [])];
    kids.sort((a, b) => {
      const na = numericTail(a.sid);
      const nb = numericTail(b.sid);
      if ((na === null) !== (nb === null)) return na === null ? -1 : 1;
      return (na ?? a.ord) - (nb ?? b.ord);
    });
    return kids.filter((k) => rowsUnder(ctx, ctx.rows, k.sid).length > 0);
  });
}

/** A run of rows under one speaker (or none) and one series (or none). */
interface Seg { sp: number | null | undefined; series: string | null | undefined; subheads: boolean }
interface SectionPage { sid: string; rows: RecordingDetail[]; chunks: Chunk<Seg>[]; paging: Paging }

function segments(rows: RecordingDetail[], mode: string): { group: Seg; rows: RecordingDetail[] }[] {
  if (mode === 'none') return [{ group: { sp: undefined, series: undefined, subheads: false }, rows: sortInClass(rows) }];
  if (mode === 'series') return bySeries(rows).map(([id, rs]) => ({ group: { sp: undefined, series: id, subheads: false }, rows: sortInClass(rs) }));
  return bySpeaker(rows).flatMap(([sp, rs]) => {
    const ser = bySeries(rs);
    return ser.map(([id, xs]) => ({ group: { sp, series: id, subheads: ser.length > 1 }, rows: sortInClass(xs) }));
  });
}

/** Every row of the section in page order. */
function chunksAll(rows: RecordingDetail[], mode: string): RecordingDetail[] {
  return segments(rows, mode).flatMap((g) => g.rows);
}

const section: ModuleDef = {
  name: 'section',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const work = need(p, 'work', 'section');
    if (!route.path.includes(':n')) throw new Error(`module section: path ${route.path} needs :n`);
    const size = pageSize(p);
    const mode = str(p, 'group') ?? 'speaker';
    return sections(ctx, work).flatMap((s) => {
      const base = route.path.replace(':n', ctx.sectionKey(s.sid));
      const rows = rowsUnder(ctx, ctx.rows, s.sid);
      const pages = chunkGroups(ctx, segments(rows, mode), size);
      const title = { he: s.label_he ?? s.sid, en: s.label_en ?? s.label_he ?? s.sid };
      return pages.map((chunks, i) => ({
        path: pagePath(base, i + 1),
        vars: { n: ctx.sectionKey(s.sid) },
        title: pageTitle(title, i + 1),
        data: { sid: s.sid, rows, chunks, paging: { base, page: i + 1, pages: pages.length } } satisfies SectionPage,
      }));
    });
  },
  render(page, route, ctx) {
    const p = route.params ?? {};
    const work = need(p, 'work', 'section');
    const { sid, rows, chunks, paging } = page.data as SectionPage;
    const sibs = sections(ctx, work);
    const i = sibs.findIndex((s) => s.sid === sid);
    const link = (s: Subject | undefined) =>
      s ? { href: ctx.base + route.path.replace(':n', ctx.sectionKey(s.sid)), label: ctx.subjectHtml(s.sid) } : null;
    const n = numericTail(sid);
    const head = pageHead(ctx, `${n !== null ? `<span class="ms-bignum">${bigNumber(n, sid)}</span> ` : ''}${ctx.subjectHtml(sid)}`, ctx.statsHtml(rows, true));
    const serTitle = (id: string | null) => (id && ctx.model.series.get(id) ? seriesTitle(ctx, ctx.model.series.get(id)!) : ctx.t('other'));
    const total = (pred: (r: RecordingDetail) => boolean) => rows.filter(pred).length;
    let body = '';
    // Consecutive chunks of one speaker share a group.
    for (let k = 0; k < chunks.length; ) {
      const c = chunks[k] as Chunk<Seg>;
      if (c.group.sp === undefined) {
        body += c.group.series === undefined
          ? ctx.list(c.rows)
          : group(serTitle(c.group.series), ctx.list(c.rows), { count: total((r) => r.series_id === c.group.series) });
        k++;
        continue;
      }
      const sp = c.group.sp;
      let inner = '';
      while (k < chunks.length && (chunks[k] as Chunk<Seg>).group.sp === sp) {
        const x = chunks[k] as Chunk<Seg>;
        inner += x.group.subheads
          ? `<div class="ms-sub"><h3 class="ms-subhead">${serTitle(x.group.series ?? null)}</h3>${ctx.list(x.rows, { toolbar: false })}</div>`
          : ctx.list(x.rows, { toolbar: false });
        k++;
      }
      body += group(ctx.speakerHtml(sp), inner, { count: total((r) => r.speaker_id === sp), cls: 'ms-group-sp', sp });
    }
    const pageRows = chunks.flatMap((c) => c.rows);
    // Paged: chips filter every page through a data shard (as on a paged shelf), counts are the section's.
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(`section-${paging.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`, chunksAll(rows, str(p, 'group') ?? 'speaker').map((r) => ctx.rowData(r))))}"` : '';
    return `${head}${langChips(ctx, paging.pages > 1 ? rows : pageRows)}<div class="ms-groups" data-ms-queue data-ms-filterable${shard}>${pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${body}</div>${pagerHtml(ctx, paging)}${prevNext(ctx, link(sibs[i - 1]), link(sibs[i + 1]))}`;
  },
};

export default section;
