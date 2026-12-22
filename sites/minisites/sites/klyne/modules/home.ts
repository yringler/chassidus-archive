/**
 * klyne's home: the framework `home` (hero, continue listening) with one door per list page (its `door` and
 * `where` params, so a door's count is exactly its page's rows); then "Through the year": the months, each
 * with its occasions and links to the farbrengens and the shiurim of that occasion (lib.byOccasion over each
 * page's rows), the visitor's month stamped (site.json `local_date`); then the newest uploads.
 * params: newest?: number (default 6); year_title?, newest_title?: {he,en}; continue?: false
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import fwHome from '../../../framework/modules/home/index';
import { MONTH_ORDER, monthHtml } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byOccasion, monthKey, newest, nowStamp, occId, oneTeacher, params, partition, rowX, SEP } from './lib';

/** The page whose rows are grouped by occasion on its own page (farbrengens, shiurim): module → noun. */
const NOUNS: Record<string, { one: Bilingual; many: Bilingual }> = {
  'site:farbrengens': { one: { en: 'farbrengen', he: 'התוועדות' }, many: { en: 'farbrengens', he: 'התוועדויות' } },
  'site:shiurim': { one: { en: 'shiur', he: 'שיעור' }, many: { en: 'shiurim', he: 'שיעורים' } },
};

const home: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => fwHome.pages(route, ctx),
  render(page, route, ctx) {
    const p = params(route);
    const parts = partition(ctx);
    const doors = parts.filter((x) => x.door).map((x) => ({ href: x.route.path, label: x.door!.label, ...(x.door!.sub ? { sub: x.door!.sub } : {}), where: params(x.route)['where'] }));
    const html = oneTeacher(ctx, fwHome.render(page, { ...route, params: { ...p, doors } }, ctx));

    // Through the year: month → occasion → links to the occasion's group on each page that groups by occasion.
    const months = new Map<string, Map<string, { href: string; n: number; noun: { one: Bilingual; many: Bilingual } }[]>>();
    for (const part of parts) {
      const noun = NOUNS[part.route.module];
      if (!noun) continue;
      for (const [sid, rows] of byOccasion(ctx, part.rows)) {
        const mk = monthKey(ctx, sid) ?? '';
        const m = months.get(mk) ?? new Map();
        m.set(sid, [...(m.get(sid) ?? []), { href: `${part.href}#${occId(ctx, sid)}`, n: rows.length, noun }]);
        months.set(mk, m);
      }
    }
    const order = [...MONTH_ORDER, ''];
    const lines = [...months].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([mk, occ]) => {
      const name = mk ? monthHtml(ctx, mk) : ctx.b({ en: 'Seasons', he: 'זמנים' });
      const items = [...occ].map(([sid, links]) => {
        const ls = links.map((l) => `<a href="${esc(l.href)}"><span class="ms-n" data-n="${l.n}">${num(l.n)}</span> ${ctx.b(l.n === 1 ? l.noun.one : l.noun.many)}</a>`).join(SEP);
        return `<li><span class="kl-occ-t">${ctx.subjectHtml(sid)}</span> <span class="kl-occ-l">${ls}</span></li>`;
      }).join('');
      return `<li class="kl-month"${mk ? ` data-month="${esc(mk)}"` : ''}><h3 class="kl-month-t">${name} ${mk ? nowStamp(ctx) : ''}</h3><ul class="kl-occs">${items}</ul></li>`;
    }).join('');
    const yt = (p['year_title'] as Bilingual | undefined) ?? { en: 'Through the year', he: 'במעגל השנה' };
    const ysub = { en: 'The days he farbrengs on and gives a shiur for, month by month. Each number opens those recordings.', he: 'הימים שבהם הוא מתוועד ומוסר שיעור, חודש אחר חודש. כל מספר פותח את ההקלטות האלה.' };
    const year = lines ? `<section class="kl-year" aria-labelledby="kl-year-h"><h2 id="kl-year-h">${ctx.b(yt)}</h2><p class="kl-intro">${ctx.b(ysub)}</p><ol class="kl-months">${lines}</ol></section>` : '';

    const n = typeof p['newest'] === 'number' ? p['newest'] : 6;
    const nt = (p['newest_title'] as Bilingual | undefined) ?? { en: 'Newest uploads', he: 'העלאות אחרונות' };
    const latest: RecordingDetail[] = newest(ctx.rows).slice(0, n);
    const shelf = latest.length ? `<section class="ms-shelf-mini kl-new"><h2>${ctx.b(nt)}</h2>${ctx.list(latest, { x: rowX })}</section>` : '';

    const at = html.indexOf('</nav>', html.indexOf('class="ms-doors"'));
    return at >= 0 ? html.slice(0, at + 6) + shelf + year + html.slice(at + 6) : html + shelf + year;
  },
};
export default home;
