/**
 * rambam's Sefer HaMitzvos shelf (`/sefer-hamitzvos/`): the classes in the daily cycle's order,
 * each labelled with its mitzvos read from the title (`P159, N323` → positive 159, negative 323),
 * a title filter that searches every page (type `N323`), and on page 1 a mitzvah index (closed):
 * positive 1–248 and negative 1–365, each number linking to the first class on it.
 * The classes carry no tag that divides them, so they run in the cycle's order in runs of 40
 * (closed groups `p-<from>`), each labelled with its first and last mitzvah, over two pages (one
 * page would pass the 450 KB page limit); page 1 says so (`data-paged-why`).
 * params: { where?: expr (default: the Sefer HaMitzvos rows) }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { group, langChips, pagePath, pagerHtml, pageTitle, secAllButton } from '../../../framework/modules/util';
import { crumbs, isShm, parseMitzvos, t, T } from './lib';

interface MPage { all: RecordingDetail[]; page: number; pages: number; split: number }
const RUN = 40;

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
  return `<ol class="rb-mgrid rb-mgrid-${kind}" data-sec-index data-grid="mitzvos">${li.join('')}</ol>`;
}

const mitzvos: ModuleDef = {
  name: 'site:mitzvos',
  pages(route, ctx) {
    const p = route.params ?? {};
    const all = rowsOf(ctx, p['where']);
    const title = route.title ?? { en: T.shm[0], he: T.shm[1] };
    // Two pages, cut at a run boundary near the middle.
    const runs = Math.ceil(all.length / RUN);
    const split = runs > 4 ? Math.ceil(runs / 2) * RUN : all.length;
    const pages = split < all.length ? 2 : 1;
    return Array.from({ length: pages }, (_, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { all, page: i + 1, pages, split } satisfies MPage }));
  },
  render(page, _route, ctx) {
    const { all, page: pg, pages, split } = page.data as MPage;
    const pageOf = (i: number) => (i < split ? 1 : 2);
    let index = '';
    if (pg === 1) {
      // First class on each mitzvah, as a link relative to page 1.
      const first = new Map<string, string>();
      all.forEach((r, i) => {
        const m = parseMitzvos(r.title);
        const href = `${pageOf(i) > 1 ? 'page/2/' : ''}#r${r.id}`;
        for (const n of m.p) if (!first.has(`p${n}`)) first.set(`p${n}`, href);
        for (const n of m.n) if (!first.has(`n${n}`)) first.set(`n${n}`, href);
      });
      const cnt = (k: string, max: number) => [...Array(max).keys()].filter((i) => first.has(`${k}${i + 1}`)).length;
      index = `<details class="rb-mindex"><summary>${t('index')}</summary>`
        + `<h3>${t('positive')} <span class="ms-n">${num(cnt('p', 248))} / 248</span></h3>${grid('p', 248, first)}`
        + `<h3>${t('negative')} <span class="ms-n">${num(cnt('n', 365))} / 365</span></h3>${grid('n', 365, first)}</details>`;
    }
    const filter = `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(T.findMitzvah[0])}" data-he-placeholder="${esc(T.findMitzvah[1])}"></label>`;
    const lo = pg === 1 ? 0 : split;
    const hi = pg === 1 ? split : all.length;
    const ranges: { id: string; from: number; to: number }[] = [];
    for (let f = lo + 1; f <= hi; f += RUN) ranges.push({ id: `p-${f}`, from: f, to: Math.min(hi, f + RUN - 1) });
    const why = pages > 1 && pg === 1 ? `<p class="ms-paged-why" data-paged-why>${ctx.b({ en: 'The classes carry no tag that divides them, and one page would be too large: they continue on page 2.', he: 'לשיעורים אין תיוג שמחלק אותם, ודף אחד היה גדול מדי: הם ממשיכים בדף 2.' })}</p>` : '';
    const shard = pages > 1 ? ` data-ms-shard="${esc(ctx.shard('sefer-hamitzvos', all.map((r) => ctx.rowData(r, label(r)))))}"` : '';
    const ends = (rs: RecordingDetail[]) => [rs[0], rs[rs.length - 1]].map((r) => (r ? label(r)?.[0] ?? '' : '')).filter(Boolean);
    const runs = ranges.map((g) => {
      const rs = all.slice(g.from - 1, g.to);
      const e = ends(rs);
      const title = `${num(g.from)}–${num(g.to)}${e.length ? ` <span class="rb-mrange" dir="ltr">${esc(e.join(' … '))}</span>` : ''}`;
      return group(title, ctx.list(rs, { x: (r) => label(r), toolbar: false, cls: 'ms-list-c' }), { id: g.id, count: rs.length, level: 2, open: ranges.length === 1 });
    }).join('');
    return `${crumbs(ctx, [{ href: null, html: t('shm') }])}${pageHead(ctx, t('shm'), ctx.statsHtml(all, true))}${index}<div class="ms-tools-row">${langChips(ctx, all)}${filter}</div>${why}<p class="ms-secs-bar">${secAllButton(ctx)}</p><div class="ms-shelf" data-ms-filterable${shard} data-ms-queue>${runs}</div>${pagerHtml(ctx, { base: _route.path, page: pg, pages })}`;
  },
};
export default mitzvos;
