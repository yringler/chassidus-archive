/**
 * maamarim's home (maamarim.md): the reading-room front desk.
 * - search-as-you-type over every ד"ה, client-side: the labels are in the page and the
 *   framework's title filter (`data-ms-textfilter` over `[data-ms-filterable] .ms-row-t`)
 *   narrows them, so typing sends no request. Same-label maamarim share one line, one link per year.
 * - doors to the lineage, sefarim and alef-beis indexes;
 * - this week's and the coming occasion's maamarim, loaded from the `/week/:parsha/` page the
 *   site's `today` rule names (the framework's `data-ms-today` loader);
 * - the "most taught" shelf.
 * params: { most?: number (entries on the shelf, default 10) }
 */
import { bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { entry, escText, showsYear, legend, ownerShort, pieces, s, S, sortKey, norm, type PieceInfo } from './lib';
import { scopeLabel } from '../../_lib/headline';

function finder(ctx: SiteCtx): string {
  const byLabel = new Map<string, PieceInfo[]>();
  for (const p of pieces(ctx).values()) byLabel.set(norm(p.label), [...(byLabel.get(norm(p.label)) ?? []), p]);
  const lines = [...byLabel.values()]
    .sort((a, b) => sortKey((a[0] as PieceInfo).label).localeCompare(sortKey((b[0] as PieceInfo).label), 'he'))
    .map((ps) => {
      ps.sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
      const first = ps[0] as PieceInfo;
      // Hrefs are relative to the home page (`m/<key>/`): about 11 KB less over a thousand lines.
      if (ps.length === 1) {
        return `<li class="ms-row"><a class="ms-row-t" href="m/${first.key}/">${escText(first.label)}${first.year && showsYear(first) ? ` <small>${hebYear(first.year)}</small>` : ''}</a></li>`;
      }
      const links = ps.map((p) => `<a href="m/${p.key}/">${escText(p.year ? hebYear(p.year) : ownerShort(ctx, p.owner))}</a>`).join(' ');
      return `<li class="ms-row"><span class="ms-row-t">${escText(first.label)}</span> ${links}</li>`;
    });
  const all = ctx.href('site:alefbeis');
  return `<section class="dh-find"><h2><label for="dh-q">${s('find')}</label></h2>`
    + `<p class="ms-textfilter"><input id="dh-q" type="search" data-ms-textfilter autocomplete="off" placeholder="${esc(S.findPh[0])}" data-he-placeholder="${esc(S.findPh[1])}"></p>`
    + `<p class="ms-note dh-hint">${s('findHint')}${all ? ` <a href="${esc(all)}">${s('alefBeisSub')} <span class="ms-arr" aria-hidden="true">→</span></a>` : ''}</p>`
    // The full list sits in a closed <details> (browsable without JS); typing in the filter shows
    // the matches without opening it (theme.css, ::details-content).
    + `<details class="dh-all"><summary>${bi(`Browse all ${num(lines.length)}`, `עיון בכל ${num(lines.length)}`)}</summary><div class="dh-box" data-ms-filterable><ul class="dh-list" lang="he" dir="rtl">${lines.join('')}</ul></div></details></section>`;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = route.params ?? {};
    const all = [...pieces(ctx).values()];
    const out: string[] = [];
    out.push(`<header class="ms-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${scopeLabel(ctx)}${num(all.length)} ${s('maamarim')} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(all.flatMap((x) => x.rows), true)}</p></header>`);
    out.push(finder(ctx));
    const doors = [
      { mod: 'site:rebbe', t: 'lineage', sub: 'lineageSub' },
      { mod: 'site:sefer', t: 'sefarim', sub: 'sefarimSub' },
      { mod: 'site:alefbeis', t: 'alefBeis', sub: 'alefBeisSub' },
      ...(ctx.model.basiLegani ? [{ mod: 'site:basi', t: 'basi', sub: 'basiSub' }] as const : []),
      { mod: 'site:most', t: 'mostTaught', sub: 'mostTaughtSub' },
    ] as const;
    const cells = doors.map((d) => {
      const href = ctx.routes.find((r) => r.module === d.mod && !r.path.includes(':'));
      return href ? `<li><a class="ms-door" href="${esc(ctx.base + href.path)}"><span class="ms-door-t">${s(d.t)}</span><span class="ms-door-sub">${s(d.sub)}</span></a></li>` : '';
    }).join('');
    out.push(`<nav class="ms-doors"><ul>${cells}</ul></nav>`);
    out.push(`<section class="home-week"><h2>${s('thisWeek')}</h2><div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.t('loadingToday')}</p><p><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${ctx.t('openToday')}</a></p></div></section>`);
    const n = typeof p['most'] === 'number' ? p['most'] : 10;
    const most = all.sort((a, b) => b.speakers.length - a.speakers.length || b.seconds - a.seconds).slice(0, n);
    const mostHref = ctx.routes.find((r) => r.module === 'site:most');
    out.push(`<section class="ms-shelf-mini home-most"><h2>${s('mostTaught')}${mostHref ? ` <a class="ms-more" href="${esc(ctx.base + mostHref.path)}">${ctx.t('all')} <span class="ms-arr" aria-hidden="true">→</span></a>` : ''}</h2>${legend(ctx)}<ul lang="he" dir="rtl" class="cat-list">${most.map((x) => entry(ctx, x, { owner: true })).join('')}</ul></section>`);
    return out.join('');
  },
};
export default home;
