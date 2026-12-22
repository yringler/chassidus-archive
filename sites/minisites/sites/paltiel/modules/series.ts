/**
 * His playlists. `/series/`: every playlist of the selection (`series_id`) grouped by what it is (`Series.shape`,
 * from the channel's playlist map; the archive's own series have none), each linking its page; a playlist of one
 * class lists that class here. `/series/:key/`: one playlist (two rows or more) in its own order (`series_pos`),
 * with hours progress and mark-heard; over 24 rows it is grouped by the field that divides it: the chumash of
 * its parsha, the day of the year, or the year the class was given; failing those, runs of 20.
 * params (index route): intro?: {he,en}; shapes: [{key, title: {he,en}}] in display order ("" = no shape)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type SiteCtx } from '../../../build/context';
import { runSections, secId, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { calRank, checkReach, intro, list, monthLabel, monthOf, occasionsOf, params, plHref, plName, playlists, PL_MIN, SEP, taught, yearHtml, type PL } from './lib';

interface Shape { key: string; title: Bilingual }

const GROUP_AT = 24;

function shapes(ctx: SiteCtx): Shape[] {
  const r = ctx.routes.find((x) => x.module === 'site:series' && !x.path.includes(':'));
  const s = r?.params?.['shapes'];
  return Array.isArray(s) ? (s as Shape[]) : [];
}

function trail(ctx: SiteCtx): Crumb[] {
  const t: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
  const h = ctx.href('site:series', (p) => Array.isArray(p['shapes']));
  if (h) t.push({ href: h, label: ctx.b({ en: 'Playlists', he: 'רשימות השמעה' }) });
  return t;
}

function line(ctx: SiteCtx, pl: PL): string {
  const href = plHref(ctx, pl.id);
  const ys = pl.rows.map(taught).filter((y): y is number => y !== null);
  const span = ys.length ? `${SEP}<span class="pt-span">${Math.min(...ys) === Math.max(...ys) ? yearHtml(Math.min(...ys)) : `${yearHtml(Math.min(...ys))}–${yearHtml(Math.max(...ys))}`}</span>` : '';
  const meta = `<span class="ms-n" data-n="${pl.rows.length}">${num(pl.rows.length)}${SEP}${num(ctx.stats(pl.rows).h)} ${ctx.t('hours')}${span}</span>`;
  return `<li class="pt-pl">${href ? `<a href="${esc(href)}">${plName(ctx, pl.id)}</a>` : plName(ctx, pl.id)} ${meta}</li>`;
}

function grouped(ctx: SiteCtx, rows: RecordingDetail[]): { why: Bilingual; secs: Sec[] } | null {
  const mk = (key: (r: RecordingDetail) => string, rank: (k: string) => number, label: (k: string) => string, none: Bilingual, pre: string) => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    const ks = [...m.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || rank(a) - rank(b));
    return { n: [...m.keys()].filter((k) => k).length, tagged: rows.filter((r) => key(r) !== '').length, secs: ks.map((k) => {
      const rs = m.get(k) as RecordingDetail[];
      return { id: secId(pre, k || 'none'), label: k ? label(k) : ctx.b(none), count: rs.length, hours: ctx.stats(rs).h, body: list(ctx, rs, false) } as Sec;
    }) };
  };
  const ok = (g: { n: number; tagged: number }) => g.n >= 2 && g.tagged >= rows.length / 3;
  const chumash = (r: RecordingDetail) => {
    const s = r.parsha[0] ? ctx.subject(r.parsha[0]) : undefined;
    const p = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
    return p?.sid ?? '';
  };
  const g1 = mk(chumash, (k) => ctx.subject(k)?.ord ?? 1e9, (k) => ctx.subjectHtml(k), { en: 'Parsha not given in the data', he: 'הפרשה לא מצוינת בנתונים' }, 'c-');
  if (ok(g1)) return { why: { en: 'By chumash, in the order of the playlist within each.', he: 'לפי חומש, ובכל חומש לפי סדר הרשימה.' }, secs: g1.secs };
  const month = (r: RecordingDetail) => {
    const o = occasionsOf(ctx, r).sort((a, b) => calRank(ctx, a) - calRank(ctx, b))[0];
    return o ? (monthOf(ctx, o) ?? 'seasons') : '';
  };
  const g2 = mk(month, (k) => (k === 'seasons' ? 1e6 : calRank(ctx, `cal:${k}`)), (k) => monthLabel(ctx, k === 'seasons' ? null : k), { en: 'Day not given in the data', he: 'היום לא מצוין בנתונים' }, 'm-');
  if (ok(g2)) return { why: { en: 'By the month of the day each class is for, from Tishrei.', he: 'לפי החודש של היום שהשיעור שייך אליו, מתשרי.' }, secs: g2.secs };
  const yr = (r: RecordingDetail) => String(taught(r) ?? '');
  const g3 = mk(yr, (k) => Number(k), (k) => yearHtml(Number(k)), { en: 'Year not given', he: 'בלי שנה' }, 'y-');
  if (ok(g3)) return { why: { en: 'By the year the class was given.', he: 'לפי שנת השיעור.' }, secs: g3.secs };
  return null;
}

const series: ModuleDef = {
  name: 'site:series',
  pages(route, ctx) {
    checkReach(ctx);
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'רשימות השמעה', en: 'Playlists' } }];
    return playlists(ctx).filter((x) => x.rows.length >= PL_MIN).map((pl) => {
      const t = pl.s?.name || pl.s?.label || pl.id;
      return { path: route.path.replace(':key', pl.id), vars: { key: pl.id }, title: { he: t, en: t }, data: pl.id, trail: trail(ctx) };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    if (typeof page.data !== 'string') {
      const all = playlists(ctx);
      const sh = shapes(ctx);
      const known = new Set(sh.map((s) => s.key));
      const secs: Sec[] = sh.map((s) => {
        const pls = all.filter((x) => (x.s?.shape ?? '') === s.key || (s.key === '' && !known.has(x.s?.shape ?? '')));
        const multi = pls.filter((x) => x.rows.length >= PL_MIN);
        const one = pls.filter((x) => x.rows.length < PL_MIN).flatMap((x) => x.rows);
        const rows = pls.flatMap((x) => x.rows);
        const body = `${multi.length ? `<ul class="pt-pl-l">${multi.map((x) => line(ctx, x)).join('')}</ul>` : ''}${one.length ? `<h3 class="pt-sub">${ctx.b({ en: 'Playlists of one class', he: 'רשימות של שיעור אחד' })} <span class="ms-n">${num(one.length)}</span></h3>${list(ctx, one, false)}` : ''}`;
        return { id: secId('s-', s.key || 'other'), label: `${ctx.b(s.title)} <span class="pt-q">${num(pls.length)} ${ctx.b({ en: 'playlists', he: 'רשימות' })}</span>`, count: rows.length, hours: ctx.stats(rows).h, body };
      }).filter((s) => s.count > 0);
      const rows = all.flatMap((x) => x.rows);
      const n = secs.reduce((a, s) => a + s.count, 0);
      if (n !== rows.length) throw new Error(`paltiel /series/: shape groups hold ${n} of ${rows.length} rows`);
      return `${pageHead(ctx, ctx.b(page.title), `${num(all.length)} ${ctx.b({ en: 'playlists', he: 'רשימות' })}${SEP}${ctx.statsHtml(rows)}`)}${intro(ctx, p)}${sections(ctx, secs, { open: [secs[0]?.id ?? ''] })}`;
    }
    const pl = playlists(ctx).find((x) => x.id === page.data);
    if (!pl) return '';
    const rows = pl.rows;
    const total = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
    const ids = ctx.shard(`pl-${pl.id}`, { ids: rows.map((r) => r.id), d: rows.map((r) => r.duration_s ?? 0) });
    const progress = `<div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(ids)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(ctx.stats(rows).h)} ${ctx.t('hoursHeard')}</span></div>`;
    const src = pl.s?.src === 'ytchassidus'
      ? { en: 'A playlist of the @chassidus YouTube channel, in its own order.', he: 'רשימת השמעה של ערוץ היוטיוב ‎@chassidus, לפי הסדר שלה.' }
      : { en: 'A series of the source site, in its own order.', he: 'סדרה של אתר המקור, לפי הסדר שלה.' };
    const g = rows.length > GROUP_AT ? grouped(ctx, rows) : null;
    const body = g
      ? `<p class="pt-gsub">${ctx.b(g.why)}</p>${sections(ctx, g.secs, { closed: true })}`
      : runSections(ctx, rows, (rs) => list(ctx, rs, false), {});
    return `${pageHead(ctx, plName(ctx, pl.id), ctx.statsHtml(rows))}<p class="pt-gsub">${ctx.b(src)}</p><div data-ms-queue data-ms-course data-ms-marks>${progress}<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>${body}</div>`;
  },
};
export default series;
