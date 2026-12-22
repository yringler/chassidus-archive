/**
 * Shared by the mini-sites (not a site: no site.json). `site:daily` of yomi, and `site:hayomyom` of a teacher's site
 * whose daily Hayom Yom classes are listed by date (reb-leibel, farkash): each re-exports this module.
 *
 * One daily cycle as a list with headings, outlined when it is long (AGENTS.md
 * "Pagination and counts"). Up to 400 rows: the whole list on one or two pages of 200. Longer:
 * an outline (`outline` param, framework/modules/outline.ts) whose entries open narrower pages
 * that list exactly the rows they count, e.g. `/tanya/` → `/tanya/01/`.
 *
 * A month page (DESIGN C4) opens with the month as a grid of 30 days, each day with rows linking
 * to it below. The days sit in runs of ten (1–10, 11–20, 21–30) as closed groups, each day under
 * its own heading (`d-MM-DD`) with "The whole day" (`/d/<MM-DD>/`, every cycle of the day). A
 * month of one row a day (Hayom Yom, Sicha Yomi) of 60 rows or fewer is one clear sequence: the
 * page is one list whose rows carry the day ids, and the page is `data-long="ordered"`. Months have
 * prev/next at the foot. A Rambam book page lists its halachos as closed groups, each linking to
 * the halachos on the Rambam site.
 *
 * params:
 *   where:    expr          the cycle's rows
 *   outline?: levels         e.g. ["month", "day"] or ["book"]
 *   heads?:   "day" | "hilchos"
 *             "day": by day of the luach, as above. "hilchos": a group per halachos of the
 *             Mishneh Torah in the Rambam's order, rows in chapter order (rambam/modules/lib).
 *             Default: no headings.
 *   chips?:   ["l", "sp"]    as shelf (default ["l"])
 *   today_card?: key | key[]  card keys of the site's day route (`site:day` `cards[].key`, e.g.
 *             "tanya" or ["rambam3", "rambam1"]): the root page opens with a "Today" hero that
 *             shows today's cards for this cycle (util.todayBoxHtml; client initToday imports
 *             `#card-<key>` from today's day page). Without script: a link to `/today#card-<key>`.
 *   taught?: true   rows say the class year (`class_date.taught_year`, a stated date only), and within a day
 *             the newest year comes first (Hayom Yom: the same day taught again in other years).
 *   teachers?: speaker id   the same, for a cycle several teachers read: within a day the rows go teacher by teacher,
 *             this one first, then by how many days of the year each has (_lib/hayomyom.ts teacherRank).
 *   root_link?: {href: site path, label: {en, he}}   a line under the root page's heading (yomi: the teachers).
 *   intro?: {en, he}   a line of text under the root page's heading.
 *   day_href?: "/yomi/d/:key/#card-hayomyom"   where a day's heading links on another site (:key = MM-DD), instead of
 *             this site's `site:day`; `month_href?: "/yomi/hayom-yom/:key/"` the same month there, at the foot of a month page.
 * A by-day list short enough for one or two pages (400 rows) with no `month` narrowing it is grouped by month: closed
 * groups, each row labelled with its day.
 * The day level never links `/d/<MM-DD>/` as a count: those pages hold every cycle of the day.
 * A daily-Tanya row carries the part of the chapter(s) its portion is ("Middle of Likkutei Amarim,
 * Chapter 4"), from `RecordingDetail.tanya_portion.chapters` (never from its title).
 *
 * Every list page registers the anchors it holds (`d-MM-DD`, a halachos' `g-…`) with
 * `_lib/anchors.ts` under the route's path, so a day page's card can link to the page and
 * anchor where its portion sits in this list (`_lib/day.ts`, a card's `list` param).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../build/context';
import { num } from '../../framework/shared/format';
import { STRINGS } from '../../framework/shared/i18n';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../../framework/modules/outline';
import { calOrder, chunkGroups, dayHtml, dayName, group, langChips, monthGrid, monthHtml, pagePath, pagerHtml, PAGE_SIZE, pageTitle, secAllButton, sections, siblings, speakerChips, str, todayBoxHtml, type Chunk, type Link, type Params, type Sec } from '../../framework/modules/util';
import { portionRowLabel } from '../../framework/modules/tanya';

const t2 = (en: string, he: string): string => bi(en, he);
import { chapterOrder, halAnchor, halName, rambam } from '../rambam/modules/lib';
import type { Bilingual } from '@tlt/data/types';
import type { RouteConfig } from '../../build/config';
import { listAnchors } from './anchors';
import { taughtX, teacherRank, taughtYear } from './hayomyom';

/** The day route's card keys this cycle shows today (`today_card`). */
function todayCards(p: Params): string[] {
  const v = p['today_card'];
  const keys = typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  return keys;
}

