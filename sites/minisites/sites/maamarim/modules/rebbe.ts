/**
 * maamarim's lineage view (maamarim.md, "Lineage view"), the collection's "Rebbeim" axis.
 * - Without `:rebbe`: the seven Rebbeim in order, each with his maamarim, recordings and hours.
 * - With `:rebbe`: one Rebbe's maamarim by year, on a year axis; maamarim with no year are
 *   grouped by the sefer they belong to. Paged at year boundaries past about 100 KB.
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, pagePath, pagerHtml, pageTitle, secAllButton, type Paging } from '../../../framework/modules/util';
import { entry, hrs, legend, pieces, REBBEIM, s, sidKey, sortKey, yearHtml, type PieceInfo } from './lib';

const BUDGET = 100 * 1024;

function ofRebbe(ctx: SiteCtx, rb: string): PieceInfo[] {
  return [...pieces(ctx).values()].filter((p) => p.rebbe === rb);
}

interface Block { key: string; head: string; html: string; n: number }

function blocks(ctx: SiteCtx, rb: string): Block[] {
  return ctx.cache(`maamarim:rebbe:${rb}`, () => {
    const ps = ofRebbe(ctx, rb);
    const byYear = new Map<number, PieceInfo[]>();
    const undated = new Map<string, PieceInfo[]>();
    for (const p of ps) {
      if (p.year) byYear.set(p.year, [...(byYear.get(p.year) ?? []), p]);
      else undated.set(p.owner ?? '', [...(undated.get(p.owner ?? '') ?? []), p]);
    }
    const sorted = (l: PieceInfo[]) => l.sort((a, b) => sortKey(a.label).localeCompare(sortKey(b.label), 'he'));
    const out: Block[] = [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([y, l]) => ({
      key: `y${y}`,
      head: yearHtml(y),
      n: l.length,
      html: group(yearHtml(y), `<ul lang="he" dir="rtl" class="cat-list cat-cols">${sorted(l).map((p) => entry(ctx, p)).join('')}</ul>`, { id: `y${y}`, count: l.length, open: false, cls: 'rb-year' }),
    }));
    for (const [owner, l] of [...undated.entries()].sort((a, b) => b[1].length - a[1].length)) {
      const head = owner && owner !== rb ? ctx.subjectHtml(owner) : s('noYear');
      const key = `w-${owner ? sidKey(owner) : 'none'}`;
      out.push({ key, head, n: l.length, html: group(head, `<ul lang="he" dir="rtl" class="cat-list cat-cols">${sorted(l).map((p) => entry(ctx, p)).join('')}</ul>`, { id: key, count: l.length, open: false, cls: 'rb-year' }) });
    }
    return out;
  });
}

function paged(ctx: SiteCtx, rb: string): Block[][] {
  return ctx.cache(`maamarim:rebbe-pages:${rb}`, () => {
    const pages: Block[][] = [];
    let cur: Block[] = [];
    let bytes = 0;
    for (const b of blocks(ctx, rb)) {
      const n = Buffer.byteLength(b.html);
      if (cur.length && bytes + n > BUDGET) {
        pages.push(cur);
        cur = [];
        bytes = 0;
      }
      cur.push(b);
      bytes += n;
    }
    if (cur.length) pages.push(cur);
    return pages;
  });
}

interface RebbePage { rb: string; paging: Paging }

const rebbe: ModuleDef = {
  name: 'site:rebbe',
  pages(route, ctx) {
    const title = route.title ?? { en: 'The Rebbeim', he: 'רבותינו נשיאינו' };
    if (!route.path.includes(':rebbe')) return [{ path: route.path, vars: {}, title }];
    return REBBEIM.filter((rb) => ofRebbe(ctx, rb).length).flatMap((rb) => {
      const sub = ctx.subject(rb);
      const t = { en: sub?.label_en ?? rb, he: sub?.label_he ?? rb };
      const base = route.path.replace(':rebbe', sidKey(rb));
      const pg = paged(ctx, rb);
      return pg.map((_, i) => ({ path: pagePath(base, i + 1), vars: { rebbe: sidKey(rb) }, title: pageTitle(t, i + 1), data: { rb, paging: { base, page: i + 1, pages: pg.length } } satisfies RebbePage }));
    });
  },
  render(page, route, ctx) {
    if (!page.data) {
      const items = REBBEIM.map((rb, i) => {
        const ps = ofRebbe(ctx, rb);
        const rows = ps.reduce((a, p) => a + p.rows.length, 0);
        const secs = ps.reduce((a, p) => a + p.seconds, 0);
        const years = ps.map((p) => p.year).filter((y): y is number => !!y);
        const span = years.length ? `<span class="ln-span">${yearHtml(Math.min(...years))}–${yearHtml(Math.max(...years))}</span>` : '';
        const href = ps.length ? ctx.href('site:rebbe', () => true, { rebbe: sidKey(rb) }) : null;
        const name = `<span class="ln-name">${ctx.subjectHtml(rb)}</span>`;
        const meta = ps.length
          ? `<span class="ln-meta"><span class="ms-n">${num(ps.length)}</span> ${s('maamarim')} <span class="ms-sep" aria-hidden="true">·</span> <span class="ms-n">${num(rows)}</span> ${ctx.t('recordings')} <span class="ms-sep" aria-hidden="true">·</span> <span class="ms-n">${num(hrs(secs))}</span> ${ctx.t('hours')}</span>`
          : `<span class="ln-meta ms-empty">${ctx.t('missing')}</span>`;
        const inner = `<span class="ln-no">${i + 1}</span>${name}${span}${meta}`;
        return `<li class="ln-item${ps.length ? '' : ' ln-empty'}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      });
      return `${pageHead(ctx, s('lineage'), s('lineageSub'))}<ol class="lineage">${items.join('')}</ol>`;
    }
    const { rb, paging } = page.data as RebbePage;
    const ps = ofRebbe(ctx, rb);
    const pg = paged(ctx, rb);
    const mine = pg[paging.page - 1] ?? [];
    // The year axis: every block as a bar, linking to its page and anchor.
    const max = Math.max(1, ...blocks(ctx, rb).map((b) => b.n));
    const axis = pg.flatMap((bs, i) => bs.map((b) => {
      const href = i + 1 === paging.page ? `#${b.key}` : `${ctx.base}${pagePath(paging.base, i + 1)}#${b.key}`;
      return `<li><a href="${esc(href)}"><span class="ms-tl-y">${b.head}</span><span class="ms-tl-bar" aria-hidden="true" style="--w:${((b.n / max) * 100).toFixed(1)}%"></span><span class="ms-n">${num(b.n)}</span></a></li>`;
    })).join('');
    const rows = ps.reduce((a, p) => a + p.rows.length, 0);
    const sub = `${num(ps.length)} ${s('maamarim')} <span class="ms-sep" aria-hidden="true">·</span> ${num(rows)} ${ctx.t('recordings')}`;
    const up = ctx.routes.find((r) => r.module === 'site:rebbe' && !r.path.includes(':'));
    const back = up ? `<p class="ms-note"><a href="${esc(ctx.base + up.path)}"><span class="ms-arr" aria-hidden="true">←</span> ${s('lineage')}</a></p>` : '';
    return `${back}${pageHead(ctx, ctx.subjectHtml(rb), sub)}<details class="rb-axis"${paging.page === 1 ? ' open' : ''}><summary>${ctx.t('year')}</summary><ol class="ms-timeline" data-sec-index>${axis}</ol></details>${legend(ctx)}${secAllButton(ctx)}${paging.pages > 1 && paging.page === 1 ? `<p class="ms-note" data-paged-why>${s('rebbePaged')}</p>` : ''}<div class="ms-secs-grid">${mine.map((b) => b.html).join('')}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default rebbe;
