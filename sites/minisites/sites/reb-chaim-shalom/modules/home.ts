/**
 * The home page: the framework `home` hero (archive total, this collection), then
 *   start:    [{tanya: true | work: sid | piece: sid, label, sub?}]   "Start here": his last full Tanya cycle (the latest
 *             year in which every part has a pass), a sefer page, one maamar
 *             then the site's study guides, when the build has any (framework `guide`)
 *   programs: [{key, href, label, sub?, where?, categories?}]       the program doors, in order; the first that
 *             matches a row owns it (rcs.ts `doorMap`), the last (with neither) takes the rest
 *   years?:   true   a strip of years linking /years/:year/ (rcs.ts `yearOf`)
 *   months?:  true   a strip of months linking /luach/:month/
 *   more?:    [{href, label, sub?}]   smaller links (avoda path, Yiddish, about), each with its page's count when known
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { guideShelf } from '../../../framework/modules/guide/index';
import home from '../../../framework/modules/home/index';
import { monthName, MONTH_ORDER } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { pieceKey } from './maamarim';
import { routeRowsAt } from './rows';
import { sefer, seferHref } from './sefarim';
import { lastFullCycle, tanyaYearHref, tanyaYearRows } from './tanya';
import { doorRows, nOf, oneTeacher, params, programs, yearBi, yearOf, yearSpan, type R } from './rcs';

interface StartP { tanya?: boolean; work?: string; piece?: string; label: Bilingual; sub?: Bilingual }

const rcHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages({ ...route, params: { continue: true } }, ctx),
  render(page, route, ctx) {
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    let html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, { ...route, params: { continue: true } }, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const p = params(route);
    const blocks: string[] = [];

    const start = (p['start'] ?? []) as StartP[];
    if (start.length) {
      const items = start.map((s, i) => {
        let href: string | null = null;
        let what = '';
        let rows: R[] = [];
        if (s.tanya) {
          const y = lastFullCycle(ctx);
          if (y === null) throw new Error('site:home: no full Tanya cycle in the data');
          href = tanyaYearHref(ctx, y);
          rows = tanyaYearRows(ctx, y);
          what = `${ctx.b({ en: 'Tanya', he: 'תניא' })} ${ctx.b(yearBi(y))}`;
        } else if (s.work) {
          href = seferHref(ctx, s.work);
          rows = sefer(ctx, s.work)?.rows ?? [];
          if (!href || !rows.length) throw new Error(`site:home: start work ${s.work} has no sefer page`);
          what = ctx.subjectHtml(s.work);
        } else if (s.piece) {
          rows = ctx.rows.filter((r) => r.piece_sid === s.piece);
          if (!rows.length) throw new Error(`site:home: start piece ${s.piece} has no rows`);
          href = ctx.href('site:piece', () => true, { piece: pieceKey(ctx, s.piece) });
          what = `<span dir="auto">${esc(ctx.model.pieces.get(s.piece)?.label_he ?? s.piece)}</span>`;
        }
        const inner = `<span class="rc-start-n" aria-hidden="true">${i + 1}</span><span class="rc-start-t">${ctx.b(s.label)}</span>${s.sub ? `<span class="rc-start-sub">${ctx.b(s.sub)}</span>` : ''}<span class="rc-start-c">${what}</span><span class="ms-n">${ctx.statsHtml(rows)}</span>`;
        return `<li>${href ? `<a class="rc-start" href="${esc(href)}">${inner}</a>` : `<span class="rc-start">${inner}</span>`}</li>`;
      }).join('');
      blocks.push(`<section class="rc-home-start"><h2>${ctx.b({ en: 'Start here', he: 'להתחיל כאן' })}</h2><ol class="rc-starts">${items}</ol></section>`);
    }

    blocks.push(guideShelf(ctx, { list: 'rcs-doors rcs-guides', card: 'rcs-door', title: 'rcs-door-t', sub: 'rcs-door-sub' }));

    const order = (p['door_order'] ?? []) as string[];
    const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
    const doors = [...programs(ctx)].sort((a, b) => rank(a.key) - rank(b.key)).map((pr) => {
      const rs = doorRows(ctx, pr.key);
      if (!rs.length) return '';
      return `<li><a class="rcs-door" href="${esc(ctx.base + pr.href)}"><span class="rcs-door-t">${ctx.b(pr.label)}</span>${pr.sub ? `<span class="rcs-door-sub">${ctx.b(pr.sub)}</span>` : ''}${nOf(ctx, rs)} ${yearSpan(ctx, rs)}</a></li>`;
    }).join('');
    blocks.push(`<nav class="rcs-home-doors" aria-label="programs"><h2>${ctx.b({ en: 'His shiurim', he: 'השיעורים שלו' })}</h2><ol class="rcs-doors">${doors}</ol></nav>`);

    if (p['years']) {
      const m = new Map<number, number>();
      for (const r of ctx.rows) {
        const y = yearOf(r);
        if (y !== null) m.set(y, (m.get(y) ?? 0) + 1);
      }
      const ys = [...m].sort((a, b) => a[0] - b[0]).map(([y, n]) => `<li><a href="${esc(ctx.href('site:years', () => true, { year: String(y) }) ?? '#')}"><span class="rcs-strip-t">${ctx.b(yearBi(y))}</span><span class="ms-n">${num(n)}</span></a></li>`).join('');
      const all = ctx.href('site:years', (q) => typeof q['own'] === 'object');
      blocks.push(`<section class="rcs-strip"><h2>${all ? `<a href="${esc(all)}">${ctx.b({ en: 'By year', he: 'לפי שנה' })}</a>` : ctx.b({ en: 'By year', he: 'לפי שנה' })}</h2><ol>${ys}</ol></section>`);
    }
    if (p['months']) {
      const lr = ctx.routes.find((x) => x.module === 'site:luach' && !x.path.includes(':'));
      const ms = MONTH_ORDER.map((mm) => {
        const h = ctx.href('site:luach', () => true, { month: mm });
        return h && lr ? `<li data-mm="${mm}"><a href="${esc(h)}"><span class="rcs-strip-t">${ctx.b(monthName(ctx, mm))}</span></a></li>` : '';
      }).join('');
      const all = lr ? ctx.base + lr.path : null;
      blocks.push(`<section class="rcs-strip rcs-strip-m"><h2>${all ? `<a href="${esc(all)}">${ctx.b({ en: 'Through the year', he: 'במעגל השנה' })}</a>` : ''}</h2><ol>${ms}</ol></section>`);
    }
    const more = (p['more'] ?? []) as { href: string; label: Bilingual; sub?: Bilingual }[];
    if (more.length) {
      const items = more.map((m) => {
        const rs = routeRowsAt(ctx, m.href);
        return `<li><a href="${esc(ctx.base + m.href)}"><span class="rcs-more-t">${ctx.b(m.label)}</span>${m.sub ? `<span class="rcs-door-sub">${ctx.b(m.sub)}</span>` : ''}${rs ? nOf(ctx, rs) : ''}</a></li>`;
      }).join('');
      blocks.push(`<nav class="rcs-more" aria-label="more"><ul>${items}</ul></nav>`);
    }
    // After the hero.
    const at = html.indexOf('</header>', html.indexOf('class="ms-hero"'));
    html = at >= 0 ? html.slice(0, at + 9) + blocks.join('') + html.slice(at + 9) : blocks.join('') + html;
    return html;
  },
};
export default rcHome;
