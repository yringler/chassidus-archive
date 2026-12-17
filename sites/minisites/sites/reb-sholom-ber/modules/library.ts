/**
 * `/library/`: everything outside the halacha shiur (rows with no chasidut `area`), as labelled groups. A row goes
 * to the first group whose `where` it matches (the last group should match everything); the build fails if a row
 * matches none, so the counts add up.
 * params: intro?: {he,en}; groups: [{ title: {he,en}, sub?: {he,en}, where?: expr, series?: true (link the
 *   series page of the group's rows, which holds them: the group is then an entry linking there, not a list),
 *   split?: "person" | "year" }]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { areaOf, inSeries, newest, params, rowX, seriesHref, upYear, yearNote } from './lib';

interface G { title: Bilingual; sub?: Bilingual; where?: unknown; series?: boolean; split?: 'person' | 'year' }

function assign(ctx: SiteCtx, groups: G[]): { g: G; rows: RecordingDetail[] }[] {
  return ctx.cache('rsb:library', () => {
    const out = groups.map((g) => ({ g, rows: [] as RecordingDetail[] }));
    for (const r of ctx.rows.filter((x) => areaOf(x) === null)) {
      const hit = out.find((x) => ctx.filter([r], x.g.where).length === 1);
      if (!hit) throw new Error(`reb-sholom-ber /library/: row ${r.id} falls in no group`);
      hit.rows.push(r);
    }
    return out;
  });
}

function splitHtml(ctx: SiteCtx, g: G, rows: RecordingDetail[]): string {
  if (g.split === 'person') {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of rows) {
      const k = r.persons[0] ?? '';
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const keys = [...by.keys()].sort((a, b) => (ctx.subject(a)?.ord ?? 1e9) - (ctx.subject(b)?.ord ?? 1e9));
    return keys.map((k) => `<h3 class="rsb-h3">${k ? ctx.subjectHtml(k) : ctx.b({ en: 'Others', he: 'אחרים' })}</h3>${ctx.list(newest(by.get(k) ?? []).reverse(), { x: rowX, toolbar: false })}`).join('');
  }
  if (g.split === 'year') {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of [...rows].sort((a, b) => (a.class_date?.ceiling ?? '').localeCompare(b.class_date?.ceiling ?? '') || a.o - b.o)) {
      const k = String(upYear(r) ?? '');
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    return [...by].map(([y, rs]) => `<h3 class="rsb-h3">${y ? `<span class="rsb-span">${y}</span>` : ctx.b({ en: 'From Heichal Menachem', he: 'מהיכל מנחם' })}</h3>${ctx.list(rs, { x: rowX, toolbar: false })}`).join('');
  }
  return ctx.list(g.series ? inSeries(rows) : newest(rows).reverse(), { x: rowX });
}

const library: ModuleDef = {
  name: 'site:library',
  pages(route, ctx) {
    assign(ctx, (params(route)['groups'] ?? []) as G[]);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'הספרייה ותולדות', en: 'Library and history' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const gs = assign(ctx, (p['groups'] ?? []) as G[]).filter((x) => x.rows.length);
    const all = gs.flatMap((x) => x.rows);
    const intro = p['intro'] ? `<p class="rsb-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const secs: Sec[] = gs.map((x, i) => {
      const sids = new Set(x.rows.map((r) => r.series_id));
      const only = sids.size === 1 ? [...sids][0] : null;
      const href = x.g.series && only ? seriesHref(ctx, only) : null;
      const sub = x.g.sub ? `<p class="rsb-gsub">${ctx.b(x.g.sub)}</p>` : '';
      // a group its series page holds: an entry linking there (the page lists only what no narrower page holds)
      if (href) return { id: secId('g-', i + 1), label: ctx.b(x.g.title), count: x.rows.length, hours: ctx.stats(x.rows).h, href };
      return { id: secId('g-', i + 1), label: ctx.b(x.g.title), count: x.rows.length, hours: ctx.stats(x.rows).h, body: sub + splitHtml(ctx, x.g, x.rows) };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}${sections(ctx, secs, { closed: true, index: 'none' })}${yearNote(ctx)}`;
  },
};
export default library;
