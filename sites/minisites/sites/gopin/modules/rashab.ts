/**
 * The Rebbe Rashab's Sefer HaMaamarim, year by year.
 *   `/rashab/`         the years he taught from (the year sections of the work, `Subject.ord`), each with
 *                      its maamarim, tracks and hours; below, the Sefer HaMaamarim Melukat maamarim.
 *   `/rashab/:year/`   one year: its maamarim (`piece_sid`), each with the classes in either track
 *                      and a "read the maamar" link where the piece has one (`Piece.ext_url`).
 * params: work: sid (Sefer HaMaamarim), melukat?: sid (listed under its own heading on the index),
 *   also?: [{work: sid, note: {he,en}}]   other Rebbeim's Sefer HaMaamarim, each under its own heading below it
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { INDEX_MIN, secAllButton, sectionIndex, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classesOrRuns, closedGroups, courseOrder, hoursOf, LANGS, langChip, langOf, noLangChip, params, SEP, langsLine } from './lib';

interface Year { sid: string; key: string; rows: RecordingDetail[] }

/** The work's rows by year section; rows of `not` (Melukat rows carry both works) are left out. */
function years(ctx: SiteCtx, work: string, not: string | null): Year[] {
  return ctx.cache(`gp:rashab:${work}:${not}`, () => {
    const rows = ctx.rows.filter((r) => r.work.includes(work) && !(not && r.work.includes(not)));
    const by = new Map<string, RecordingDetail[]>();
    const w = ctx.subject(work);
    // A section's depth under the work (`Subject.parent` chain), or -1 when it is not under it.
    const depth = (sid: string): number => {
      let s = ctx.subject(sid);
      for (let d = 0; s && d < 8; d++) {
        if (s.parent === null) return -1;
        if (w && s.parent === w.i) return d;
        s = ctx.model.subjects[s.parent];
      }
      return -1;
    };
    for (const r of rows) {
      // The year section: the row's deepest section under the work (Sefer HaMaamarim → Rashab → year).
      const sid = [...r.section].filter((x) => depth(x) >= 0).sort((a, b) => depth(b) - depth(a))[0] ?? '';
      by.set(sid, [...(by.get(sid) ?? []), r]);
    }
    const ord = (sid: string) => ctx.subject(sid)?.ord ?? 1e6;
    return [...by.entries()].sort((a, b) => ord(a[0]) - ord(b[0]) || a[0].localeCompare(b[0])).map(([sid, rs]) => ({ sid, key: sid ? ctx.sectionKey(sid) : 'other', rows: rs }));
  });
}

function yearLabel(ctx: SiteCtx, y: Year): string {
  if (!y.sid) return bi('Year not given', 'בלי שנה');
  const s = ctx.subject(y.sid);
  return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) : ctx.subjectHtml(y.sid);
}


