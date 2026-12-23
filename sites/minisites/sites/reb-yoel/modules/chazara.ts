/**
 * The chazaras: a chozer's reviews of the Rebbe's farbrengens (`genre:chazara`), by the farbrengen each one reviews
 * (`RecordingDetail.farbrengen`), never as farbrengens of his own (owner decision 20, 2026-12-23).
 *
 * Without `:year` in the path: what a chazara is, and the years with their counts.
 * With it: a page per Hebrew year, its farbrengens in calendar order under their months, each with every recording of its
 * chazara; the rows whose farbrengen has no day come last, under a heading that says so. `:year` = `undated` holds the
 * rows with no year at all.
 *
 * params:
 *   where:   expr            the chazaras
 *   intro?:  {he,en}         under the heading of the index
 *   links?:  [{href, label:{he,en}}]   a line of links under the intro (hrefs absolute)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { STRINGS } from '../../../framework/shared/i18n';
import { hebYear, monthHtml, monthName, sections, siblings, sortInClass, yearGrid, yearNum, type Sec } from '../../../framework/modules/util';
import { params, type Params } from './lib';

/** A farbrengen and the recordings of its chazara. `key` null: the farbrengen has no day (or none is named). */
interface Reviewed { key: string | null; rows: RecordingDetail[] }
interface Year { y: number | null; farbrengens: Reviewed[]; rows: RecordingDetail[] }

const t2 = (en: string, he: string): Bilingual => ({ en, he });
const T = {
  dayUnknown: t2('The day of the farbrengen is not known', 'יום ההתוועדות אינו ידוע'),
  named: t2('The occasion is known, the year is not', 'המועד ידוע, השנה אינה ידועה'),
  unnamed: t2('No source names the farbrengen', 'אין מקור לזהות ההתוועדות'),
  undated: t2('Year not known', 'שנה לא ידועה'),
};

/** The year of the farbrengen reviewed: its first day's, else the row's `year`. */
function yearOf(r: RecordingDetail): number | null {
  return r.farbrengen?.days[0]?.year ?? yearNum(r.year[0] ?? '');
}

const firstDay = (r: RecordingDetail): string => r.farbrengen?.days[0]?.date ?? '~';

/** The years in order, the rows with none last; in a year the farbrengens by their first day. */
function years(ctx: SiteCtx, p: Params): Year[] {
  return ctx.cache(`ry:chazara:${JSON.stringify(p['where'] ?? null)}`, () => {
    const by = new Map<number | null, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, p['where'])) by.set(yearOf(r), [...(by.get(yearOf(r)) ?? []), r]);
    return [...by].sort((a, b) => (a[0] ?? 1e6) - (b[0] ?? 1e6)).map(([y, rows]): Year => {
      const m = new Map<string | null, RecordingDetail[]>();
      for (const r of rows) m.set(r.farbrengen?.key ?? null, [...(m.get(r.farbrengen?.key ?? null) ?? []), r]);
      const farbrengens = [...m].map(([key, rs]): Reviewed => ({ key, rows: sortInClass(rs) }))
        .sort((a, b) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || firstDay(a.rows[0] as RecordingDetail).localeCompare(firstDay(b.rows[0] as RecordingDetail)) || (a.key ?? '').localeCompare(b.key ?? ''));
      return { y, farbrengens, rows };
    });
  });
}