/** A card's colour, from the site's day route (`cards[].color`), for the hero heading. */
function cardColor(ctx: SiteCtx, key: string): string | undefined {
  for (const r of ctx.site.routes as RouteConfig[]) {
    const cards = (r.params as Params | undefined)?.['cards'];
    if (!Array.isArray(cards)) continue;
    const c = (cards as { key?: unknown; color?: unknown }[]).find((x) => x.key === key);
    if (c && typeof c.color === 'string') return c.color;
  }
  return undefined;
}

/** The "Today" hero of a cycle's root page. */
function todayHero(ctx: SiteCtx, route: RouteConfig, keys: string[]): string {
  const name: Bilingual = route.nav ?? route.title ?? ctx.site.name;
  const [en, he] = STRINGS.todayFor;
  const fallback = bi(en.replace('{}', name.en), he.replace('{}', name.he));
  const title = `<span class="ms-today-k">${ctx.t('today')}</span> <span class="ms-today-c">${ctx.b(name)}</span>`;
  const color = keys[0] ? cardColor(ctx, keys[0]) : undefined;
  return todayBoxHtml(ctx, { cards: keys, title, fallback, ...(color ? { color } : {}) });
}

interface Head { key: string | null; html: string; href: string | null; count: number }
/** Order of two rows of one day: by teacher and class year where the route says so (`teachers`, `taught`), else as they come. */
function dayOrder(ctx: SiteCtx, p: Params): (a: RecordingDetail, b: RecordingDetail) => number {
  const first = p['teachers'];
  if (typeof first !== 'number' && p['taught'] !== true) return () => 0;
  const rank = typeof first === 'number' ? teacherRank(ctx, ctx.filter(ctx.rows, p['where']), first) : () => 0;
  return (a, b) => rank(a.speaker_id) - rank(b.speaker_id) || (taughtYear(b) ?? 0) - (taughtYear(a) ?? 0);
}
const saysYear = (p: Params): boolean => p['taught'] === true || typeof p['teachers'] === 'number';

/** A row's extra label on these lists: the class year, or the part of the chapter a Tanya portion is. */
function rowX(ctx: SiteCtx, p: Params, r: RecordingDetail): [string, string] | null {
  return saysYear(p) ? taughtX(r) : portionRowLabel(ctx, r);
}
const xHref = (tpl: unknown, key: string): string | null => (typeof tpl === 'string' && tpl.startsWith('/') && tpl.includes(':key') ? tpl.replace(':key', key) : null);

interface Data {
  chunks: Chunk<Head>[]; all: RecordingDetail[]; base: string; page: number; pages: number; trail: Crumb[]; label: string | null; unsplit: boolean;
  month: string | null; ordered: boolean; pageOf: Record<string, number>; sibs: { prev: Link | null; next: Link | null; at: [number, number] } | null;
}

const firstCal = (r: RecordingDetail) => Math.min(...r.cal.map(calOrder), 1e6);

/** Rows under a heading per luach day (each row once, under its first day in `month` if given). */
function byDay(ctx: SiteCtx, p: Params, rows: RecordingDetail[], month: string | undefined): { group: Head; rows: RecordingDetail[] }[] {
  const m = new Map<string | null, RecordingDetail[]>();
  const cmp = dayOrder(ctx, p);
  for (const r of [...rows].sort((a, b) => firstCal(a) - firstCal(b) || cmp(a, b) || a.o - b.o)) {
    const days = r.cal.filter((c) => /^cal:\d\d-\d\d$/.test(c) && (!month || c.slice(4, 6) === month)).sort((a, b) => calOrder(a) - calOrder(b));
    const k = days[0] ?? null;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] === null ? 1e7 : calOrder(a[0])) - (b[0] === null ? 1e7 : calOrder(b[0])))
    .map(([k, rs]) => ({
      group: { key: k, html: k ? dayHtml(ctx, k) : ctx.t('noKey'), href: k ? (xHref(p['day_href'], k.slice(4)) ?? ctx.href('site:day', () => true, { cal: k.slice(4) })) : null, count: rs.length },
      rows: rs,
    }));
}

