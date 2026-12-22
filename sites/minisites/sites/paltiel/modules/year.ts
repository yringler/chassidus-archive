/**
 * The Chabad year: `/year/` every day and season his classes are tagged with (lib.occasions: `cal` with role
 * occasion), month by month from Tishrei, the visitor's month marked (site.json `local_date`, `data-month`);
 * `/year/:cal/` one day (`ctx.sectionKey`): its farbrengens, each in its parts (`event.key`), then its classes
 * by playlist. Rows of a playlist for the days of the year that carry no day are named with a link to their
 * playlist page (params `untagged`), not listed: that page holds them.
 * params: intro?: {he,en}; untagged?: [playlist ids]
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byPlaylist, checkReach, farbList, intro, isFarbrengen, monthLabel, monthOf, occasions, occasionsOf, occHref, occRows, params, plHref, plName, playlists, SEP } from './lib';

const year: ModuleDef = {
  name: 'site:year',
  pages(route, ctx) {
    checkReach(ctx);
    if (!route.path.includes(':cal')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'השנה', en: 'The year' } }];
    return occasions(ctx).map(([sid]) => {
      const s = ctx.subject(sid);
      const slug = ctx.sectionKey(sid);
      return { path: route.path.replace(':cal', slug), vars: { cal: slug }, title: { he: s?.label_he ?? slug, en: s?.label_en ?? s?.label_he ?? slug }, data: sid };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    if (typeof page.data !== 'string') {
      const occ = occasions(ctx);
      const months = new Map<string, [string, RecordingDetail[]][]>();
      for (const o of occ) {
        const mk = monthOf(ctx, o[0]) ?? '';
        months.set(mk, [...(months.get(mk) ?? []), o]);
      }
      const cards = [...months].map(([mk, os]) => {
        const rows = [...new Set(os.flatMap(([, rs]) => rs))];
        const items = os.map(([sid, rs]) => {
          const href = occHref(ctx, sid);
          const t = `<span class="pt-occ-t">${ctx.subjectHtml(sid)}</span>`;
          const f = rs.filter(isFarbrengen).length;
          const fb = f ? `${SEP}<span class="pt-farb-n">${ctx.b({ en: `${num(f)} at a farbrengen`, he: `${num(f)} בהתוועדות` })}</span>` : '';
          return `<li>${href ? `<a href="${esc(href)}">${t}</a>` : t} <span class="ms-n" data-n="${rs.length}">${num(rs.length)}${fb}</span></li>`;
        }).join('');
        return `<section class="pt-month" id="${secId('m-', mk || 'seasons')}"${mk ? ` data-month="${esc(mk)}"` : ''}><h2>${monthLabel(ctx, mk || null)} <span class="ms-n">${num(rows.length)}</span><span class="pt-now">${ctx.b({ en: 'this month', he: 'החודש' })}</span></h2><ul class="pt-occ-l">${items}</ul></section>`;
      }).join('');
      const unt = (Array.isArray(p['untagged']) ? (p['untagged'] as string[]) : []).map((id) => {
        const pl = playlists(ctx).find((x) => x.id === id);
        const href = plHref(ctx, id);
        const n = pl ? pl.rows.filter((r) => occasionsOf(ctx, r).length === 0).length : 0;
        if (!n || !href) return '';
        return `<li><a href="${esc(href)}">${plName(ctx, id)}</a> <span class="ms-n">${ctx.b({ en: `${num(n)} with no day in the data`, he: `${num(n)} בלי יום בנתונים` })}</span></li>`;
      }).join('');
      const untHtml = unt ? `<aside class="pt-gapbox"><h2>${ctx.b({ en: 'More classes for the days of the year', he: 'עוד שיעורים לימי השנה' })}</h2><p>${ctx.b({ en: 'These playlists also hold classes for a day whose day the data does not give yet. They are on the playlist pages:', he: 'ברשימות האלה יש גם שיעורים ליום מסוים שהנתונים עוד לא מציינים. הם בדפי הרשימות:' })}</p><ul>${unt}</ul></aside>` : '';
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(occRows(ctx)))}${intro(ctx, p)}<div class="pt-months">${cards}</div>${untHtml}`;
    }
    const sid = page.data;
    const rows = occasions(ctx).find(([s]) => s === sid)?.[1] ?? [];
    const farb = rows.filter(isFarbrengen);
    const cls = rows.filter((r) => !isFarbrengen(r));
    const secs: Sec[] = [];
    if (farb.length) secs.push({ id: 'farbrengens', label: ctx.b({ en: 'Farbrengens', he: 'התוועדויות' }), count: farb.length, hours: ctx.stats(farb).h, body: farbList(ctx, farb) });
    if (cls.length) secs.push({ id: 'classes', label: ctx.b({ en: 'Classes', he: 'שיעורים' }), count: cls.length, hours: ctx.stats(cls).h, body: byPlaylist(ctx, cls) });
    const mk = monthOf(ctx, sid);
    const back = ctx.href('site:year', (q) => q['untagged'] !== undefined);
    const nav = back ? `<p class="pt-chips"><a class="pt-chip" href="${esc(`${back}#${secId('m-', mk || 'seasons')}`)}">${ctx.b({ en: 'Other days of', he: 'ימים נוספים ב' })} ${monthLabel(ctx, mk)}</a></p>` : '';
    return `${pageHead(ctx, ctx.subjectHtml(sid), ctx.statsHtml(rows))}${nav}<div data-ms-queue>${sections(ctx, secs, {})}</div>`;
  },
};
export default year;
