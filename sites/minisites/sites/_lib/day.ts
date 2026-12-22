/**
 * `site:day` for yomi and rambam: the framework `today` module (by day, `:cal`), with two things
 * from the luach that the framework module does not show yet (REQUESTS.md):
 * - the day's named days under the date (LuachDay.events, named as in ./events);
 * - a Rambam card's portion by its Hebrew halachos names (`halachos[].label_he`,
 *   `הלכות נחלות פרק ו–ח`) in both interface languages, in place of hebcal's English.
 * - with a card's `list` param (the site path of a `site:daily` list of that cycle, e.g.
 *   "/tanya/" or "/rambam/"; yomi only), an "In the list" link (`data-ms-at`) to the page and
 *   anchor where the day's portion sits in that list: the day's `d-MM-DD` for a by-day cycle;
 *   for a Rambam card, the halachos of the portion's first chapter the list holds (`learning.rambam*.sids` →
 *   the chapter's parent in the subjects' tree, rambam's `halOfSid`), its group `g-…`. The
 *   anchors come from the list's own pages (`_lib/anchors.ts`); no anchor, no link. A cycle's
 *   root page marks the outline entry the link leads to (client initToday).
 * - with a card's `teachers` param (a speaker id; yomi's Hayom Yom), one teacher at a time: that teacher's class in
 *   front unless the visitor chose another, the others in a closed list (_lib/hayomyom.ts teacherCard).
 * The page a date stands for is the first luach day with that Hebrew date, as in `today`.
 * Params: those of `today`, and `cards[].list` and `cards[].teachers` as above.
 */
import type { Bilingual, LuachDay, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../build/context';
import today from '../../framework/modules/today/index';
import { dayEvents } from './events';
import { anchorHref } from './anchors';
import { teacherCard, teacherRank } from './hayomyom';
import { halAnchor, halOfSid } from '../rambam/modules/lib';

interface Prepared { c: { key: string; match?: string; list?: unknown; where?: unknown; teachers?: unknown }; label: Bilingual | null; runs: { rows: RecordingDetail[] }[]; at?: string; body?: string }
interface TodayData { sid: string; prepared: Prepared[] }

function luachOf(ctx: SiteCtx, cal: string): LuachDay | undefined {
  const occ = ctx.days.find((d) => d.cal === cal);
  if (!occ) return undefined;
  const idx = ctx.cache('day:luachIdx', () => new Map(ctx.model.luach.days.map((d) => [d.d, d])));
  return idx.get(occ.d);
}

/** A card's "In the list" link (its `list` param), or null. */
function atLink(ctx: SiteCtx, sid: string, pc: Prepared): string | null {
  const list = pc.c.list;
  if (typeof list !== 'string' || !list) return null;
  let href: string | null = null;
  const m = /^learning:(rambam[13])$/.exec(pc.c.match ?? '');
  if (m) {
    // The first of the portion's chapters whose halachos the list holds.
    for (const s of luachOf(ctx, sid)?.learning[m[1] as 'rambam1' | 'rambam3']?.sids ?? []) {
      const hal = halOfSid(ctx, s);
      href = hal ? anchorHref(ctx, list, halAnchor(hal)) : null;
      if (href) break;
    }
  } else if (/^cal:\d\d-\d\d$/.test(sid)) {
    href = anchorHref(ctx, list, `d-${sid.slice(4)}`);
  }
  return href ? `<a data-ms-at href="${esc(href)}">${ctx.t('inTheList')} <span class="ms-arr" aria-hidden="true">→</span></a>` : null;
}

const day: ModuleDef = {
  name: 'site:day',
  pages(route, ctx) {
    const pages = today.pages(route, ctx);
    for (const p of pages) {
      const data = p.data as TodayData | null | undefined;
      if (!data) continue;
      const ld = luachOf(ctx, data.sid);
      for (const pc of data.prepared) {
        const m = /^learning:(rambam[13])$/.exec(pc.c.match ?? '');
        const hal = m ? ld?.learning[m[1] as 'rambam1' | 'rambam3']?.halachos : undefined;
        if (!hal?.length) continue;
        const he = hal.map((h) => h.label_he).join(' · ');
        pc.label = { he, en: he };
      }
    }
    return pages;
  },
  render(page, route, ctx) {
    const data = page.data as TodayData | null | undefined;
    for (const pc of data?.prepared ?? []) {
      const at = atLink(ctx, data?.sid ?? '', pc);
      if (at) pc.at = at;
      if (typeof pc.c.teachers === 'number') pc.body = teacherCard(ctx, pc.runs.flatMap((r) => r.rows), teacherRank(ctx, ctx.filter(ctx.rows, pc.c.where), pc.c.teachers));
    }
    const html = today.render(page, route, ctx);
    if (!data) return html;
    const ev = dayEvents(luachOf(ctx, data.sid));
    if (!ev.length) return html;
    const list = `<ul class="ms-day-events" role="list">${ev.map((e) => `<li>${ctx.b(e)}</li>`).join('')}</ul>`;
    const at = html.indexOf('</header>');
    return at < 0 ? html : html.slice(0, at) + list + html.slice(at);
  },
};
export default day;