/** Rows under a heading per halachos, in the Rambam's order (chapters in order); others last. */
function byHilchos(ctx: SiteCtx, rows: RecordingDetail[]): { group: Head; rows: RecordingDetail[] }[] {
  const R = rambam(ctx);
  const mine = new Set(rows.map((r) => r.id));
  const seen = new Set<string>();
  const out: { group: Head; rows: RecordingDetail[] }[] = [];
  for (const h of R.hals) {
    const rs: RecordingDetail[] = [];
    for (const c of h.chaps) for (const r of chapterOrder(ctx, c.rows)) if (mine.has(r.id) && !seen.has(r.id)) { seen.add(r.id); rs.push(r); }
    for (const r of h.loose) if (mine.has(r.id) && !seen.has(r.id)) { seen.add(r.id); rs.push(r); }
    if (rs.length) out.push({ group: { key: h.sid, html: halName(h), href: ctx.href('site:halachos', () => true, { book: h.book.key, hal: h.key }), count: rs.length }, rows: rs });
  }
  const rest = rows.filter((r) => !seen.has(r.id));
  if (rest.length) out.push({ group: { key: null, html: ctx.t('other'), href: null, count: rest.length }, rows: rest });
  return out;
}

/** Ten-day runs of a month page. */
const RUNS: [number, number, [string, string]][] = [[1, 10, ['Days 1–10', 'ימים א–י']], [11, 20, ['Days 11–20', 'ימים יא–כ']], [21, 30, ['Days 21–30', 'ימים כא–ל']]];
const ORDERED_MAX = 60;

function dayOf(key: string | null): number {
  return key ? Number(key.slice(7)) : 0;
}

/** Rows as a compact list, the first row of each day holding an empty anchor with that day's id
 *  (the row keeps its own `r<id>` id, which deep links use). */
function idList(ctx: SiteCtx, x: (r: RecordingDetail, day: string | null) => [string, string] | null, groups: { group: Head; rows: RecordingDetail[]; cont?: boolean }[]): string {
  const items = groups.map((g) => g.rows.map((r, i) => {
    const li = ctx.row(r, x(r, g.group.key));
    return i === 0 && g.group.key && !g.cont ? li.replace(/^(<li[^>]*>)/, `$1<span class="ms-anchor" id="d-${g.group.key.slice(4)}"></span>`) : li;
  }).join('')).join('');
  return `<div class="ms-listwrap"><ul class="ms-list ms-list-c" data-ms-list>${items}</ul></div>`;
}

/** A by-day list no month narrows (up to 400 rows): closed groups by month, each row labelled with its day. */
function byMonths(ctx: SiteCtx, p: Params, chunks: Chunk<Head>[]): string {
  const months = new Map<string | null, Chunk<Head>[]>();
  for (const c of chunks) {
    const mm = c.group.key ? c.group.key.slice(4, 6) : null;
    months.set(mm, [...(months.get(mm) ?? []), c]);
  }
  const x = (r: RecordingDetail, day: string | null): [string, string] | null => {
    const y = rowX(ctx, p, r);
    if (!day) return y;
    const n = dayName(ctx, day);
    return y ? [`${n.en} · ${y[0]}`, `${n.he} · ${y[1]}`] : [n.en, n.he];
  };
  return [...months].map(([mm, cs]) => {
    const rows = cs.flatMap((c) => c.rows);
    return group(mm ? monthHtml(ctx, mm) : ctx.t('noKey'), idList(ctx, x, cs), { id: mm ? `m-${mm}` : 'g-none', count: rows.length, hours: ctx.stats(rows).h, level: 2 });
  }).join('');
}

