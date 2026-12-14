/**
 * Hemshech Samach-Vav as a depth gauge.
 *   `/samach-vav/`           the hemshech's maamarim in the data's order (`hemshechim.json`), a row of
 *                            cells per track: filled where he taught the maamar (parts, hours); then
 *                            the maamarim as a list, and the rows no maamar holds.
 *   `/samach-vav/:maamar/`   one maamar: the Yiddish and the Hebrew classes side by side, with links to
 *                            the maamar across teachers on the hemshechim site.
 * A row's maamar is `RecordingDetail.hemshech.maamar` (the data places it; nothing is read from titles).
 * params: hemshech: "samach-vav"
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Hemshech, type RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { classList, columnsHtml, hoursOf, LANGS, langChip, params, SEP, type Lang } from './lib';
import { legend } from './tanya';

interface Placed { h: Hemshech; by: RecordingDetail[][]; other: RecordingDetail[]; rows: RecordingDetail[] }

export function placed(ctx: SiteCtx, key: string): Placed | null {
  return ctx.cache(`gp:hm:${key}`, () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    const all = existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
    const h = all.find((x) => x.key === key);
    if (!h) return null;
    const rows = ctx.rows.filter((r) => r.work.includes(h.work));
    const at = new Map(h.maamarim.map((m, i) => [m.key, i]));
    const by: RecordingDetail[][] = h.maamarim.map(() => []);
    const other: RecordingDetail[] = [];
    for (const r of rows) {
      const i = r.hemshech?.hemshech === key && r.hemshech.maamar ? at.get(r.hemshech.maamar) : undefined;
      if (i === undefined) other.push(r);
      else (by[i] as RecordingDetail[]).push(r);
    }
    return { h, by, other, rows };
  });
}

function mHref(ctx: SiteCtx, route: string, k: string): string {
  return `${ctx.base}${route}${encodeURIComponent(k)}/`;
}

const mod: ModuleDef = {
  name: 'site:samachvav',
  pages(route, ctx) {
    const key = String(params(route)['hemshech'] ?? 'samach-vav');
    const pl = placed(ctx, key);
    if (!route.path.includes(':maamar')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'המשך תרס"ו', en: 'Hemshech Samach-Vav' }, data: null }];
    if (!pl) return [];
    return pl.h.maamarim.flatMap((m, i) => ((pl.by[i] ?? []).length
      ? [{ path: route.path.replace(':maamar', encodeURIComponent(m.key)), vars: { maamar: m.key }, title: { he: m.he, en: m.en }, data: i }]
      : []));
  },
  render(page, route, ctx) {
    const key = String(params(route)['hemshech'] ?? 'samach-vav');
    const pl = placed(ctx, key);
    const base = route.path.includes(':maamar') ? route.path.slice(0, route.path.indexOf(':maamar')) : route.path;
    if (!pl) return pageHead(ctx, ctx.b(page.title));
    const n = pl.h.maamarim.length;
    if (page.data === null) {
      // The gauge: one row of cells per track, maamar 1 … n.
      const rowsFor = (l: Lang) => pl.h.maamarim.map((m, i) => {
        const rs = (pl.by[i] ?? []).filter((r) => r.l === l);
        const lab = `${i + 1}. <span lang="he" dir="rtl">${esc(m.he)}</span>`;
        if (!rs.length) return `<li class="gp-g gp-g-empty"><span class="gp-vh">${lab}</span></li>`;
        return `<li class="gp-g" data-l="${l}" style="--h:${Math.min(1, hoursOf(rs) / 20).toFixed(2)}"><a href="${esc(mHref(ctx, base, m.key))}" title="${esc(`${i + 1}. ${m.he}: ${rs.length}`)}"><span class="gp-g-n">${num(rs.length)}</span><span class="gp-vh">${lab}, ${num(hoursOf(rs))} ${ctx.t('hours')}</span></a></li>`;
      }).join('');
      const gauge = LANGS.map((l) => {
        const rs = pl.rows.filter((r) => r.l === l);
        const taught = pl.h.maamarim.filter((_m, i) => (pl.by[i] ?? []).some((r) => r.l === l)).length;
        return `<div class="gp-gauge-row" data-l="${l}"><p class="gp-gauge-h">${langChip(ctx, l)} ${num(taught)} ${bi(`of ${n} maamarim`, `מתוך ${n} מאמרים`)}${SEP}${ctx.statsHtml(rs)}</p><ol class="gp-gauge">${rowsFor(l)}</ol></div>`;
      }).join('');
      const scale = `<p class="gp-gauge-scale" aria-hidden="true"><span>1</span><span>${n}</span></p>`;
      const list = pl.h.maamarim.map((m, i) => {
        const rs = pl.by[i] ?? [];
        if (!rs.length) return '';
        const per = LANGS.map((l) => {
          const x = rs.filter((r) => r.l === l);
          return x.length ? `${langChip(ctx, l)} ${num(x.length)}` : '';
        }).filter(Boolean).join(' ');
        return `<li><a href="${esc(mHref(ctx, base, m.key))}"><span class="gp-no">${i + 1}</span> <span lang="he" dir="rtl">${esc(m.he)}</span></a> <span class="ms-n">${per}${SEP}${num(hoursOf(rs))} ${ctx.t('hours')}</span>${m.when ? ` <span class="gp-when">${ctx.b(m.when)}</span>` : ''}</li>`;
      }).join('');
      const other = pl.other.length ? `<section class="gp-loose"><h2>${bi('Classes on the hemshech not placed at one maamar', 'שיעורים בהמשך שלא שויכו למאמר אחד')} <span class="ms-n">${num(pl.other.length)}</span></h2>${classList(ctx, pl.other, 3)}</section>` : '';
      const out = `<p class="gp-links"><a href="/hemshechim/${esc(key)}/">${bi('The hemshech with every teacher: the hemshechim collection', 'ההמשך אצל כל מגידי השיעור: אוסף ההמשכים')} →</a></p>`;
      const sub = `${ctx.b(pl.h.years)}${SEP}${ctx.statsHtml(pl.rows)}`;
      return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="gp-intro">${bi(`The ${n} maamarim of the hemshech in order, as the data places them (a draft order, for owner review). A filled cell is a maamar he taught; its number is the parts.`, `${n} מאמרי ההמשך לפי הסדר, כפי שהם מסודרים בנתונים (סדר טיוטה, לבדיקת הבעלים). משבצת מלאה היא מאמר שלימד; המספר בה הוא מספר החלקים.`)}</p>${legend(ctx, ['maamar', 'מאמר'])}<div class="gp-gauges">${gauge}${scale}</div><h2>${bi('The maamarim he taught', 'המאמרים שלימד')}</h2><ol class="gp-mlist">${list}</ol>${other}${out}`;
    }
    const i = page.data as number;
    const m = pl.h.maamarim[i];
    if (!m) return '';
    const rs = pl.by[i] ?? [];
    const taught = pl.h.maamarim.map((x, j) => ({ x, j })).filter(({ j }) => (pl.by[j] ?? []).length);
    const at = taught.findIndex(({ j }) => j === i);
    const nav = (t: { x: { key: string; he: string }; j: number } | undefined) => (t ? { href: mHref(ctx, base, t.x.key), label: `${t.j + 1}. <span lang="he" dir="rtl">${esc(t.x.he)}</span>` } : null);
    const no = bi(`Maamar ${i + 1} of ${n}`, `מאמר ${i + 1} מתוך ${n}`);
    const sub = `${no}${m.when ? `${SEP}${ctx.b(m.when)}` : ''}${SEP}${ctx.statsHtml(rs)}`;
    const links = `<p class="gp-links"><a href="${esc(`${ctx.base}${base}`)}">${ctx.b(pl.h.name)}</a>${SEP}<a href="${esc(`/hemshechim/${key}/m/${encodeURIComponent(m.key)}/`)}">${bi('This maamar with every teacher', 'המאמר אצל כל מגידי השיעור')} →</a></p>`;
    return `${pageHead(ctx, `<span lang="he" dir="rtl">${esc(m.he)}</span>`, sub)}${links}${columnsHtml(ctx, rs, { gaps: true })}${prevNext(ctx, nav(taught[at - 1]), nav(taught[at + 1]))}`;
  },
};
export default mod;
