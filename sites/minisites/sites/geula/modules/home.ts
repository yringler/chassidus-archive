/**
 * geula `site:home` (geula.md, "dawn"): a tall, airy page with one item in the centre (today's
 * piece, loaded by the framework's today box from /geula/_/data/today.json, see daily.ts), the
 * two depths (קצר / עיון), then the three bands (the Rebbe's own words, the maamarim, English)
 * and the side shelves, in soft translucent cards.
 * params:
 *   depths: [{href, label, sub, where?}]   the short / in-depth switch
 *   bands:  [{href, label, sub, where?, limit?}]  a band shows its first `limit` rows (default 0)
 *   side:   [{href, label, sub}]           side shelves (counts are the target pages')
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { scopeHtml } from '../../_lib/headline';

interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown; limit?: number }
const B = (en: string, he: string) => `<span class="ui-en">${en}</span><span class="ui-he" lang="he" dir="rtl">${he}</span>`;

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = route.params ?? {};
    const list = (k: string) => (Array.isArray(p[k]) ? p[k] : []) as Door[];
    const url = (h: string) => esc(ctx.base + h);
    const out: string[] = [];
    out.push(`<header class="ms-hero dawn-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${scopeHtml(ctx, ctx.rows)}</p></header><div class="horizon" aria-hidden="true"></div>`);
    out.push(`<section class="daily-box" aria-labelledby="daily-h"><h2 id="daily-h" class="ms-vh">${B("Today's piece", 'הקטע היומי')}</h2><div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.t('loadingToday')}</p><p class="daily-fallback"><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${B("Open today's piece", 'לקטע היומי')}</a></p></div></section>`);
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);
    const card = (d: Door, cls: string) => {
      const rows = d.where !== undefined ? ctx.filter(ctx.rows, d.where) : [];
      return `<li><a class="${cls}" href="${url(d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}${rows.length ? `<span class="ms-door-n">${ctx.statsHtml(rows)}</span>` : ''}</a></li>`;
    };
    const depths = list('depths');
    if (depths.length) out.push(`<nav class="depths" aria-label="depth"><ul>${depths.map((d) => card(d, 'depth')).join('')}</ul></nav>`);
    // The bands and the side doors two to a row on a wide screen (check:heights, 2026-12-14).
    out.push('<div class="bands">');
    for (const d of list('bands')) {
      const rows = d.where !== undefined ? ctx.filter(ctx.rows, d.where) : [];
      const n = d.limit ?? 0;
      const head = `<h2><a href="${url(d.href)}">${ctx.b(d.label)}</a></h2>${d.sub ? `<p class="band-sub">${ctx.b(d.sub)}</p>` : ''}`;
      const body = n > 0 && rows.length ? ctx.list(rows.slice(0, n), { toolbar: false }) : '';
      out.push(`<section class="band">${head}${rows.length ? `<p class="band-n">${ctx.statsHtml(rows, true)}</p>` : ''}${body}<p class="band-more"><a href="${url(d.href)}">${B('Open', 'לכל השיעורים')} <span class="arr" aria-hidden="true">→</span></a></p></section>`);
    }
    const side = list('side');
    if (side.length) out.push(`<section class="side"><h2>${B('Around the subject', 'נושאים קרובים')}</h2><nav class="ms-doors"><ul>${side.map((d) => card(d, 'ms-door')).join('')}</ul></nav></section>`);
    out.push('</div>');
    return out.join('');
  },
};
export default home;