/** The rows grouped by maamar (`piece_sid`), each a section with the classes in both tracks. */
export function maamarSecs(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  const by = new Map<string, RecordingDetail[]>();
  for (const r of courseOrder(ctx, rows)) {
    const k = r.piece_sid ?? '';
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  return [...by.entries()].map(([sid, rs]) => {
    const pc = sid ? ctx.model.pieces.get(sid) : undefined;
    const read = pc?.ext_url ? `<a class="gp-read" href="${esc(pc.ext_url)}" rel="noopener">${bi('Read the maamar', 'לקריאת המאמר')} ↗</a>` : '';
    const label = sid ? ctx.subjectHtml(sid) : bi('Maamar not given', 'בלי שם מאמר');
    const body = [...LANGS, null].map((l) => {
      const x = rs.filter((r) => langOf(r) === l);
      return x.length ? `<div class="gp-colx" data-l="${l ?? ''}"><h3 class="gp-colh">${l ? langChip(ctx, l) : noLangChip()}</h3>${classesOrRuns(ctx, x)}</div>` : '';
    }).join('');
    return { id: `m-${sid ? (ctx.subject(sid)?.i ?? 'x') : 'x'}`, label: `${label} <span class="gp-langs">${langsLine(ctx, rs)}</span>`, count: rs.length, hours: hoursOf(rs), body: `${read ? `<p class="gp-links">${read}</p>` : ''}<div class="gp-colsx">${body}</div>` };
  });
}

/** One maamar: open. Several: closed groups the reader opens (and "Expand all"), with an index past eight. */
function yearBody(ctx: SiteCtx, secs: Sec[]): string {
  if (secs.length < 2) return sections(ctx, secs, { index: 'none' });
  return `${secs.length > INDEX_MIN ? sectionIndex(ctx, secs) : `<p class="ms-secs-bar">${secAllButton(ctx)}</p>`}${closedGroups(secs.map((x) => ({ ...x, level: 2 as const })))}`;
}

const mod: ModuleDef = {
  name: 'site:rashab',
  pages(route, ctx) {
    const work = String(params(route)['work']);
    const mel = typeof params(route)['melukat'] === 'string' ? (params(route)['melukat'] as string) : null;
    if (!route.path.includes(':year')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'ספר המאמרים', en: 'Sefer HaMaamarim' }, data: null }];
    return years(ctx, work, mel).map((y) => {
      const s = ctx.subject(y.sid);
      return { path: route.path.replace(':year', y.key), vars: { year: y.key }, title: { he: s?.label_he ?? y.key, en: s?.label_en ?? y.key }, data: y.key };
    });
  },
  render(page, route, ctx) {
    const p = params(route);
    const work = String(p['work']);
    const ys = years(ctx, work, typeof p['melukat'] === 'string' ? p['melukat'] : null);
    const base = route.path.includes(':year') ? route.path.slice(0, route.path.indexOf(':year')) : route.path;
    const href = (y: Year) => `${ctx.base}${base}${y.key}/`;
    if (page.data === null) {
      const items = ys.map((y) => {
        const pieces = new Set(y.rows.map((r) => r.piece_sid)).size;
        return `<li class="gp-year"><a href="${esc(href(y))}"><span class="gp-year-n">${yearLabel(ctx, y)}</span><span class="gp-year-m">${num(pieces)} ${pieces === 1 ? bi('maamar', 'מאמר') : bi('maamarim', 'מאמרים')}${SEP}${num(hoursOf(y.rows))} ${ctx.t('hours')}</span><span class="gp-year-l">${langsLine(ctx, y.rows)}</span></a></li>`;
      }).join('');
      const all = ys.flatMap((y) => y.rows);
      const mel = typeof p['melukat'] === 'string' ? ctx.rows.filter((r) => r.work.includes(p['melukat'] as string)) : [];
      const melBlock = mel.length ? `<section class="gp-loose"><h2>${ctx.subjectHtml(p['melukat'] as string)} <span class="ms-n">${ctx.statsHtml(mel)}</span></h2><p class="gp-note">${bi('Maamarim of the Rebbe from Sefer HaMaamarim Melukat.', 'מאמרי הרבי מתוך ספר המאמרים מלוקט.')}</p>${closedGroups(maamarSecs(ctx, mel))}</section>` : '';
      const also = ((p['also'] ?? []) as { work: string; note: Bilingual }[]).map((x) => {
        const rs = ctx.rows.filter((r) => r.work.includes(x.work));
        return rs.length ? `<section class="gp-loose"><h2>${ctx.subjectHtml(x.work)} <span class="ms-n">${ctx.statsHtml(rs)}</span></h2><p class="gp-note">${ctx.b(x.note)}</p>${closedGroups(maamarSecs(ctx, rs))}</section>` : '';
      }).join('');
      return `${pageHead(ctx, ctx.b(page.title), `${ctx.subjectHtml(work)}${SEP}${ctx.statsHtml(all)}`)}<p class="gp-intro">${bi('The Rebbe Rashab\'s maamarim by the year they were said. Each year opens its maamarim, with his classes in Yiddish and in Hebrew.', 'מאמרי הרבי הרש"ב לפי השנה שנאמרו. כל שנה פותחת את מאמריה, עם שיעוריו באידיש ובלשון הקודש.')}</p><ol class="gp-years">${items}</ol>${also}${melBlock}`;
    }
    const i = ys.findIndex((y) => y.key === page.data);
    const y = ys[i] as Year;
    const nav = (x: Year | undefined) => (x ? { href: href(x), label: yearLabel(ctx, x) } : null);
    return `${pageHead(ctx, `${ctx.subjectHtml(work)} <span class="gp-h-ch">${yearLabel(ctx, y)}</span>`, `${langsLine(ctx, y.rows)} ${ctx.statsHtml(y.rows)}`)}${yearBody(ctx, maamarSecs(ctx, y.rows))}${prevNext(ctx, nav(ys[i - 1]), nav(ys[i + 1]))}`;
  },
};
export default mod;
