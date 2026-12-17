/**
 * moadim's `/halacha/` (moadim.md "Replan 2026-12" §3): the festival halachos as an index, no rows.
 * Every occasion with rows in the halacha band (`topic:halacha`, occasion.ts `bandOf`), in calendar
 * order, with its count and the series the classes belong to (`series_id` → `Series.label_parts`). Each
 * count links to exactly those rows: the occasion's halacha band page (`/:occ/halacha/`), else the
 * band's group on the occasion page (`#band-halacha`), else, for a date with no page, its heading
 * on the month page.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { PAGE_SIZE } from '../../../framework/modules/util';
import { seriesNames } from './groups';
import { itselfPages, monthLabel, monthStyle, occasions, orderOf, t2, type Occ } from './lib';
import { anchorOf, dateHref } from './month';
import { BAND_MIN, bandOf } from './occasion';

/** Where an occasion's halacha rows are listed. */
function hrefOf(base: string, o: Occ, n: number, small: (o: Occ) => string): string {
  if (!o.page) return small(o);
  if (o.rows.length > PAGE_SIZE && n >= BAND_MIN) return `${base}/${o.key}/halacha/`;
  return `${base}/${o.key}/#band-halacha`;
}

const halacha: ModuleDef = {
  name: 'site:halacha',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Halachos of the festivals', he: 'הלכות המועדים' }, data: null }];
  },
  render(_page, _route, ctx) {
    const list = [...occasions(ctx), ...itselfPages(ctx)]
      .map((o) => ({ o, rs: o.rows.filter((r) => bandOf(r) === 'halacha') }))
      .filter((x) => x.rs.length)
      .sort((a, b) => (a.o.month ? 0 : 1) - (b.o.month ? 0 : 1) || orderOf(ctx, a.o.sid) - orderOf(ctx, b.o.sid) || (a.o.key.startsWith('month/') ? -1 : 0) - (b.o.key.startsWith('month/') ? -1 : 0));
    const all = new Map<string, RecordingDetail>();
    for (const x of list) for (const r of x.rs) all.set(r.id, r);
    const rows = [...all.values()];
    const small = (o: Occ) => (o.month ? dateHref(ctx, o.month, o.sid) : `${ctx.base}/months/#${anchorOf(o.sid)}`);
    const tr = list.map(({ o, rs }) => {
      const href = hrefOf(ctx.base, o, rs.length, small);
      const month = o.month ? `<a href="${esc(`${ctx.base}/month/${o.month}/`)}">${ctx.b(monthLabel(ctx, o.month))}</a>` : t2('Through the year', 'במשך השנה');
      const names = seriesNames(ctx, rs).map((n) => `<bdi>${esc(n)}</bdi>`).join(' <span class="ms-sep" aria-hidden="true">·</span> ');
      const sp = new Set(rs.map((r) => r.speaker_id)).size;
      return `<tr${monthStyle(o.month)}><td>${month}</td><th scope="row"><a href="${esc(href)}">${ctx.b(o.label)}</a></th><td class="ms-num"><a href="${esc(href)}">${num(rs.length)}</a></td><td class="ms-num">${num(ctx.stats(rs).h)}</td><td class="ms-num">${num(sp)}</td><td class="mo-subjects">${names}</td></tr>`;
    });
    const th = (en: string, he: string, cls = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}>${t2(en, he)}</th>`;
    const table = `<div class="ms-tablewrap"><table class="mo-halacha-table"><thead><tr>${th('Month', 'חודש')}${th('Occasion', 'מועד')}${th('Classes', 'שיעורים', 'ms-num')}${th('Hours', 'שעות', 'ms-num')}${th('Teachers', 'מגידי שיעור', 'ms-num')}${th('Series', 'סדרות')}</tr></thead><tbody>${tr.join('')}</tbody></table></div>`;
    const head = `<header class="ms-pagehead"><h1>${t2('Halachos of the festivals', 'הלכות המועדים')}</h1><p class="ms-sub">${ctx.statsHtml(rows, true)}</p><p class="ms-sub">${t2('Classes on the laws of each yom tov and date, in the order of the year. Each number opens exactly those classes.', 'שיעורים בהלכות כל יום טוב ויום מיוחד, לפי סדר השנה. כל מספר פותח בדיוק את השיעורים האלה.')}</p></header>`;
    return `<div class="mo-halacha" data-ms-local>${head}${table}</div>`;
  },
};
export default halacha;
