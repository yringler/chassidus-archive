/**
 * His weekly halacha classes: `/halacha/` the areas (chasidut `area`, a hand-made group of video.chasidut.net's
 * halacha subcategories: `RecordingDetail.chasidut.area.key`), each with its subjects (the series, `series_id`: one
 * subcategory) and their years; `/halacha/:area/` one area, a group per subject, each in class order.
 * Rows of the program with no area are listed on `/halacha/` itself.
 *
 * params (/halacha/): program: key; areas: [{key, slug, label:{he,en}, sub?:{he,en}}]; intro?
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { secId } from '../../../framework/modules/util';
import { chron, doorRows, gbody, gpages, grp, groupPage, intro, nOf, params, yearSpan, type GPage, type Group, type R } from './rcs';

interface Area { key: string; slug: string; label: Bilingual; sub?: Bilingual }

function top(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:halacha' && !x.path.includes(':'));
  if (!r) throw new Error('reb-chaim-shalom: no /halacha/ route');
  return r;
}

function areas(ctx: SiteCtx): Area[] {
  return (top(ctx).params?.['areas'] ?? []) as Area[];
}

function rows(ctx: SiteCtx): R[] {
  return doorRows(ctx, String(top(ctx).params?.['program'] ?? 'halacha'));
}

function areaRows(ctx: SiteCtx, key: string): R[] {
  return ctx.cache(`rcs:area:${key}`, () => rows(ctx).filter((r) => r.chasidut?.area?.key === key));
}

function seriesGroups(ctx: SiteCtx, rs: R[]): Group[] {
  const m = new Map<string, R[]>();
  for (const r of rs) m.set(r.series_id ?? 'none', [...(m.get(r.series_id ?? 'none') ?? []), r]);
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([id, xs]) => {
    const s = ctx.model.series.get(id);
    const name = s ? `<span lang="he" dir="rtl">${esc(s.label_parts[s.label_parts.length - 1] ?? s.label)}</span>` : ctx.b({ en: 'No subject', he: 'בלי נושא' });
    return grp(secId('s-', id), `${name} ${yearSpan(ctx, xs)}`, chron(xs));
  });
}

function areaPages(ctx: SiteCtx, route: { path: string }): PageSpec[] {
  return ctx.cache(`rcs:areapages:${route.path}`, () => areas(ctx).filter((a) => areaRows(ctx, a.key).length).flatMap((a) =>
    gpages(ctx, route.path.replace(':area', a.slug), { area: a.slug }, a.label, seriesGroups(ctx, areaRows(ctx, a.key)), { area: a.key })));
}

const halacha: ModuleDef = {
  name: 'site:halacha',
  pages(route, ctx) {
    for (const r of rows(ctx)) {
      const a = r.chasidut?.area?.key;
      if (a && !areas(ctx).some((x) => x.key === a)) throw new Error(`reb-chaim-shalom: row ${r.id} has halacha area ${a}, not in /halacha/ params.areas`);
    }
    if (route.path.includes(':area')) return areaPages(ctx, route);
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Halacha', he: 'הלכה' } }];
  },
  render(page, route, ctx) {
    const ar = ctx.routes.find((x) => x.module === 'site:halacha' && x.path.includes(':area'));
    if (route.path.includes(':area')) {
      const d = page.data as GPage & { area: string };
      const a = areas(ctx).find((x) => x.key === d.area) as Area;
      const rs = areaRows(ctx, a.key);
      const chips = areas(ctx).filter((x) => x.key !== a.key && areaRows(ctx, x.key).length).map((x) => `<a class="rcs-chip" href="${esc(ctx.href('site:halacha', () => true, { area: x.slug }) ?? '#')}">${ctx.b(x.label)}</a>`).join(' ');
      const note = `<p class="rcs-note">${ctx.b({ en: 'Each subject as chasidut.net files it, in the order he taught it (the year beside a class is the year he gave it, where it is known).', he: 'כל נושא כפי שהוא מסודר בחסידות.נט, לפי סדר הלימוד (השנה ליד שיעור היא שנת השיעור, כשהיא ידועה).' })}</p>`;
      return `${pageHead(ctx, ctx.b(a.label), `${ctx.statsHtml(rs)} ${yearSpan(ctx, rs)}`)}${a.sub ? `<p class="rcs-intro">${ctx.b(a.sub)}</p>` : ''}<p class="rcs-links">${chips}</p>${note}${gbody(ctx, d)}`;
    }
    const all = rows(ctx);
    const pages = ar ? areaPages(ctx, ar) : [];
    const parts = areas(ctx).map((a) => {
      const rs = areaRows(ctx, a.key);
      if (!rs.length) return '';
      const href = ctx.href('site:halacha', () => true, { area: a.slug });
      const lines = seriesGroups(ctx, rs).map((g) => {
        const xs = g.subs[0]?.rows ?? [];
        const at = groupPage(pages.filter((pg) => (pg.data as { area: string }).area === a.key), g.id);
        return `<li><a href="${esc(`${ctx.base}${at ?? ''}#${g.id}`)}">${g.label}</a> ${nOf(ctx, xs)}</li>`;
      }).join('');
      return `<section class="rcs-area"><h2>${href ? `<a href="${esc(href)}">${ctx.b(a.label)}</a>` : ctx.b(a.label)} ${nOf(ctx, rs)}</h2>${a.sub ? `<p class="rcs-gsub">${ctx.b(a.sub)}</p>` : ''}<ol class="rcs-toc">${lines}</ol></section>`;
    }).join('');
    const none = all.filter((r) => !r.chasidut?.area);
    const loose = none.length ? `<section class="rcs-sec"><h2>${ctx.b({ en: 'In no area', he: 'בלי תחום' })} ${nOf(ctx, none)}</h2>${ctx.list(chron(none))}</section>` : '';
    return `${pageHead(ctx, ctx.b(page.title), `${ctx.statsHtml(all)} ${yearSpan(ctx, all)}`)}${intro(ctx, params(route))}<div class="rcs-areas">${parts}</div>${loose}`;
  },
};
export default halacha;
