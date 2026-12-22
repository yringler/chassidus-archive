/**
 * `/farbrengens/`: his farbrengens (`genre:farbrengen`), one closed group per occasion in the order of
 * the year (lib.farbrengens: the row's first `cal`), and inside it one farbrengen per year it was held
 * (`class_date.taught_year`), its recordings in order. The group's line names the years, each a link
 * to its farbrengen. Farbrengens with no day or no year say so.
 * params: intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { farbrengens, params, SEP, t2, yearHtml, type Farb } from './lib';

export function farbId(f: Farb): string {
  return secId('f-', `${f.occ ? f.occ.slice(4) : 'none'}-${f.year ?? 'x'}`);
}

export function occId(occ: string | null): string {
  return secId('o-', occ ? occ.slice(4) : 'none');
}

const farb: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    return farbrengens(ctx).length ? [{ path: route.path, vars: {}, title: route.title ?? { he: 'התוועדויות', en: 'Farbrengens' } }] : [];
  },
  render(page, route, ctx) {
    const p = params(route);
    const fs = farbrengens(ctx);
    const rows = fs.flatMap((f) => f.rows);
    const occs: (string | null)[] = [];
    for (const f of fs) if (!occs.includes(f.occ)) occs.push(f.occ);
    const secs: Sec[] = occs.map((occ) => {
      const mine = fs.filter((f) => f.occ === occ);
      const rs = mine.flatMap((f) => f.rows);
      const label = occ ? ctx.subjectHtml(occ) : t2('No day in the data', 'ללא יום בנתונים');
      const years = mine.map((f) => `<a href="#${esc(farbId(f))}">${f.year ? yearHtml(f.year) : t2('year not given', 'שנה לא צוינה')}</a>`).join(SEP);
      const body = mine.map((f) => {
        const head = f.year ? yearHtml(f.year) : t2('Year not given', 'שנה לא צוינה');
        return `<section class="rn-farb" id="${esc(farbId(f))}"><h3>${head} <span class="ms-n">${ctx.statsHtml(f.rows)}</span></h3>${ctx.list(f.rows, { toolbar: f.rows.length > 1 })}</section>`;
      }).join('');
      return { id: occId(occ), label, count: rs.length, hours: ctx.stats(rs).h, links: `<span class="rn-years">${years}</span>`, body };
    });
    const days = occs.filter((o) => o !== null).length;
    const intro = p['intro'] ? `<p class="rn-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const lead = `<p class="rn-intro">${t2(
      `${num(fs.length)} farbrengens on ${num(days)} occasions, in the order of the year; each opens to its years.`,
      `${num(fs.length)} התוועדויות ב־${num(days)} מועדים, כסדר השנה; כל מועד נפתח לשנותיו.`,
    )}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}${lead}${sections(ctx, secs, { closed: true, index: 'none' })}`;
  },
};
export default farb;
