/**
 * paltiel's home: the hero with his own site (Inside Chassidus, from the speaker data; owner decision 2026-12-21), continue listening,
 * the doors (each counts the rows of the page it opens: lib.pageRows), the year as twelve months (rows with an
 * occasion in each month, the visitor's month marked through `data-month`), and the newest classes (by upload day,
 * `class_date.ceiling`).
 * params: doors: [{href, label: {he,en}, sub?: {he,en}}]; newest?: number (default 6)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { speakerSitesHtml } from '../../../build/layout';
import { MONTH_ORDER, secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { checkReach, list, monthLabel, monthOf, newest, occasions, pageRows, params } from './lib';

interface Door { href: string; label: Bilingual; sub?: Bilingual }

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const hero = `<header class="ms-hero pt-hero"><p class="pt-kicker">${ctx.b({ en: 'Chassidus in English, through the Chabad year', he: 'חסידות באנגלית, לאורך שנת חב״ד' })}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p class="pt-stats">${ctx.statsHtml(ctx.rows)}</p>${speakerSitesHtml(ctx.site)}</header>`;
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    const doors = ((Array.isArray(p['doors']) ? p['doors'] : []) as Door[]).map((d) => {
      const rows = pageRows(ctx, d.href);
      if (rows === null) throw new Error(`paltiel home: door ${d.href} opens no room, year or playlists page`);
      const sub = d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : '';
      return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${sub}<span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>`;
    }).join('');
    const yearHref = ctx.href('site:year', (q) => q['untagged'] !== undefined);
    const byMonth = new Map<string, Set<RecordingDetail>>();
    for (const [sid, rs] of occasions(ctx)) {
      const mk = monthOf(ctx, sid);
      if (!mk) continue;
      const s = byMonth.get(mk) ?? new Set<RecordingDetail>();
      for (const r of rs) s.add(r);
      byMonth.set(mk, s);
    }
    const months = MONTH_ORDER.filter((mk) => mk !== '13').map((mk) => {
      const n = byMonth.get(mk)?.size ?? 0;
      const t = `<span class="pt-mo-t">${monthLabel(ctx, mk)}</span><span class="pt-mo-n">${n ? num(n) : '–'}</span>`;
      return `<li data-month="${mk}">${n && yearHref ? `<a href="${esc(`${yearHref}#${secId('m-', mk)}`)}">${t}</a>` : `<span class="pt-mo-empty">${t}</span>`}</li>`;
    }).join('');
    const year = `<section class="pt-year" aria-labelledby="pt-year-h"><h2 id="pt-year-h">${ctx.b({ en: 'Through the year', he: 'לאורך השנה' })}</h2><p class="pt-gsub">${ctx.b({ en: 'Classes and farbrengens for the days of each month. This month is marked.', he: 'שיעורים והתוועדויות לימי כל חודש. החודש הנוכחי מסומן.' })}</p><ol class="pt-mo">${months}</ol></section>`;
    const n = typeof p['newest'] === 'number' ? p['newest'] : 6;
    const latest = newest(ctx.rows).slice(0, n);
    const shelf = latest.length ? `<section class="ms-shelf-mini pt-new"><h2>${ctx.b({ en: 'Newest on the channel', he: 'החדשים בערוץ' })}</h2>${list(ctx, latest)}</section>` : '';
    return `${hero}${cont}<nav class="ms-doors pt-doors"><ul>${doors}</ul></nav>${year}${shelf}`;
  },
};
export default home;
