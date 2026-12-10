/**
 * Pirkei Avos (`/pirkei-avos/`, moadim.md: six chapters, shown in the summer weeks): the six
 * chapters as round cells, then each chapter's recordings, paged. Rows whose section is not one
 * of the six chapters (single-row sections 7–21 in the data) are listed under "Other".
 * params: { work?: "work:pirkei_avos", page_size?: 75 }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { chunkGroups, langChips, numericTail, pagePath, pagerHtml, pageSize, pageTitle, rowsUnder, sortInClass, str, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { hdOf, mmOf, t2, todayIso } from './lib';

interface Seg { n: number | null; head: string }
interface AvosPage { chunks: Chunk<Seg>[]; paging: Paging; pageOf: Map<number, number>; rows: RecordingDetail[]; counts: Map<number, number> }

const avos: ModuleDef = {
  name: 'site:avos',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const work = str(p, 'work') ?? 'work:pirkei_avos';
    const w = ctx.subject(work);
    if (!w) throw new Error(`site:avos: ${work} is not in subjects.json`);
    const rows = rowsUnder(ctx, ctx.rows, work);
    const kids = (ctx.model.children.get(w.i) ?? []).filter((k) => {
      const n = numericTail(k.sid);
      return n !== null && n >= 1 && n <= 6;
    }).sort((a, b) => (numericTail(a.sid) ?? 0) - (numericTail(b.sid) ?? 0));
    const used = new Set<string>();
    const groups: { group: Seg; rows: RecordingDetail[] }[] = [];
    const counts = new Map<number, number>();
    for (const k of kids) {
      const n = numericTail(k.sid) as number;
      const rs = rowsUnder(ctx, rows, k.sid).filter((r) => !used.has(r.id));
      rs.forEach((r) => used.add(r.id));
      counts.set(n, rs.length);
      groups.push({ group: { n, head: ctx.subjectHtml(k.sid) }, rows: sortInClass(rs) });
    }
    const rest = rows.filter((r) => !used.has(r.id));
    if (rest.length) groups.push({ group: { n: null, head: ctx.t('other') }, rows: sortInClass(rest) });
    const chunked = chunkGroups(ctx, groups, pageSize(p));
    const pageOf = new Map<number, number>();
    chunked.forEach((cs, i) => cs.forEach((c) => { if (c.group.n !== null && !pageOf.has(c.group.n)) pageOf.set(c.group.n, i + 1); }));
    const title = route.title ?? { he: w.label_he ?? 'פרקי אבות', en: w.label_en ?? 'Pirkei Avos' };
    const all = groups.flatMap((g) => g.rows);
    return chunked.map((chunks, i): PageSpec => ({
      path: pagePath(route.path, i + 1),
      vars: {},
      title: pageTitle(title, i + 1),
      data: { chunks, paging: { base: route.path, page: i + 1, pages: chunked.length }, pageOf, rows: all, counts } satisfies AvosPage,
    }));
  },
  render(page, _route, ctx) {
    const { chunks, paging, pageOf, rows, counts } = page.data as AvosPage;
    const cells = [...counts.keys()].map((n) => `<li><a href="${esc(`${ctx.base}${pagePath(paging.base, pageOf.get(n) ?? 1)}#ch-${n}`)}"><span class="mo-ch-n"><span class="ui-en">${n}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(n)}</span></span><span class="ms-n">${num(counts.get(n) ?? 0)}</span></a></li>`).join('');
    const head = `<header class="ms-pagehead"><h1>${ctx.b(page.title)}</h1><p class="ms-sub">${t2('Read on the Shabbos afternoons of the summer, a chapter a week, from after Pesach to Rosh Hashana.', 'נאמרים בשבתות הקיץ, פרק בכל שבת, מאחרי פסח ועד ראש השנה.')}</p><p class="ms-sub">${ctx.statsHtml(rows, true)}</p></header>`;
    let body = '';
    for (const c of chunks) {
      const id = c.start === 0 && c.group.n !== null ? ` id="ch-${c.group.n}"` : '';
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      body += `<div class="ms-sub"${id}><h2 class="ms-subhead">${c.group.head}${cont}</h2>${ctx.list(c.rows, { toolbar: false })}</div>`;
    }
    const pageRows = chunks.flatMap((c) => c.rows);
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard('pirkei-avos', rows.map((r) => ctx.rowData(r))))}"` : '';
    const playAll = pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `<div class="mo-avos" data-ms-month="${mmOf(hdOf(todayIso(ctx)))}">${head}<ol class="mo-chapters">${cells}</ol>${langChips(ctx, paging.pages > 1 ? rows : pageRows)}<div class="mo-band" data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}</div>`;
  },
};
export default avos;
