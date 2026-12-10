/**
 * rambam's Sefer HaMitzvos shelf (`/sefer-hamitzvos/`): the classes in the daily cycle's order,
 * each labelled with its mitzvos read from the title (`P159, N323` → positive 159, negative 323),
 * a title filter that searches every page (type `N323`), and on page 1 a mitzvah index:
 * positive 1–248 and negative 1–365, each number linking to the first class on it.
 * params: { where?: expr (default: the Sefer HaMitzvos rows) } (200 a page, the framework's size)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { crumbs, isShm, parseMitzvos, t, T } from './lib';

interface MPage { all: RecordingDetail[]; chunks: Chunk<number>[]; paging: Paging; where: Map<string, number> }

function rowsOf(ctx: SiteCtx, where: unknown): RecordingDetail[] {
  return (where === undefined ? ctx.rows.filter(isShm) : ctx.filter(ctx.rows, where)).sort((a, b) => a.o - b.o);
}

function label(r: RecordingDetail): [string, string] | null {
  const m = parseMitzvos(r.title);
  if (!m.p.length && !m.n.length) return null;
  const en = [...m.p.map((n) => `+${n}`), ...m.n.map((n) => `−${n}`)].join(' ');
  const he = [...m.p.map((n) => `עשה ${hebNum(n)}`), ...m.n.map((n) => `ל״ת ${hebNum(n)}`)].join(' · ');
  return [en, he];
}

function grid(kind: 'p' | 'n', max: number, first: Map<string, string>): string {
  const li: string[] = [];
  for (let n = 1; n <= max; n++) {
    const href = first.get(`${kind}${n}`);
    li.push(href ? `<li><a href="${esc(href)}">${n}</a></li>` : `<li class="off">${n}</li>`);
  }
  return `<ol class="rb-mgrid rb-mgrid-${kind}">${li.join('')}</ol>`;
}

const mitzvos: ModuleDef = {
  name: 'site:mitzvos',
  pages(route, ctx) {
    const p = route.params ?? {};
    const all = rowsOf(ctx, p['where']);
    const pages = chunkGroups(ctx, [{ group: 0, rows: all }], pageSize(p));
    const where = new Map<string, number>();
    pages.forEach((c, i) => c.forEach((x) => x.rows.forEach((r) => where.set(r.id, i + 1))));
    const labels = pages.map((c) => {
      const r = c[0]?.rows[0];
      const l = r ? label(r) : null;
      return l ? `<span dir="ltr">${esc(l[0])}</span>` : '';
    });
    const title = route.title ?? { en: T.shm[0], he: T.shm[1] };
    return pages.map((chunks, i) => ({
      path: pagePath(route.path, i + 1),
      vars: {},
      title: pageTitle(title, i + 1),
      data: { all, chunks, paging: { base: route.path, page: i + 1, pages: pages.length, labels }, where } satisfies MPage,
    }));
  },
  render(page, _route, ctx) {
    const { all, chunks, paging, where } = page.data as MPage;
    const rows = chunks.flatMap((c) => c.rows);
    let index = '';
    if (paging.page === 1) {
      // First class on each mitzvah, as a link relative to page 1.
      const first = new Map<string, string>();
      for (const r of all) {
        const m = parseMitzvos(r.title);
        const pg = where.get(r.id) ?? 1;
        const href = `${pg > 1 ? `page/${pg}/` : ''}#r${r.id}`;
        for (const n of m.p) if (!first.has(`p${n}`)) first.set(`p${n}`, href);
        for (const n of m.n) if (!first.has(`n${n}`)) first.set(`n${n}`, href);
      }
      const cnt = (k: string, max: number) => [...Array(max).keys()].filter((i) => first.has(`${k}${i + 1}`)).length;
      index = `<details class="rb-mindex" open><summary>${t('index')}</summary>`
        + `<h3>${t('positive')} <span class="ms-n">${num(cnt('p', 248))} / 248</span></h3>${grid('p', 248, first)}`
        + `<h3>${t('negative')} <span class="ms-n">${num(cnt('n', 365))} / 365</span></h3>${grid('n', 365, first)}</details>`;
    }
    const filter = `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(T.findMitzvah[0])}" data-he-placeholder="${esc(T.findMitzvah[1])}"></label>`;
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard('sefer-hamitzvos', all.map((r) => ctx.rowData(r, label(r)))))}"` : '';
    return `${crumbs(ctx, [{ href: null, html: t('shm') }])}${pageHead(ctx, t('shm'), ctx.statsHtml(all, true))}${index}<div class="ms-tools-row">${langChips(ctx, all)}${filter}</div><div class="ms-shelf" data-ms-filterable${shard} data-ms-queue>${ctx.list(rows, { x: (r) => label(r) })}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default mitzvos;
