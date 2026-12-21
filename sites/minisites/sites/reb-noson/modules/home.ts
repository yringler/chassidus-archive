/**
 * reb-noson's home: hero and "continue listening" (framework `home`), a line on how he teaches, the
 * doors (each counts the rows of the page it opens), "start here", and his farbrengens by occasion.
 * params:
 *   what?:  {he,en}
 *   doors?: [{href, label, sub?, rows: "farb" | "sefer" | "year" | "subject" | "dated" | "all", where?: expr}]
 *           `rows` names the page's rows (lib: shelfRows, yearRows, byTaught); `where` narrows them (the English door)
 *   start?: {title?, items: [{row: id, note: {he,en}}]}   hand-picked, a draft for owner review
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { num } from '../../../framework/shared/format';
import { occId } from './farbrengens';
import { byTaught, farbrengens, oneTeacher, params, shelfRows, t2, yearHtml, yearRows, yearX, type Params, type Row } from './lib';

interface Door { href: string; label: Bilingual; sub?: Bilingual; rows: 'farb' | 'sefer' | 'year' | 'subject' | 'dated' | 'all'; where?: unknown }
interface Start { title?: Bilingual; items?: { row: string; note: Bilingual }[] }

function doorRows(ctx: SiteCtx, d: Door): Row[] {
  let rows: Row[];
  if (d.rows === 'year') rows = yearRows(ctx);
  else if (d.rows === 'dated') rows = [...byTaught(ctx).values()].flat();
  else if (d.rows === 'all') rows = ctx.rows;
  else rows = shelfRows(ctx, d.rows);
  return ctx.filter(rows, d.where);
}

function doorsHtml(ctx: SiteCtx, p: Params): string {
  const doors = (Array.isArray(p['doors']) ? p['doors'] : []) as Door[];
  if (!doors.length) return '';
  const cells = doors.map((d) => {
    const rows = doorRows(ctx, d);
    const sub = d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : '';
    return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${sub}<span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>`;
  });
  return `<nav class="ms-doors rn-doors"><ul>${cells.join('')}</ul></nav>`;
}

function startHtml(ctx: SiteCtx, s: Start | undefined): string {
  if (!s?.items?.length) return '';
  const items = s.items.map((it, i) => {
    const r = ctx.model.byId.get(it.row);
    if (!r || !ctx.rows.includes(r)) throw new Error(`reb-noson home: start row ${it.row} is not in the selection`);
    return `<li class="rn-start-i"><span class="rn-step" aria-hidden="true">${i + 1}</span><div><p class="rn-start-note">${ctx.b(it.note)}</p>${ctx.list([r], { toolbar: false, x: yearX })}</div></li>`;
  });
  return `<section class="rn-start"><h2>${ctx.b(s.title ?? { en: 'Start here', he: 'להתחיל כאן' })}</h2><ol class="rn-start-l">${items.join('')}</ol></section>`;
}

/** The farbrengens' occasions in the order of the year, each with its years, linking to its group on /farbrengens/. */
function farbStrip(ctx: SiteCtx): string {
  const href = ctx.href('site:farbrengens');
  if (!href) return '';
  const fs = farbrengens(ctx);
  const occs: (string | null)[] = [];
  for (const f of fs) if (!occs.includes(f.occ)) occs.push(f.occ);
  const items = occs.map((occ) => {
    const mine = fs.filter((f) => f.occ === occ);
    const rs = mine.flatMap((f) => f.rows);
    const label = occ ? ctx.subjectHtml(occ) : t2('No day in the data', 'ללא יום בנתונים');
    const ys = mine.map((f) => (f.year ? yearHtml(f.year) : '?')).join(', ');
    return `<li><a href="${esc(`${href}#${occId(occ)}`)}"><span class="rn-occ-t">${label}</span></a> <span class="ms-n">${num(rs.length)}</span> <span class="rn-occ-y">${ys}</span></li>`;
  }).join('');
  const rows = fs.flatMap((f) => f.rows);
  return `<section class="rn-home-farb"><h2>${t2('Farbrengens, by occasion', 'התוועדויות, לפי מועד')} <a class="ms-more" href="${esc(href)}">${ctx.statsHtml(rows)} <span aria-hidden="true">→</span></a></h2><p class="rn-intro">${t2('Each occasion with the years it was held.', 'כל מועד עם השנים שבהן נערכה.')}</p><ol class="rn-occs">${items}</ol></section>`;
}

const rnHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const p = params(route);
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const tot = sp !== null ? speakerTotal(ctx, sp) : null;
    const archive = sp !== null && tot && tot.recordings !== ctx.rows.length ? archiveHtml(ctx, ctx.speakerHtml(sp), tot, false) : '';
    const base = home.render(page, { ...route, params: { continue: true } }, ctx);
    let html = oneTeacher(ctx, swapHeroStats(ctx, base, heroLines(ctx, archive, ctx.rows, false)));
    const what = p['what'] ? `<p class="rn-what">${ctx.b(p['what'] as Bilingual)}</p>` : '';
    const at = html.indexOf('</header>');
    html = at < 0 ? what + html : html.slice(0, at + 9) + what + html.slice(at + 9);
    return html + doorsHtml(ctx, p) + startHtml(ctx, p['start'] as Start | undefined) + farbStrip(ctx);
  },
};
export default rnHome;