function body(ctx: SiteCtx, p: Params, d: Data, heads: string | undefined): string {
  const chunks = d.chunks;
  const x1 = (r: RecordingDetail) => rowX(ctx, p, r);
  if (heads === 'day') {
    if (!d.month) return byMonths(ctx, p, chunks);
    const ordered = d.ordered;
    // One clear sequence: one list, the grid above is its index.
    if (ordered) return idList(ctx, x1, chunks);
    const out: string[] = [];
    const runOf = (k: string | null) => RUNS.findIndex(([a, b]) => dayOf(k) >= a && dayOf(k) <= b);
    for (const ri of [0, 1, 2, -1]) {
      const cs = chunks.filter((c) => runOf(c.group.key) === ri);
      if (!cs.length) continue;
      const rows = cs.flatMap((c) => c.rows);
      const label = ri >= 0 ? t2(...(RUNS[ri] as [number, number, [string, string]])[2]) : ctx.t('noKey');
      const inner = ordered
        ? idList(ctx, x1, cs)
        : cs.map((c) => {
          const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
          const id = c.group.key && !c.cont ? ` id="d-${c.group.key.slice(4)}"` : '';
          const more = c.group.href ? ` <a class="yo-more" href="${esc(c.group.href)}">${p['day_href'] ? t2('Every teacher', 'כל מגידי השיעור') : ctx.t('wholeDay')} <span class="ms-arr" aria-hidden="true">→</span></a>` : '';
          return `<h3 class="ms-subhead"${id}>${c.group.html}${cont} <span class="ms-n">${num(c.rows.length)}</span>${more}</h3>${ctx.list(c.rows, { toolbar: false, cls: 'ms-list-c', x: x1 })}`;
        }).join('');
      out.push(group(label, inner, { id: ri >= 0 ? `g-d${RUNS[ri]?.[0]}` : 'g-none', count: rows.length, hours: ctx.stats(rows).h, level: 2, open: ordered }));
    }
    return (out.length > 1 && !ordered ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '') + out.join('');
  }
  if (heads === 'hilchos') {
    const secs: Sec[] = chunks.map((c, i) => ({
      id: c.group.key && !c.cont ? halAnchor({ sid: c.group.key }) : `g-h${i}`,
      label: `${c.group.html}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`,
      count: c.rows.length,
      hours: ctx.stats(c.rows).h,
      body: ctx.list(c.rows, { toolbar: false, cls: 'ms-list-c' }),
      ...(c.group.href ? { links: `<a class="yo-more" href="${esc(c.group.href)}">${t2('This halachos on the Rambam site', 'ההלכות באתר הרמב״ם')} →</a>` } : {}),
    }));
    return sections(ctx, secs, { index: 'auto' });
  }
  return chunks.map((c) => ctx.list(c.rows)).join('');
}

/** The count and hours, with the number of teachers when there is more than one. */
const statsOf = (ctx: SiteCtx, rows: RecordingDetail[]): string => ctx.statsHtml(rows, ctx.stats(rows).speakers > 1);

/** The root page's `intro` line and `root_link`. */
function rootLines(ctx: SiteCtx, p: Params): string {
  const l = p['root_link'] as { href: string; label: Bilingual } | undefined;
  return (p['intro'] ? `<p class="ms-sub">${ctx.b(p['intro'] as Bilingual)}</p>` : '')
    + (l ? `<p class="ms-sub"><a href="${esc(ctx.base + l.href)}">${ctx.b(l.label)} <span class="ms-arr" aria-hidden="true">→</span></a></p>` : '');
}

