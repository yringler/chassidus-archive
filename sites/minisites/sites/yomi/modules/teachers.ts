/**
 * `site:teachers`: everyone who gives a Hayom Yom, `/hayom-yom/teachers/`: a table of teachers (days of the year each has,
 * the class years, his recordings, "Make him my teacher") and a page for each, `/hayom-yom/teachers/<id>/`, by month and day
 * (_lib/daily.ts). A count opens exactly those recordings: his own site's Hayom Yom page where a site has one (`sites`),
 * else his page here. Teachers of fewer than MIN recordings are listed on the page itself.
 * The button and the day card share one choice (`data-ms-myteacher`, framework/client/prefs.ts).
 * params: where: expr; first: speaker id (the default teacher); sites?: { <speaker id>: "/<site>/<path>/" }; intro?: {en, he}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { bySpeaker, group, hebYear, type Params } from '../../../framework/modules/util';
import { GROUP_MIN } from '../../../framework/modules/outline';
import { num } from '../../../framework/shared/format';
import daily from '../../_lib/daily';
import { daysOf, newestFirst, taughtX, taughtYear, teacherRank } from '../../_lib/hayomyom';

interface T { sp: number; rows: RecordingDetail[] }
const prm = (r: RouteConfig) => (r.params ?? {}) as Params;

function teachers(ctx: SiteCtx, route: RouteConfig): { big: T[]; small: RecordingDetail[] } {
  const p = prm(route);
  const rows = ctx.filter(ctx.rows, p['where']);
  const rank = teacherRank(ctx, rows, p['first'] as number);
  const all = bySpeaker(rows);
  const big = all.filter((t): t is [number, RecordingDetail[]] => t[0] !== null && t[1].length >= GROUP_MIN).sort((a, b) => rank(a[0]) - rank(b[0]));
  const on = new Set(big.map((t) => t[0]));
  return { big: big.map(([sp, rs]) => ({ sp, rows: rs })), small: rows.filter((r) => r.speaker_id === null || !on.has(r.speaker_id)) };
}

/** The route a teacher's page is listed by: the shared by-day list over his rows. */
function own(ctx: SiteCtx, route: RouteConfig, sp: number): RouteConfig {
  const n = ctx.speakerPair(sp);
  const name: Bilingual = { he: n?.[0] ?? n?.[1] ?? '', en: n?.[1] ?? n?.[0] ?? '' };
  return {
    ...route, path: `${route.path}${sp}/`, title: { en: `Hayom Yom · ${name.en}`, he: `היום יום · ${name.he}` },
    params: { where: { all: [prm(route)['where'], { speaker: sp }] }, outline: ['month'], heads: 'day', chips: [], taught: true },
  };
}

const mod: ModuleDef = {
  name: 'site:teachers',
  pages(route, ctx) {
    const sites = (prm(route)['sites'] ?? {}) as Record<string, string>;
    const out: PageSpec[] = [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
    for (const { sp } of teachers(ctx, route).big) {
      if (sites[sp]) continue;
      const r = own(ctx, route, sp);
      for (const q of daily.pages(r, ctx)) out.push({ ...q, ...(q.path === r.path ? { speaker: sp, crumb: ctx.speakerHtml(sp) } : {}), data: { route: r, q } });
    }
    return out;
  },
  render(page, route, ctx) {
    const d = page.data as { route: RouteConfig; q: PageSpec } | undefined;
    if (d) return daily.render(d.q, d.route, ctx);
    const p = prm(route);
    const sites = (p['sites'] ?? {}) as Record<string, string>;
    const { big, small } = teachers(ctx, route);
    const y = (n: number) => ctx.b({ en: String(n), he: hebYear(n) });
    const tr = big.map(({ sp, rows }) => {
      const ys = rows.map(taughtYear).filter((x): x is number => x !== null);
      const lo = Math.min(...ys);
      const hi = Math.max(...ys);
      const years = ys.length ? (lo === hi ? y(lo) : `${y(lo)}–${y(hi)}`) : '—';
      const href = sites[sp] ?? `${ctx.base}${route.path}${sp}/`;
      return `<tr><th scope="row">${ctx.speakerHtml(sp)}</th><td>${num(daysOf(rows).size)}</td><td class="ms-c-y">${years}</td><td><a href="${esc(href)}">${num(rows.length)}</a></td><td><button type="button" class="ms-chip hy-mine" data-ms-myteacher="${sp}">${ctx.t('myTeacherSet')}</button></td></tr>`;
    }).join('');
    const h = (en: string, he: string) => `<th scope="col">${ctx.b({ en, he })}</th>`;
    const table = `<table class="ms-who hy-who"><thead><tr>${h('Teacher', 'מגיד שיעור')}${h('Days of the year', 'ימים בשנה')}${h('Years', 'שנים')}${h('Recordings', 'שיעורים')}${h('On the daily page', 'בעמוד היומי')}</tr></thead><tbody>${tr}</tbody></table>`;
    const rest = small.length ? group(ctx.b({ en: 'A recording or two each', he: 'שיעור או שניים לכל אחד' }), ctx.list(newestFirst(small), { x: taughtX, toolbar: false }), { count: small.length, id: 'others', open: false }) : '';
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.filter(ctx.rows, p['where'])))}${p['intro'] ? `<p class="ms-sub">${ctx.b(p['intro'] as Bilingual)}</p>` : ''}${table}${rest}`;
  },
};
export default mod;
