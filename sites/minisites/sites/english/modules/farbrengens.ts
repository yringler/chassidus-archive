/**
 * english `site:farbrengens`: what a farbrengen is, in a few plain lines (site.json `intro`, draft for owner review), then
 * the days of the year they were held for, from Tishrei: a day with a page of its own (`/year/:cal/`) links to the
 * farbrengens there, with the count that page shows. This page lists only what no day page holds, in closed groups (200 a
 * page): the smaller days (fewer than FEW recordings join "Other days", each row naming its day), then the ones whose day
 * the data does not give.
 * A day the Farbrengen site has a page for links to it (`farbrengen` of the `/year/` route: its list of keys).
 * params: where: expr; intro: [{he,en}, …]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, pagePath, pagerHtml, PAGE_SIZE, pageTitle, secId, sections, type Chunk, type Sec } from '../../../framework/modules/util';
import { calRank, occasionsOf } from '../../paltiel/modules/lib';
import { num } from '../../../framework/shared/format';
import { yearX } from './lib';
import { farbDays, farbOrder, occHtml } from './year';

const FEW = 3;
interface G { id: string; label: string; key: string | null; x: (r: RecordingDetail) => [string, string] | null }
interface D { chunks: Chunk<G>[]; elsewhere: { g: G; n: number; page: number }[]; all: RecordingDetail[]; page: number; pages: number }

/** The first occasion of a row in calendar order (each farbrengen is listed once). */
const first = (ctx: SiteCtx, r: RecordingDetail) => occasionsOf(ctx, r).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))[0] ?? null;

function groups(ctx: SiteCtx, rows: RecordingDetail[]): { group: G; rows: RecordingDetail[] }[] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) m.set(first(ctx, r), [...(m.get(first(ctx, r)) ?? []), r]);
  const days = [...m].filter((e): e is [string, RecordingDetail[]] => e[0] !== null).sort((a, b) => calRank(ctx, a[0]) - calRank(ctx, b[0]));
  const out: { group: G; rows: RecordingDetail[] }[] = days.filter(([, rs]) => rs.length >= FEW)
    .map(([sid, rs]) => ({ group: { id: secId('d-', ctx.sectionKey(sid)), label: ctx.subjectHtml(sid), key: ctx.sectionKey(sid), x: yearX }, rows: farbOrder(rs) }));
  const dayX = (r: RecordingDetail): [string, string] => {
    const s = ctx.subject(first(ctx, r) as string);
    const y = yearX(r);
    const d: [string, string] = [s?.label_en ?? s?.label_he ?? '', s?.label_he ?? s?.label_en ?? ''];
    return y ? [`${d[0]} · ${y[0]}`, `${d[1]} · ${y[1]}`] : d;
  };
  const few = days.filter(([, rs]) => rs.length < FEW).flatMap(([, rs]) => farbOrder(rs));
  if (few.length) out.push({ group: { id: 'd-other', label: ctx.b({ en: 'Other days', he: 'ימים נוספים' }), key: null, x: dayX }, rows: few });
  const none = m.get(null);
  if (none?.length) out.push({ group: { id: 'd-none', label: ctx.b({ en: 'The day is not given', he: 'היום לא צוין' }), key: null, x: yearX }, rows: farbOrder(none) });
  return out;
}

const mod: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    const rows = ctx.filter(ctx.rows, route.params?.['where']);
    const held = new Set(farbDays(ctx).flatMap((d) => d.rows));
    const pages = chunkGroups(ctx, groups(ctx, rows.filter((r) => !held.has(r))), PAGE_SIZE);
    // Every page's index names every day, wherever it is listed.
    const on = pages.flatMap((cs, i) => cs.map((c) => ({ g: c.group, n: c.rows.length, page: i + 1 })));
    return pages.map((chunks, i): PageSpec => ({
      path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(route.title ?? ctx.site.name, i + 1),
      data: { chunks, elsewhere: on.filter((x) => x.page !== i + 1), all: rows, page: i + 1, pages: pages.length } satisfies D,
    }));
  },
  render(page, route, ctx) {
    const d = page.data as D;
    const yearRoute = ctx.routes.find((r) => r.module === 'site:year' && !r.path.includes(':'));
    const there = new Set((yearRoute?.params?.['farbrengen'] ?? []) as string[]);
    const intro = d.page === 1 ? ((route.params?.['intro'] ?? []) as Bilingual[]).map((x) => `<p class="page-intro">${ctx.b(x)}</p>`).join('') : '';
    const secs = d.chunks.map(({ group: g, rows, cont }): Sec => ({
      id: cont ? `${g.id}-c` : g.id,
      label: `${g.label}${cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`,
      count: rows.length,
      hours: ctx.stats(rows).h,
      body: ctx.list(rows, { x: g.x, toolbar: false }),
      ...(g.key && there.has(g.key) ? { links: `<a href="/farbrengen/day/${esc(g.key)}/">${ctx.b({ en: 'In every language, on the Farbrengen site', he: 'בכל השפות, באתר ההתוועדויות' })} <span aria-hidden="true">→</span></a>` } : {}),
    }));
    const days = farbDays(ctx).map((x) => `<li><a href="${esc(x.href)}">${occHtml(ctx, x.sid)}</a> <span class="ms-n">${num(x.rows.length)}</span></li>`).join('');
    const byDay = days && d.page === 1 ? `<section id="by-day"><h2>${ctx.b({ en: 'By the day', he: 'לפי היום' })}</h2><ul class="yr-chips">${days}</ul></section><h2>${ctx.b({ en: 'Other farbrengens', he: 'התוועדויות נוספות' })}</h2>` : '';
    const out = (want: (p: number) => boolean) => d.elsewhere.filter((x) => want(x.page)).map((x): Sec => ({ id: x.g.id, label: x.g.label, count: x.n, href: `${ctx.base}${pagePath(route.path, x.page)}#${x.g.id}` }));
    const why = d.pages > 1 ? `<p class="ms-note" data-paged-why>${ctx.b({ en: 'These have no day page to go on, so they run over two pages. The list below covers both.', he: 'להתוועדויות האלה אין עמוד של יום, ולכן הן בשני עמודים. הרשימה שלמטה כוללת את שניהם.' })}</p>` : '';
    return (`${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(d.all, true))}${intro}${byDay}${why}<div data-ms-queue>${sections(ctx, [...out((n) => n < d.page), ...secs, ...out((n) => n > d.page)], { closed: true })}</div>${pagerHtml(ctx, { base: route.path, page: d.page, pages: d.pages })}`);
  },
};
export default mod;
