/**
 * reb-sholom-ber's home: the framework `home` (hero, continue listening, doors with counts from `where`), then
 * the four areas of the halacha shiur with their counts (chasidut `area`), and the newest classes
 * (`class_date.ceiling`, the upload day).
 * params: as `home`, plus newest?: number (default 6), areas_title?: {he,en}, newest_title?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import fwHome from '../../../framework/modules/home/index';
import { areaHref, areaRows, areas, checkAreas, newest, oneTeacher, params, rowX, SEP, yearSpan } from './lib';
import { num } from '../../../framework/shared/format';

const home: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => fwHome.pages(route, ctx),
  render(page, route, ctx) {
    checkAreas(ctx);
    const p = params(route);
    const html = oneTeacher(ctx, fwHome.render(page, route, ctx));
    const items = areas(ctx).map((a) => {
      const rows = areaRows(ctx, a.key);
      const href = areaHref(ctx, a);
      const st = ctx.stats(rows);
      const t = `<span class="rsb-area-t">${ctx.b(a.label)}</span>`;
      return `<li>${href ? `<a href="${esc(href)}">${t}</a>` : t} <span class="ms-n" data-n="${st.n}">${num(st.n)}${SEP}${num(st.h)} ${ctx.t('hours')}${SEP}${yearSpan(rows)}</span></li>`;
    }).join('');
    const at = (p['areas_title'] as Bilingual | undefined) ?? { en: 'The halacha shiur, by area', he: 'שיעור ההלכה, לפי תחום' };
    const block = `<section class="rsb-areas" aria-labelledby="rsb-areas-h"><h2 id="rsb-areas-h">${ctx.b(at)}</h2><ul class="rsb-area-l">${items}</ul></section>`;
    const n = typeof p['newest'] === 'number' ? p['newest'] : 6;
    const nt = (p['newest_title'] as Bilingual | undefined) ?? { en: 'Newest classes', he: 'השיעורים האחרונים' };
    const latest = newest(ctx.rows).slice(0, n);
    const shelf = latest.length ? `<section class="ms-shelf-mini rsb-new"><h2>${ctx.b(nt)}</h2>${ctx.list(latest, { x: rowX })}</section>` : '';
    // after the doors: the areas, then the newest
    const doors = html.indexOf('</nav>', html.indexOf('class="ms-doors"'));
    return doors >= 0 ? html.slice(0, doors + 6) + block + shelf + html.slice(doors + 6) : html + block + shelf;
  },
};
export default home;
