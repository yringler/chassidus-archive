/**
 * The teacher's maamarim by Rebbe (or sefer) and year: one board, a group per owner, each
 * maamar with its year, his classes on it, and a link to every other teacher's classes on it
 * in the sister site `maamarim`.
 * params:
 *   where?: expr
 *   owners?: [sid…]      group order (rebbe: and work: sids); others follow by size, owner-less last
 *   drop?: [sid…]        pieces left out (mis-parsed ones; trailing * = prefix)
 *   others?: "/maamarim/m/:piece/"   absolute path pattern of the sister site's maamar page;
 *                         linked when the maamar has another teacher (min_speakers)
 *   others_key?: "sha10"   how the sister site keys a maamar page: "sha10" (first 10 hex digits of
 *                         sha256(piece_sid), as maamarim.md specifies) or "slug" (the framework piece key)
 *   min_speakers?: 2
 *   intro?: {he,en}
 * Piece pages are the `site:piece` route (`/…/:piece/`), keyed as the framework `piece` keys them.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { guideLine } from '../../../framework/modules/guide/index';
import { others, sections, sortInClass, type Sec, onMaamarimSite } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { params, strList, type Params } from './lib';

/** The framework `piece` module's URL key for a piece sid (framework/modules/piece). */
export function pieceKey(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

export function droppedPiece(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

/** Link to the sister site's page for the maamar, when it has other teachers. */
export function othersHref(ctx: SiteCtx, p: Params, sid: string): string | null {
  const pat = typeof p['others'] === 'string' ? p['others'] : null;
  const pc = ctx.model.pieces.get(sid);
  const min = typeof p['min_speakers'] === 'number' ? p['min_speakers'] : 2;
  if (!pat || !pc || pc.speakers.length < min || !onMaamarimSite(ctx, sid)) return null;
  const key = p['others_key'] === 'slug' ? pieceKey(ctx, sid) : createHash('sha256').update(sid).digest('hex').slice(0, 10);
  return pat.replace(':piece', key);
}

export function othersLink(ctx: SiteCtx, p: Params, sid: string, compact = false): string {
  const href = othersHref(ctx, p, sid);
  const pc = ctx.model.pieces.get(sid);
  if (!href || !pc) return '';
  const o = others(ctx, pc.speakers);
  if (compact) return `<a class="ry-others" href="${esc(href)}" aria-describedby="ry-oth">${ctx.b(o.short)}</a>`;
  return `<a class="ry-others" href="${esc(href)}">${ctx.b({ en: `+ ${o.text.en}`, he: `+ ${o.text.he}` })} <span class="ry-arr" aria-hidden="true">→</span></a>`;
}

/** "12 · 3.5" with the units drawn by CSS (the board is long; a full stats span per line is too heavy). */
function compactStats(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const st = ctx.stats(rows);
  return `<span class="ry-nh"><span class="ry-n">${num(st.n)}</span>${st.h > 0 ? ` <span class="ry-h">${num(st.h)}</span>` : ''}</span>`;
}

function pieceRows(ctx: SiteCtx, p: Params): Map<string, RecordingDetail[]> {
  return ctx.cache(`rc:pieces:${JSON.stringify(p['where'] ?? null)}:${JSON.stringify(p['drop'] ?? null)}`, () => {
    const drop = strList(p, 'drop');
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, p['where'])) {
      if (!r.piece_sid || droppedPiece(r.piece_sid, drop)) continue;
      m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    }
    return m;
  });
}

function yearOf(ctx: SiteCtx, sid: string): number | null {
  return ctx.model.pieces.get(sid)?.year ?? null;
}

function labelOf(ctx: SiteCtx, sid: string): string {
  return ctx.model.pieces.get(sid)?.label_he ?? ctx.subject(sid)?.label_he ?? sid;
}

const ryMaamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מאמרים', en: 'Maamarim' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const m = pieceRows(ctx, p);
    const groups = new Map<string, string[]>();
    for (const sid of m.keys()) {
      const o = ctx.model.pieces.get(sid)?.owner ?? '';
      groups.set(o, [...(groups.get(o) ?? []), sid]);
    }
    const order = strList(p, 'owners');
    const rank = (o: string) => (o === '' ? 1e7 : order.includes(o) ? order.indexOf(o) : 1e6 - (groups.get(o)?.length ?? 0));
    const owners = [...groups.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    // One closed group per owner (the sefer or Rebbe), with an index: the page opens short.
    const secs: Sec[] = owners.map((o, i) => {
      const sids = (groups.get(o) ?? []).sort((a, b) => (yearOf(ctx, a) ?? 1e5) - (yearOf(ctx, b) ?? 1e5) || labelOf(ctx, a).localeCompare(labelOf(ctx, b), 'he'));
      const rows = sids.flatMap((s) => m.get(s) ?? []);
      const items = sids.map((sid) => {
        const rs = sortInClass(m.get(sid) ?? []);
        const href = ctx.href('site:piece', () => true, { piece: pieceKey(ctx, sid) });
        const y = yearOf(ctx, sid);
        const t = `<span class="ry-dh" dir="auto">${esc(labelOf(ctx, sid))}</span>${y ? ` <span class="ry-year" lang="he" dir="rtl">${hebYear(y)}</span>` : ''}`;
        return `<li>${href ? `<a class="ry-m" href="${esc(href)}">${t}</a>` : `<span class="ry-m">${t}</span>`} ${compactStats(ctx, rs)} ${othersLink(ctx, p, sid, true)}</li>`;
      }).join('');
      return { id: `g${i}`, label: o ? ctx.subjectHtml(o) : ctx.t('other'), count: sids.length, hours: ctx.stats(rows).h, body: `<ol class="ry-maamarim">${items}</ol>` };
    });
    const body = sections(ctx, secs, { index: 'list' });
    const all = [...m.values()].flat();
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const sub = `${num(m.size)} ${ctx.b({ en: 'maamarim', he: 'מאמרים' })} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(all)}`;
    const legend = p['others'] ? `<p class="ry-legend" id="ry-oth">${ctx.b({ en: 'The Rebbe: his own recording of the maamar. +N: other teachers have classes on this maamar; the link opens all of them in the Maamarim collection.', he: 'הרבי: הקלטת המאמר מהרבי עצמו. +N: מגידי שיעור נוספים לימדו מאמר זה; הקישור פותח את כל השיעורים עליו באוסף המאמרים.' })}</p>` : '';
    const guide = [...m.keys()].map((sid) => guideLine(ctx, sid)).filter(Boolean).map((g) => `<p class="ry-intro">${g}</p>`).join('');
    return `${pageHead(ctx, ctx.b(page.title), sub)}${intro}${guide}${legend}${body}`;
  },
};
export default ryMaamarim;
