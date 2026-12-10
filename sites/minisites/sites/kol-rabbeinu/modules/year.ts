/**
 * kol-rabbeinu `site:year`.
 * With `:year`: the year as a list of dates by month (kol-rabbeinu.md `/year/<yyyy>/`). Each date
 * shows its farbrengen (a link to /f/…, parts, length) and what else is dated that day (counts by
 * kind, linking to the day page's year). Recordings dated only to a month, or not at all, are
 * listed playable under their month / at the end. Each month is a closed group (`id="m-MM"`, C2),
 * the anchors of the home page's grid and of the event pages' trail; the month strip at the top
 * is its index.
 * Without a var: the grid and the year ribbon on their own page.
 * `year` is the year of the text or event (see _lib.ts), and the page says so.
 */
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { dayHtml, group, MONTH_ORDER, secAllButton, sortInClass } from '../../../framework/modules/util';
import { kindCounts, dayYearHref, heYear, dayHref, dayKey, deliveredDay, durHtml, eventHref, eventMap, heatmap, isFarbrengen, monthOf, pair, ribbon, secs, yearHref, yearHtml, yearOf, yearsWithRows, partsHtml } from './_lib';

function yearPage(ctx: SiteCtx, y: number): string {
  const rows = ctx.rows.filter((r) => yearOf(r) === y);
  const evs = eventMap(ctx);
  const byMonth = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const m = monthOf(r) ?? 'x';
    byMonth.set(m, [...(byMonth.get(m) ?? []), r]);
  }
  const sections = [...MONTH_ORDER, 'x'].filter((m) => byMonth.has(m)).map((m) => {
    const rs = byMonth.get(m) ?? [];
    const byDay = new Map<Sid, RecordingDetail[]>();
    const loose: RecordingDetail[] = [];
    for (const r of rs) {
      const d = deliveredDay(r);
      if (d && d.slice(4, 6) === m) byDay.set(d, [...(byDay.get(d) ?? []), r]);
      else loose.push(r);
    }
    const items = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, drs]) => {
      const ev = evs.get(`${y}-${dayKey(d)}`);
      const eh = ev ? eventHref(ctx, ev.key) : null;
      const dh = dayHref(ctx, d);
      const evPart = ev && eh
        ? `<a class="kr-evlink" href="${esc(eh)}">${pair('Farbrengen', 'התוועדות')} <span class="kr-ev-n">${partsHtml(ev.rows.length)}</span> ${durHtml(ev.secs)}</a>`
        : '';
      const others = drs.filter((r) => !isFarbrengen(r));
      const oh = dayYearHref(ctx, d, y);
      const oPart = others.length && oh ? `<a class="kr-other" href="${esc(oh)}">${kindCounts(others)} ${durHtml(secs(others))}</a>` : '';
      return `<li><span class="kr-d">${dh ? `<a href="${esc(dh)}">${dayHtml(ctx, d)}</a>` : dayHtml(ctx, d)}</span><span class="kr-what">${evPart}${oPart}</span></li>`;
    });
    const looseHtml = loose.length
      ? `<div class="kr-loose"><h3>${m === 'x' ? pair('Not dated to a month', 'ללא חודש') : pair('Dated to the month only', 'מתוארך לחודש בלבד')}</h3><div data-ms-queue>${ctx.list(sortInClass(loose))}</div></div>`
      : '';
    const s = ctx.subject(`cal:${m}`);
    const h = m === 'x' ? pair('No month', 'ללא חודש') : pair(s?.label_en ?? m, s?.label_he ?? m);
    return group(h, `${items.length ? `<ol class="kr-dates">${items.join('')}</ol>` : ''}${looseHtml}`, { id: `m-${m}`, count: rs.length, level: 2, open: false, cls: 'kr-month' });
  });
  const months = [...MONTH_ORDER, 'x'].filter((m) => byMonth.has(m)).map((m) => {
    const s = ctx.subject(`cal:${m}`);
    return `<li><a href="#m-${m}">${m === 'x' ? pair('no month', 'ללא חודש') : pair(s?.label_en ?? m, s?.label_he ?? m)} <span class="ms-n">${num(byMonth.get(m)?.length ?? 0)}</span></a></li>`;
  });
  const nEv = [...evs.values()].filter((e) => e.year === y).length;
  const sub = `${ctx.statsHtml(rows)} <span class="ms-sep" aria-hidden="true">·</span> <span>${num(nEv)} ${pair(nEv === 1 ? 'farbrengen' : 'farbrengens', 'התוועדויות')}</span>`;
  const note = `<p class="kr-note">${pair('The year is the year of the farbrengen, text or event as the source dates it, not the date of the recording.', 'השנה היא שנת ההתוועדות, המאמר או המאורע כפי שהמקור מתארך אותם, ולא תאריך ההקלטה.')}</p>`;
  const ys = yearsWithRows(ctx);
  const i = ys.indexOf(y);
  const nb = (x: number | undefined) => { const h = x !== undefined ? yearHref(ctx, x) : null; return x !== undefined && h ? { href: h, label: yearHtml(x) } : null; };
  return `${pageHead(ctx, yearHtml(y), sub)}${note}<nav class="kr-monthnav" data-sec-index aria-label="Months" data-he-label="חודשים"><ol>${months.join('')}</ol></nav><p class="ms-secs-bar">${secAllButton(ctx)}</p>${sections.join('')}${prevNext(ctx, nb(ys[i - 1]), nb(ys[i + 1]))}`;
}

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Years', he: 'שנים' }, data: null }];
    return yearsWithRows(ctx).map((y) => ({ path: route.path.replace(':year', String(y)), vars: { year: String(y) }, title: { en: String(y), he: `${heYear(y)} ${y}` }, data: y }));
  },
  render(page, _route, ctx) {
    if (page.data !== null) return yearPage(ctx, page.data as number);
    return `${pageHead(ctx, pair('Years', 'שנים'), ctx.statsHtml(ctx.rows))}${ribbon(ctx)}<h2>${pair('The archive at a glance', 'הארכיון במבט אחד')}</h2>${heatmap(ctx)}`;
  },
};
export default year;