const yearHtml = (y: number): string => `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
const yearLabel = (ctx: SiteCtx, y: number | null): string => (y === null ? ctx.b(T.undated) : yearHtml(y));

/** `cal:07-22` as a date (22 Nisan), not by the day's name: the farbrengen's own name stands before it. */
function dateHtml(ctx: SiteCtx, cal: string): string {
  const m = monthName(ctx, cal.slice(4, 6));
  const d = Number(cal.slice(7));
  return ctx.b({ en: `${d} ${m.en}`, he: `${hebNum(d)} ${m.he}` });
}

function civil(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  return `<time datetime="${esc(iso)}"><span class="ui-en">${esc(d.toLocaleDateString('en-GB', o))}</span><span class="ui-he" lang="he" dir="rtl">${esc(d.toLocaleDateString('he-IL', o))}</span></time>`;
}

/** "Vayeishev · 21 Kislev · 15 Dec 1984"; a farbrengen of several days gives the first and the last. */
function heading(ctx: SiteCtx, f: Reviewed): string {
  const fb = f.rows[0]?.farbrengen;
  if (!fb) return ctx.b(T.unnamed);
  const days = fb.days.filter((d, i) => i === 0 || i === fb.days.length - 1);
  const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
  const heb = [...new Set(days.map((d) => d.cal))].map((c) => dateHtml(ctx, c)).join('–');
  const civ = [...new Set(days.map((d) => d.date))].map(civil).join(' – ');
  return `<span class="ry-ch-o">${ctx.b({ en: fb.label, he: fb.label_he || fb.label })}</span>${heb ? `${sep}<span class="ry-ch-d">${heb}${sep}${civ}</span>` : ''}`;
}

function block(ctx: SiteCtx, f: Reviewed): string {
  return `<h3 class="ms-subhead">${heading(ctx, f)}${f.rows.length > 1 ? ` <span class="ry-ch-d"><span class="ms-sep" aria-hidden="true">·</span> ${num(f.rows.length)} ${ctx.t('recordings')}</span>` : ''}</h3>${ctx.list(f.rows, { toolbar: false, oneSpeaker: true })}`;
}

/** A year's months, each with its farbrengens; then what has no day. */
function yearSecs(ctx: SiteCtx, y: Year): Sec[] {
  const sec = (id: string, label: string, rows: RecordingDetail[], body: string): Sec => ({ id, label, count: rows.length, hours: ctx.stats(rows).h, body });
  const m = new Map<string, Reviewed[]>();
  for (const f of y.farbrengens) {
    if (!f.key) continue;
    const mm = (f.rows[0]?.farbrengen?.days[0]?.cal ?? '').slice(4, 6);
    m.set(mm, [...(m.get(mm) ?? []), f]);
  }
  const out = [...m].map(([mm, fs]) => sec(`m-${mm}`, monthHtml(ctx, mm), fs.flatMap((f) => f.rows), fs.map((f) => block(ctx, f)).join('')));
  const loose = y.farbrengens.filter((f) => !f.key).flatMap((f) => f.rows);
  const list = (rs: RecordingDetail[]) => ctx.list(rs, { toolbar: false, oneSpeaker: true });
  if (y.y !== null) {
    if (loose.length) out.push(sec('no-day', ctx.b(T.dayUnknown), loose, list(loose)));
    return out;
  }
  const named = loose.filter((r) => r.farbrengen);
  const unnamed = loose.filter((r) => !r.farbrengen);
  if (named.length) out.push(sec('named', ctx.b(T.named), named, list(named)));
  if (unnamed.length) out.push(sec('unnamed', ctx.b(T.unnamed), unnamed, list(unnamed)));
  return out;
}

const nFarb = (fs: Reviewed[]): number => fs.filter((f) => f.key).length;
const statsLine = (ctx: SiteCtx, rows: RecordingDetail[], n: number): string =>
  `${ctx.statsHtml(rows)}${n ? ` <span class="ms-sep" aria-hidden="true">·</span> ${num(n)} ${ctx.b(n === 1 ? t2('farbrengen', 'התוועדות') : t2('farbrengens', 'התוועדויות'))}` : ''}`;

const chazara: ModuleDef = {
  name: 'site:chazara',
  pages(route, ctx) {
    const p = params(route);
    const title = route.title ?? t2('Chazara', 'חזרות');
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title }];
    return years(ctx, p).map((y): PageSpec => {
      const v = y.y === null ? 'undated' : String(y.y);
      const at = y.y === null ? T.undated : { en: String(y.y), he: hebYear(y.y) };
      return { path: route.path.replace(':year', v), vars: { year: v }, title: { en: `${title.en} · ${at.en}`, he: `${title.he} · ${at.he}` }, crumb: yearLabel(ctx, y.y), data: y };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    const all = years(ctx, p);
    const href = (y: number | null) => ctx.href('site:chazara', () => true, { year: y === null ? 'undated' : String(y) }) ?? '';
    const y = page.data as Year | undefined;
    if (!y) {
      const rows = all.flatMap((x) => x.rows);
      const dated = all.filter((x): x is Year & { y: number } => x.y !== null);
      const un = all.find((x) => x.y === null);
      const links = (Array.isArray(p['links']) ? p['links'] : []) as { href: string; label: Bilingual }[];
      const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
      const line = links.length ? `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>` : '';
      const grid = yearGrid(ctx, new Map(dated.map((x) => [x.y, { n: x.rows.length, href: href(x.y) }])));
      const rest = un ? `<p class="ms-sec-out"><a href="${esc(href(null))}">${ctx.b(T.undated)}</a> <span class="ms-n">${num(un.rows.length)}</span></p>` : '';
      return `${pageHead(ctx, ctx.b(page.title), statsLine(ctx, rows, all.reduce((a, x) => a + nFarb(x.farbrengens), 0)))}${intro}${line}<h2 class="ry-ch-h">${ctx.b(t2('By the year of the farbrengen', 'לפי שנת ההתוועדות'))}</h2>${grid}${rest}`;
    }
    const i = all.findIndex((x) => x.y === y.y);
    const nb = (x: Year | undefined) => (x ? { href: href(x.y), label: yearLabel(ctx, x.y) } : null);
    const nav = siblings(ctx, { label: STRINGS.byYear[0], prev: nb(all[i - 1]), next: nb(all[i + 1]), at: [i + 1, all.length] });
    const bar = y.rows.length > 1 && y.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const h1 = `${ctx.b(route.title ?? t2('Chazara', 'חזרות'))} <span class="ms-sep" aria-hidden="true">·</span> ${yearLabel(ctx, y.y)}`;
    return `${pageHead(ctx, h1, statsLine(ctx, y.rows, nFarb(y.farbrengens)))}${nav}<div data-ms-queue>${bar}${sections(ctx, yearSecs(ctx, y), { index: 'list' })}</div>`;
  },
};
export default chazara;
