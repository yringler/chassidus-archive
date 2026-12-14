/**
 * Everything outside the four doors: his farbrengens, one group per event (the HM category's
 * `hm_event.label`, ordered by `year` then `cal`), then the rest by sefer (`work`), then by class
 * (`Unit.title` of the row's first class), each group playing in class order.
 * params: where: expr; door: true; intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { orderIn } from '../../../build/derive';
import { sections } from '../../../framework/modules/util';
import { hours } from '../../../framework/shared/format';
import { params, seconds, shiurim, t2 } from './lib';

interface G { id: string; label: string; rows: RecordingDetail[]; rank: string }

const more: ModuleDef = {
  name: 'site:more',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const groups = new Map<string, G>();
    const add = (k: string, label: string, rank: string, r: RecordingDetail) => {
      const g = groups.get(k) ?? { id: `g-${groups.size + 1}`, label, rows: [], rank };
      g.rows.push(r);
      groups.set(k, g);
    };
    for (const r of rows) {
      const first = r.units[0]?.uid ?? null;
      if (r.genre.includes('genre:farbrengen') && r.hm_event?.label) {
        const cal = [...r.cal].sort()[1] ?? r.cal[0] ?? '';
        add(`e:${r.hm_event.label}`, `${t2('Farbrengen', 'התוועדות')}: <span dir="auto">${esc(r.hm_event.label)}</span>`, `0:${r.year[0] ?? ''}:${cal}`, r);
      } else if (r.work[0]) {
        add(`w:${r.work[0]}`, ctx.subjectHtml(r.work[0]), `1:${r.work[0]}`, r);
      } else if (first !== null) {
        const u = ctx.model.units.get(first);
        add(`u:${first}`, `<span dir="auto">${esc(u?.title ?? String(first))}</span>`, `2:${first}`, r);
      } else add('other', ctx.t('other'), '3', r);
    }
    const gs = [...groups.values()].sort((a, b) => a.rank.localeCompare(b.rank));
    for (const g of gs) {
      const uid = g.rows[0]?.units[0]?.uid ?? null;
      g.rows.sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || a.o - b.o);
    }
    const intro = p['intro'] ? `<p class="rm-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const secs = gs.map((g) => ({ id: g.id, label: g.label, count: g.rows.length, hours: hours(seconds(g.rows)), body: ctx.list(g.rows, { cls: 'rm-gloss' }) }));
    return `${pageHead(ctx, ctx.b(page.title), shiurim(ctx, rows))}${intro}${sections(ctx, secs)}`;
  },
};
export default more;
