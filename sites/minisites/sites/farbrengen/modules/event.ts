/**
 * farbrengen `site:event`: one farbrengen at /e/<key>/ (farbrengen.md, "Play the whole evening").
 * Its parts in order, each labelled "Part 4 of 15 · from 1:02:10", the total length, progress
 * from the heard set and one button that plays the evening through. Below: the same mashpia's
 * other farbrengens for the date, and prev / next along his farbrengens.
 * Only farbrengens of two recordings and more have this page (farbrengen.md, "Replan 2026-12-22"); one of a
 * single recording is a row on its date's page. The Worker sends the address of a page that is gone there:
 * `_/data/moved.json` (src/worker.ts) names the row of every one-recording farbrengen, and a pattern takes any
 * other old key to its date.
 * No params.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { calText, datesNote, dayHref, durHtml, eventHref, eventMap, events, eventsBySpeaker, evening, evLink, evWhoHtml, heYear, namedEvents, niggunimStrip, pair, partsHtml, placeHref, single, whenHtml, whoHref, yearHref, yearHtml, type Ev } from './_lib';

function title(ctx: SiteCtx, e: Ev): Bilingual {
  const sp = ctx.speakerPair(e.speaker);
  const when = e.days[0] ?? (e.month ? `cal:${e.month}` : e.cal[0]);
  const [we, wh] = when ? calText(ctx, when) : ['', ''];
  const who: [string, string] = sp ? [sp[1] ?? sp[0] ?? '', sp[0] ?? sp[1] ?? ''] : e.speakerName ? [e.speakerName, e.speakerName] : [e.label ?? 'Farbrengen', e.label ?? 'התוועדות'];
  return {
    en: [who[0], we, e.year ? String(e.year) : ''].filter(Boolean).join(' · '),
    he: [who[1], wh, e.year ? heYear(e.year) : ''].filter(Boolean).join(' · '),
  };
}

const event: ModuleDef = {
  name: 'site:event',
  pages(route, ctx) {
    if (!route.path.includes(':event')) throw new Error('site:event needs :event in the path');
    const old = (key: string) => route.path.replace(':event', key);
    ctx.shard('moved', {
      exact: Object.fromEntries(events(ctx).filter(single).map((e) => [old(e.key), placeHref(ctx, e)?.slice(ctx.base.length) ?? '/days/'])),
      // An old key that is in no event today: `<year>-<MM-DD | MM | x>-<who>` still names its date.
      patterns: [['^/e/\\d+-(\\d\\d-\\d\\d)-', '/day/$1/'], ['^/e/\\d+-(\\d\\d)-', '/month/$1/'], ['^/e/\\d+-x-', '/days/other/'], ['^/e/', '/days/']],
    });
    return events(ctx).filter((e) => !single(e)).map((e) => ({ path: route.path.replace(':event', e.key), vars: { event: e.key }, title: title(ctx, e), data: e.key }));
  },
  render(page, _route, ctx) {
    const e = eventMap(ctx).get(page.data as string) as Ev;
    // A speaker named only in the title links to his block on /who/none/ (`#nm<i>`).
    const ni = e.speakerName !== null ? namedEvents(ctx).findIndex(([n]) => n === e.speakerName) : -1;
    const wh0 = whoHref(ctx, e.speaker);
    const wh = wh0 && ni >= 0 ? `${wh0}#nm${ni}` : wh0;
    const who = wh ? `<a href="${esc(wh)}">${evWhoHtml(ctx, e)}</a>` : evWhoHtml(ctx, e);
    const yh = yearHref(ctx, e.year);
    const yr = yh ? `<a href="${esc(yh)}">${yearHtml(e.year)}</a>` : yearHtml(e.year);
    const h1 = `<span class="fb-h-who">${who}</span>`;
    const sub = [
      `<span class="fb-for">${pair('For', 'לכבוד')} ${whenHtml(ctx, e)}</span>`,
      `<span class="fb-yr">${yr} <span class="fb-q">${pair('(year as the source gives it)', '(השנה כפי שבמקור)')}</span></span>`,
      `<span class="fb-meta">${partsHtml(e.rows.length)}${e.secs ? ` · ${durHtml(e.secs)}` : ''}</span>`,
    ].join('');
    const nm = e.speaker === null ? e.label : e.name;
    const name = nm ? `<p class="fb-evname" dir="auto">${esc(nm)}</p>` : '';
    const head = pageHead(ctx, h1, `<span class="fb-sub">${sub}</span>`) + name;

    // The same speaker's other farbrengens for this date, other years.
    const mine = ni >= 0 ? (namedEvents(ctx)[ni]?.[1] ?? []) : (eventsBySpeaker(ctx).get(e.speaker) ?? []).filter((x) => x.speakerName === null || e.speaker !== null);
    const same = e.days.length ? mine.filter((x) => x.key !== e.key && x.days.some((d) => e.days.includes(d))) : [];
    const sameHtml = same.length
      ? `<section class="fb-same"><h2>${pair('Also for this date', 'עוד לכבוד יום זה')}</h2><ul class="fb-chips">${same.map((x) => { const h = evLink(ctx, x); return `<li>${h ? `<a href="${esc(h)}">${yearHtml(x.year)}</a>` : yearHtml(x.year)}</li>`; }).join('')}</ul></section>`
      : '';
    const dh = e.days[0] ? dayHref(ctx, e.days[0]) : null;
    const more = dh ? `<p class="fb-more"><a href="${esc(dh)}">${pair('Everyone who farbrenged for this date', 'כל המתוועדים לכבוד יום זה')} →</a></p>` : '';

    // Prev / next step through his farbrengens that have a page; the others are rows on their dates.
    const paged = mine.filter((x) => !single(x));
    const i = paged.findIndex((x) => x.key === e.key);
    const nb = (x: Ev | undefined) => {
      if (!x) return null;
      const h = eventHref(ctx, x);
      const w = x.days[0] ?? (x.month ? `cal:${x.month}` : null);
      const [en, he] = w ? calText(ctx, w) : ['', ''];
      return h ? { href: h, label: `${pair(en, he)} ${yearHtml(x.year)}` } : null;
    };
    return `${head}${evening(ctx, e)}${sameHtml}${more}${datesNote()}${prevNext(ctx, nb(paged[i - 1]), nb(paged[i + 1]))}${niggunimStrip()}`;
  },
};
export default event;
