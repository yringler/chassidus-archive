/**
 * sippurim's Zichronos of the Rebbe section (owner, 2026-12-14: the whole collection is stories and
 * belongs here under its own heading, in its own hierarchy). The rows are every counted zichronos
 * row (`src` `zichronos`, `genre:story`; no piece, no copy: 493), read from the model, so they never
 * mix into the archive's story lists of this site (whose selection is HM and otzer):
 * - `/zichronos/` (no `:key`): the year by month, each with its count, and the stories not tied to a
 *   date by shelf (full, short, Hebrew: `is_full`, `l`), each a page; a link to Rabbi Seligson's site
 *   for his index and a page per recording;
 * - `/zichronos/:key/`: a month (`MM`): its stories in closed groups by day (the month as a whole
 *   first); or a shelf of undated stories (`full`, `short`, `hebrew`) in closed letter groups.
 * Places in the year are the `cal` sids (docs/data-layer.md#zichronos); nothing reads a title.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { MONTH_ORDER, monthName, sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { tellerName } from '../../_lib/stories';
import { KINDS, KIND_T, dayLabel, dayOrder, isDay, kindOf, listHtml, monthsOf, order, playAll, type Kind, type Row } from '../../seligson/modules/lib';

const T = {
  title: { en: 'Zichronos of the Rebbe', he: 'זכרונות פון רבי׳ן' },
  year: { en: 'Through the year', he: 'במשך השנה' },
  undated: { en: 'Not tied to a date', he: 'בלי תאריך' },
  more: { en: 'His index of subjects, and a page for every recording with its parts: on Rabbi Seligson’s site →', he: 'המפתח שלו לפי נושאים, ודף לכל הקלטה עם חלקיה: באתר של הרב זליגסון ←' },
};

/** Counted zichronos stories (no piece, no copy). */
export function zStories(ctx: SiteCtx): Row[] {
  return ctx.cache('sp:z', () => ctx.model.rows.filter((r) => r.src === 'zichronos' && r.genre.includes('genre:story') && !!r.zichronos && !r.zichronos.piece_of && !r.zichronos.same_as));
}

function byMonth(ctx: SiteCtx): Map<string, Row[]> {
  return ctx.cache('sp:z:months', () => {
    const m = new Map<string, Row[]>();
    for (const r of zStories(ctx)) for (const mm of monthsOf(ctx, r)) m.set(mm, [...(m.get(mm) ?? []), r]);
    return new Map(MONTH_ORDER.filter((mm) => m.has(mm)).map((mm) => [mm, m.get(mm) as Row[]]));
  });
}

function undated(ctx: SiteCtx, k: Kind): Row[] {
  return zStories(ctx).filter((r) => !monthsOf(ctx, r).length && kindOf(r) === k);
}

function letterSecs(ctx: SiteCtx, rows: Row[]): Sec[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const c = r.title.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase();
    const l = /\p{L}/u.test(c) ? c : '#';
    m.set(l, [...(m.get(l) ?? []), r]);
  }
  return [...m].sort((a, b) => (a[0] === '#' ? -1 : b[0] === '#' ? 1 : a[0].localeCompare(b[0])))
    .map(([l, rs]) => ({ id: `l-${l === '#' ? 'n' : l.toLowerCase()}`, label: `<span dir="auto">${esc(l)}</span>`, count: rs.length, body: listHtml(ctx, order(rs)) }));
}

const stats = (ctx: SiteCtx, rows: Row[]) => {
  const n = rows.length;
  return `${num(n)} ${ctx.b(n === 1 ? { en: 'story', he: 'סיפור' } : { en: 'stories', he: 'סיפורים' })}`;
};

