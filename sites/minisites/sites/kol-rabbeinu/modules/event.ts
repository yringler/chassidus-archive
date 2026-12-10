/**
 * kol-rabbeinu `site:event`: one farbrengen at /f/<yyyy>-<MM-DD>/ (kol-rabbeinu.md).
 * Its parts in order with the running time at which each starts, the total length, a "Play all"
 * that plays the parts through, course-style progress from the heard set, the other recordings
 * of that day and year, and a link to the classes on any maamar said there. Its trail is
 * Kol Rabbeinu › year › month (on the year page) › day.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { clock, num } from '../../../framework/shared/format';
import { dayHtml } from '../../../framework/modules/util';
import { bridgeHtml, dayHref, dayText, durHtml, eventHref, eventMap, events, heYear, pair, yearHref, yearHtml, partsHtml, type Ev } from './_lib';

function title(ctx: Parameters<ModuleDef['render']>[2], e: Ev): Bilingual {
  const [en, he] = dayText(ctx, e.cal);
  return { en: `${en} ${e.year}`, he: `${he} ${heYear(e.year)}` };
}

const event: ModuleDef = {
  name: 'site:event',
  pages(route, ctx) {
    if (!route.path.includes(':event')) throw new Error('site:event needs :event in the path');
    // Trail: Kol Rabbeinu › 5727 › Tamuz (that year's month) › 12 Tamuz.
    const home = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    return events(ctx).map((e) => {
      const yh = yearHref(ctx, e.year);
      const mm = e.cal.slice(4, 6);
      const trail = yh ? [home, { href: yh, label: yearHtml(e.year) }, { href: `${yh}#m-${mm}`, label: dayHtml(ctx, `cal:${mm}`) }] : [home];
      return { path: route.path.replace(':event', e.key), vars: { event: e.key }, title: title(ctx, e), data: e.key, trail, crumb: dayHtml(ctx, e.cal) };
    });
  },
  render(page, _route, ctx) {
    const e = eventMap(ctx).get(page.data as string) as Ev;
    let at = 0;
    const starts = e.rows.map((r) => {
      const s = at;
      at += r.duration_s ?? 0;
      return s;
    });
    const list = ctx.list(e.rows, { x: (_r, i) => { const c = clock(starts[i] ?? 0); return [`starts ${c}`, `מ-${c}`]; }, toolbar: false, cls: 'ms-course kr-parts' });
    const tags: string[] = [];
    for (const p of e.parsha) tags.push(`<li>${ctx.subjectHtml(p)}</li>`);
    for (const o of e.occasions) {
      const h = dayHref(ctx, o);
      tags.push(`<li>${pair('also for', 'שייך ל')} ${h ? `<a href="${esc(h)}">${dayHtml(ctx, o)}</a>` : dayHtml(ctx, o)}</li>`);
    }
    const sub = `<span class="kr-meta">${partsHtml(e.rows.length)} · ${durHtml(e.secs)}</span>`;
    const head = pageHead(ctx, `${dayHtml(ctx, e.cal)} ${yearHtml(e.year)}`, sub) + (tags.length ? `<ul class="ms-tags kr-tags">${tags.join('')}</ul>` : '');
    const playable = e.rows.some((r) => r.play);
    const progress = `<div class="ms-progress" data-ms-progress><progress max="${e.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${e.rows.length} ${ctx.t('heard')}</span></div>`;
    const play = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-btn-big ms-playall" data-ms-playall>${pair('Play the farbrengen', 'נגן את ההתוועדות')}</button></div>` : '';
    const main = `<div data-ms-queue data-ms-course>${progress}${play}${list}</div>`;
    const extras = e.extras.length
      ? `<section class="kr-extras"><h2>${pair('Also from this day', 'עוד מאותו יום')}</h2><div data-ms-queue>${ctx.list(e.extras, { x: (r) => (r.genre.includes('genre:maamar') ? ['Maamar', 'מאמר'] : r.genre.includes('genre:yechidus') ? ['Yechidus', 'יחידות'] : r.genre.includes('genre:sicha') ? ['Sicha', 'שיחה'] : null) })}</div></section>`
      : '';
    const bridge = bridgeHtml(ctx, [...e.rows, ...e.extras]);
    const dh = dayHref(ctx, e.cal);
    const yh = yearHref(ctx, e.year);
    const more = `<nav class="kr-more"><ul>${dh ? `<li><a href="${esc(dh)}">${pair('All years:', 'כל השנים:')} ${dayHtml(ctx, e.cal)}</a></li>` : ''}${yh ? `<li><a href="${esc(`${yh}#m-${e.cal.slice(4, 6)}`)}">${pair('The year', 'השנה')} ${yearHtml(e.year)}</a></li>` : ''}</ul></nav>`;
    const all = events(ctx);
    const i = all.findIndex((x) => x.key === e.key);
    const nb = (x: Ev | undefined) => {
      if (!x) return null;
      const h = eventHref(ctx, x.key);
      return h ? { href: h, label: `${dayHtml(ctx, x.cal)} ${yearHtml(x.year)}` } : null;
    };
    return `${head}${bridge}${main}${extras}${more}${prevNext(ctx, nb(all[i - 1]), nb(all[i + 1]))}`;
  },
};
export default event;