const daily: ModuleDef = {
  name: 'site:daily',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const heads = str(p, 'heads');
    const rows = ctx.filter(ctx.rows, p['where']).sort((a, b) => firstCal(a) - firstCal(b) || a.o - b.o);
    const title = route.title ?? ctx.site.name;
    const out = outlinePages(ctx, rows, {
      path: route.path,
      title,
      levels: outlineLevels(ctx, p, ['month', 'day']),
      leaf: (rs, at): PageSpec[] => {
        const month = at.keys['month'];
        const groups = heads === 'day' ? byDay(ctx, p, rs, month) : heads === 'hilchos' ? byHilchos(ctx, rs) : [{ group: { key: null, html: '', href: null, count: rs.length }, rows: rs }];
        const pages = chunkGroups(ctx, groups, PAGE_SIZE);
        const all = groups.flatMap((g) => g.rows);
        const days = groups.filter((g) => g.group.key).length;
        const ordered = heads === 'day' && !!month && pages.length === 1 && all.length <= ORDERED_MAX && all.length <= days * 1.5;
        // The anchors each page holds (as body() and idList() write them).
        const reg = listAnchors(ctx, route.path);
        pages.forEach((chunks, i) => {
          for (const c of chunks) {
            if (!c.group.key || (c.cont && !ordered)) continue;
            const id = heads === 'day' ? `d-${c.group.key.slice(4)}` : heads === 'hilchos' ? halAnchor({ sid: c.group.key }) : null;
            if (id && !reg.has(id)) reg.set(id, pagePath(at.path, i + 1));
          }
        });
        return pages.map((chunks, i) => ({
          path: pagePath(at.path, i + 1),
          vars: at.vars,
          title: pageTitle(at.title, i + 1),
          ...(ordered ? { long: 'ordered' as const } : {}),
          data: { chunks, all, base: at.path, page: i + 1, pages: pages.length, trail: at.trail, label: at.label, unsplit: at.unsplit === true, month: month ?? null, ordered, pageOf: Object.fromEntries(pages.flatMap((cs, j) => cs.filter((c) => !c.cont && c.group.key).map((c) => [c.group.key as string, j + 1]))), sibs: null } satisfies Data,
        }));
      },
    });
    // Months: prev / next among this cycle's month pages.
    const firsts = out.filter((q) => !isOutline(q.data) && (q.data as Data).month && (q.data as Data).page === 1);
    firsts.forEach((q, i) => {
      const link = (x: PageSpec | undefined) => (x ? { href: ctx.base + x.path, label: monthHtml(ctx, (x.data as Data).month as string) } : null);
      (q.data as Data).sibs = { prev: link(firsts[i - 1]), next: link(firsts[i + 1]), at: [i + 1, firsts.length] };
    });
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (isOutline(page.data)) {
      // The cycle's root page opens with today's portion (`today_card`), right under its h1
      // (the hero's h2 after the page's one h1, for heading navigation), before the outline.
      const keys = todayCards(p);
      const root = page.data.at.trail.length === 0 && page.data.paging.page === 1;
      const head = pageHead(ctx, ctx.b(page.data.at.title), statsOf(ctx, page.data.rows));
      if (!root || !(keys.length || p['intro'] || p['root_link'])) return renderOutline(ctx, page, head);
      const html = renderOutline(ctx, page, head + rootLines(ctx, p) + (keys.length ? todayHero(ctx, route, keys) : ''));
      // Hayom Yom: the classes whose day the data does not give start closed under the months.
      return saysYear(p) ? html.replace('<details class="ms-group ms-outline-g" data-sec data-sec-auto open>', '<details class="ms-group ms-outline-g" data-sec>') : html;
    }
    const d = page.data as Data;
    const heads = str(p, 'heads');
    const top = ctx.b(route.title ?? ctx.site.name);
    const title = d.label ? `${top} · ${d.label}` : top;
    const chips = (Array.isArray(p['chips']) ? p['chips'] : ['l']) as string[];
    let chipHtml = '';
    if (chips.includes('l')) chipHtml += langChips(ctx, d.all);
    if (chips.includes('sp')) chipHtml += speakerChips(ctx, d.all);
    const filter = d.all.length > 10
      ? `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(STRINGS.filterPlaceholder[0])}" data-he-placeholder="${esc(STRINGS.filterPlaceholder[1])}"></label>`
      : '';
    let shard = '';
    if (d.pages > 1) shard = ` data-ms-shard="${esc(ctx.shard(`daily-${d.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}`, d.all.map((r) => ctx.rowData(r))))}"`;
    // The month as a grid of days (C4): each day with rows links to its heading (or row).
    let grid = '';
    if (heads === 'day' && d.month) {
      const cells = new Map<number, { n: number; href: string }>();
      for (const g of byDay(ctx, p, d.all, d.month)) {
        if (!g.group.key) continue;
        const pg = d.pageOf[g.group.key] ?? d.page;
        cells.set(dayOf(g.group.key), { n: g.rows.length, href: `${pg === d.page ? '' : ctx.base + pagePath(d.base, pg)}#d-${g.group.key.slice(4)}` });
      }
      grid = monthGrid(ctx, d.month, cells);
    }
    const playAll = d.ordered && d.all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const pager = pagerHtml(ctx, { base: d.base, page: d.page, pages: d.pages });
    const why = d.pages > 1 ? `<p class="ms-sub" data-paged-why>${t2('More than 200 recordings: the list runs over two pages; the index above links both.', 'יותר מ־200 הקלטות: הרשימה בשני עמודים; המפתח למעלה מקשר לשניהם.')}</p>` : '';
    const mh = d.month ? xHref(p['month_href'], d.month) : null;
    const there = mh ? `<p class="ms-sub"><a href="${esc(mh)}">${t2('This month with every teacher, on Today\'s Learning', 'החודש הזה אצל כל מגידי השיעור, באתר השיעורים של היום')} <span class="ms-arr" aria-hidden="true">→</span></a></p>` : '';
    const lines = d.trail.length === 0 && d.page === 1 ? rootLines(ctx, p) : '';
    const sib = d.sibs ? siblings(ctx, { label: 'Months', prev: d.sibs.prev, next: d.sibs.next, at: d.sibs.at }) : '';
    return `${pageHead(ctx, title, statsOf(ctx, d.all))}${trailHtml(ctx, d.trail, d.unsplit)}${lines}${grid}${why}<div class="ms-tools-row">${chipHtml}${filter}</div><div class="ms-shelf" data-ms-filterable${shard} data-ms-queue>${playAll}${body(ctx, p, d, heads)}</div>${pager}${there}${sib}`;
  },
};

export default daily;