const zichronos: ModuleDef = {
  name: 'site:zichronos',
  pages(route, ctx) {
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? T.title }];
    const out = [...byMonth(ctx).keys()].map((mm) => ({ path: route.path.replace(':key', mm), vars: { key: mm }, title: { en: `${T.title.en} · ${monthName(ctx, mm).en}`, he: `${T.title.he} · ${monthName(ctx, mm).he}` }, data: { mm }, crumb: ctx.b(monthName(ctx, mm)) }));
    for (const k of KINDS) {
      if (!undated(ctx, k).length) continue;
      const t: Bilingual = { en: `${KIND_T[k].en}, not tied to a date`, he: `${KIND_T[k].he}, בלי תאריך` };
      out.push({ path: route.path.replace(':key', k), vars: { key: k }, title: { en: `${T.title.en} · ${t.en}`, he: `${T.title.he} · ${t.he}` }, data: { k } as never, crumb: ctx.b(t) });
    }
    return out;
  },
  render(page, route, ctx) {
    const base = route.path.includes(':key') ? route.path.slice(0, route.path.indexOf(':key')) : route.path;
    const d = page.data as { mm?: string; k?: Kind } | undefined;
    const name = tellerName(ctx);
    const by = { en: `Stories of the Rebbe told by ${name.en}, from his site`, he: `סיפורים על הרבי מפי ${name.he}, מתוך האתר שלו` };
    const credit = `<p class="sp-intro">${ctx.b(by)} <a href="https://zichronos.app/" rel="noopener">zichronos.app</a>.</p>`;
    const more = `<p class="ms-more-line"><a href="/seligson/">${ctx.b(T.more)}</a></p>`;
    if (!d) {
      const all = zStories(ctx);
      const months = [...byMonth(ctx)].map(([mm, rs]) => `<li><a href="${esc(`${ctx.base}${base}${mm}/`)}">${ctx.b(monthName(ctx, mm))}</a> <span class="ms-n">${num(rs.length)}</span></li>`).join('');
      const shelves = KINDS.map((k) => {
        const rs = undated(ctx, k);
        return rs.length ? `<li><a href="${esc(`${ctx.base}${base}${k}/`)}">${ctx.b(KIND_T[k])}</a> <span class="ms-n">${num(rs.length)}</span></li>` : '';
      }).join('');
      return `${pageHead(ctx, ctx.b(T.title), stats(ctx, all))}${credit}<h2>${ctx.b(T.year)}</h2><ol class="ms-index sp-z-months">${months}</ol><h2>${ctx.b(T.undated)}</h2><ul class="ms-index">${shelves}</ul>${more}`;
    }
    if (d.mm) {
      const mm = d.mm;
      const rows = byMonth(ctx).get(mm) ?? [];
      const groups = new Map<string, Row[]>();
      for (const r of rows) {
        const days = r.cal.filter((c) => isDay(c) && c.slice(4, 6) === mm);
        const keys = days.length ? days : [r.cal.includes(`cal:${mm}`) ? `cal:${mm}` : (r.cal.find((c) => !isDay(c)) ?? `cal:${mm}`)];
        for (const k of keys) groups.set(k, [...(groups.get(k) ?? []), r]);
      }
      const secs: Sec[] = [...groups].sort((a, b) => (isDay(a[0]) ? dayOrder(a[0]) : -1) - (isDay(b[0]) ? dayOrder(b[0]) : -1))
        .map(([k, rs]) => ({ id: isDay(k) ? `d-${k.slice(4)}` : `n-${k.slice(4).replace(/_/g, '-')}`, label: isDay(k) ? dayLabel(ctx, k) : ctx.subjectHtml(k), count: rs.length, body: listHtml(ctx, order(rs)) }));
      const ms = [...byMonth(ctx).keys()];
      const i = ms.indexOf(mm);
      const link = (m: string | undefined) => (m ? { href: `${ctx.base}${base}${m}/`, label: ctx.b(monthName(ctx, m)) } : null);
      return `${pageHead(ctx, `${ctx.b(T.title)}: ${ctx.b(monthName(ctx, mm))}`, stats(ctx, rows))}${credit}<div class="sp-list" data-ms-queue data-ms-filterable>${playAll(ctx, rows)}${sections(ctx, secs, { closed: true })}</div>${siblings(ctx, { label: 'Months', prev: link(ms[i - 1]), next: link(ms[i + 1]), at: [i + 1, ms.length] })}${more}`;
    }
    const k = d.k as Kind;
    const rows = undated(ctx, k);
    return `${pageHead(ctx, `${ctx.b(T.title)}: ${ctx.b(KIND_T[k])}`, `${stats(ctx, rows)} · ${ctx.b(T.undated)}`)}${credit}<div class="sp-list" data-ms-queue data-ms-filterable>${playAll(ctx, rows)}${sections(ctx, letterSecs(ctx, rows), { closed: true })}</div>${more}`;
  },
};
export default zichronos;
