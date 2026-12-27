/**
 * dalfin's home: continue listening; the newest daily class with its course and place in it; the years of the daily
 * class as a shelf (one bar a year, one segment a course begun that year, wide by its hours), each opening that
 * year on `/class/`; then the doors, each counting the page it opens (lib.pageRows).
 * params: doors: [{href, label: {he,en}, sub: {he,en}}]
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { byPosted, checkReach, classes, courseHref, courseName, courses, daily, list, pageRows, params, posted, SEP, type Course } from './lib';

interface Door { href: string; label: Bilingual; sub: Bilingual }

function shelf(ctx: SiteCtx): string {
  const byYear = new Map<string, Course[]>();
  for (const c of courses(ctx)) byYear.set(c.from.slice(0, 4), [...(byYear.get(c.from.slice(0, 4)) ?? []), c]);
  const max = Math.max(...[...byYear.values()].map((cs) => ctx.stats(cs.flatMap((c) => c.rows)).h));
  const all = courses(ctx);
  const newest = daily(ctx).reduce((a, b) => (posted(b) > posted(a) ? b : a));
  const href = `${ctx.base}/class/`;
  const rows = [...byYear].map(([y, cs]) => {
    const h = ctx.stats(cs.flatMap((c) => c.rows)).h;
    const segs = cs.map((c) => `<span class="df-seg${c.id === newest.series_id ? ' df-seg-now' : ''}" style="flex-grow:${Math.round(ctx.stats(c.rows).h * 10)}"></span>`).join('');
    return `<li><a href="${esc(`${href}#y-${y}`)}"><span class="df-y">${y}</span><span class="df-bar" aria-hidden="true"><span class="df-segs" style="inline-size:${Math.round((h / max) * 100)}%">${segs}</span></span><span class="df-yn">${num(cs.length)} ${ctx.b(cs.length === 1 ? { en: 'course', he: 'קורס' } : { en: 'courses', he: 'קורסים' })}${SEP}${num(h)} ${ctx.t('hours')}</span></a></li>`;
  }).join('');
  return `<section class="df-shelf" aria-labelledby="df-shelf-h"><h2 id="df-shelf-h">${ctx.b({ en: 'The courses, year by year', he: 'הקורסים, שנה אחר שנה' })}</h2><p class="df-note">${ctx.b({ en: `${num(all.length)} courses so far. Each block is one, as wide as its hours, under the year it began.`, he: `${num(all.length)} קורסים עד כה. כל משבצת היא קורס, ברוחב השעות שלו, בשנה שבה התחיל.` })}</p><ol>${rows}</ol></section>`;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    checkReach(ctx);
    return [{ path: route.path, vars: {}, title: ctx.site.name }];
  },
  render(_page, route, ctx) {
    const channel = ctx.site.footer_links?.[0];
    if (!channel) throw new Error('dalfin: site.json footer_links[0] (his channel) is missing');
    const hero = `<header class="ms-hero df-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p class="df-stats">${ctx.statsHtml(ctx.rows)}${SEP}<a href="${esc(channel.href)}" rel="noopener">${ctx.b({ en: 'His YouTube channel', he: 'ערוץ היוטיוב שלו' })} <span aria-hidden="true">↗</span></a></p></header>`;
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    const last = [...daily(ctx)].sort(byPosted).pop();
    const c = courses(ctx).find((x) => x.id === last?.series_id);
    const where = c && last ? `<p class="df-note"><a href="${esc(courseHref(ctx, c))}">${courseName(c)}</a>${SEP}${classes(ctx, c.rows.length)}</p>` : '';
    const now = last ? `<section class="df-now"><h2>${ctx.b({ en: 'The newest class', he: 'השיעור החדש ביותר' })}</h2>${where}${list(ctx, [last])}</section>` : '';
    const doors = (params(route)['doors'] as Door[]).map((d) => `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span><span class="ms-door-sub">${ctx.b(d.sub)}</span><span class="ms-door-n">${ctx.statsHtml(pageRows(ctx, d.href))}</span></a></li>`).join('');
    return `${hero}${cont}${now}<nav class="ms-doors"><ul>${doors}</ul></nav>${shelf(ctx)}`;
  },
};
export default home;
