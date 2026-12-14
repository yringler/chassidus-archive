/**
 * His maamarim by the Rebbe who said them and the year (`piece_sid`, pieces.json `year`; the
 * Rebbe from the rows' `rebbe`).
 * `/maamarim/`: one closed group per Rebbe listing his maamarim (each linking to its block on
 * the Rebbe's page), with the Rebbe's page linked.
 * `/maamarim/:rebbe/`: the Rebbe's maamarim by year; each maamar a block of its parts.
 * Rows whose piece is not a maamar (pieces.json `kind`, flag `piece_not_maamar`) or is a
 * `piece:none:` placeholder are left out: they stay on their sefer's page.
 * params: none.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classes, classHref, dt, inClassOrder, pathCmp, subjPath, oneTeacher, othersLink, partsHtml, partX, pdfLink, pieceHash, SEP } from './lib';

interface Piece { sid: string; rebbe: string; owner: string | null; year: number | null; label: string; rows: RecordingDetail[]; uid: number | null }

function isMaamar(ctx: SiteCtx, r: RecordingDetail): boolean {
  if (!r.piece_sid || r.piece_sid.startsWith('piece:none:') || r.flags.includes('piece_not_maamar')) return false;
  const k = ctx.model.pieces.get(r.piece_sid)?.kind;
  return !k || k === 'maamar';
}

export function maamarRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('of:mrows', () => ctx.rows.filter((r) => isMaamar(ctx, r)));
}

function piecesOf(ctx: SiteCtx): Piece[] {
  return ctx.cache('of:pieces', () => {
    const by = new Map<string, RecordingDetail[]>();
    for (const r of maamarRows(ctx)) by.set(r.piece_sid as string, [...(by.get(r.piece_sid as string) ?? []), r]);
    const out: Piece[] = [];
    for (const [sid, rows] of by) {
      const n = new Map<string, number>();
      for (const r of rows) {
        const k = r.rebbe[0] ?? '~';
        n.set(k, (n.get(k) ?? 0) + 1);
      }
      const pc = ctx.model.pieces.get(sid);
      const owner = pc?.owner ?? null;
      const rebbe = rebbeOf(ctx, owner) ?? [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '~';
      const us = new Set(rows.map((r) => classes(ctx).of.get(r.id)));
      const one = us.size === 1 ? [...us][0] : undefined;
      // The class page holds exactly this maamar's rows: link it.
      const uid = one !== undefined && (classes(ctx).byUid.get(one)?.length ?? 0) === rows.length ? one : null;
      out.push({ sid, rebbe, owner, year: pc?.year ?? null, label: (pc?.label_he ?? ctx.subject(sid)?.label_he ?? sid).trim(), rows: inClassOrder(rows, one ?? null), uid });
    }
    return out.sort((a, b) => (a.year ?? 1e5) - (b.year ?? 1e5) || a.label.localeCompare(b.label, 'he'));
  });
}

/** The Rebbe above a subject (pieces.json `owner`: a work or a Rebbe), by the subjects' parents. */
function rebbeOf(ctx: SiteCtx, sid: string | null): string | null {
  let s = sid ? ctx.subject(sid) : undefined;
  let guard = 0;
  while (s && guard++ < 20) {
    if (s.sid.startsWith('rebbe:')) return s.sid;
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return null;
}

function rebbeKey(sid: string): string {
  return sid === '~' ? 'other' : sid.replace(/^rebbe:/, '').replace(/_/g, '-');
}

function rebbes(ctx: SiteCtx): string[] {
  const n = new Map<string, number>();
  for (const p of piecesOf(ctx)) n.set(p.rebbe, (n.get(p.rebbe) ?? 0) + p.rows.length);
  return [...n.entries()].sort((a, b) => (a[0] === '~' ? 1 : 0) - (b[0] === '~' ? 1 : 0) || (ctx.subject(a[0])?.ord ?? 99) - (ctx.subject(b[0])?.ord ?? 99) || b[1] - a[1]).map(([k]) => k);
}

function rebbeName(ctx: SiteCtx, sid: string): string {
  return sid === '~' ? ctx.t('other') : ctx.subjectHtml(sid);
}

function yearLabel(y: number | null): string {
  return y ? `<span lang="he">${esc(hebYear(y))}</span> <span class="of-y-n">${y}</span>` : bi('Year not given', 'שנה לא צוינה');
}

function pieceBlock(ctx: SiteCtx, p: Piece): string {
  const href = p.uid !== null ? classHref(ctx, p.uid) : null;
  const t = dt(p.label, 'he');
  const tags = [p.year ? `<span class="of-y">${yearLabel(p.year)}</span>` : '', partsHtml(ctx, p.rows), pdfLink(ctx, p.uid), othersLink(ctx, p.sid)].filter(Boolean).join(' ');
  const list = ctx.list(p.rows, { x: (_r, i) => (p.rows.length > 1 ? partX(i + 1) : null), cls: 'of-parts', toolbar: p.rows.length > 2 });
  return `<section class="of-m" id="p-${pieceHash(p.sid)}"><h3 class="of-m-t">${href ? `<a href="${esc(href)}">${t}</a>` : t}</h3><p class="of-m-tags">${tags}</p>${list}</section>`;
}

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    const title = route.title ?? { he: 'מאמרים', en: 'Maamarim' };
    if (!route.path.includes(':rebbe')) return [{ path: route.path, vars: {}, title }];
    return rebbes(ctx).map((rb) => {
      const s = ctx.subject(rb);
      return { path: route.path.replace(':rebbe', rebbeKey(rb)), vars: { rebbe: rebbeKey(rb) }, title: { he: s?.label_he ?? 'אחר', en: s?.label_en ?? s?.label_he ?? 'Other' }, data: rb };
    });
  },
  render(page, route, ctx) {
    const all = piecesOf(ctx);
    if (!route.path.includes(':rebbe')) {
      const secs: Sec[] = rebbes(ctx).map((rb) => {
        const ps = all.filter((p) => p.rebbe === rb);
        const href = ctx.href('site:maamarim', () => true, { rebbe: rebbeKey(rb) }) as string;
        const rows = ps.flatMap((p) => p.rows);
        const items = ps.map((p) => `<li><a href="${esc(`${href}#p-${pieceHash(p.sid)}`)}"><span dir="rtl" lang="he">${esc(p.label)}</span></a> <span class="of-y">${p.year ? `<span lang="he">${esc(hebYear(p.year))}</span>` : ''}</span> <span class="ms-n">${num(p.rows.length)}</span></li>`).join('');
        const links = `<a href="${esc(href)}">${bi(`All ${num(rows.length)} recordings, by year`, `כל ${num(rows.length)} ההקלטות, לפי שנה`)} <span aria-hidden="true">→</span></a>`;
        return { id: `rb-${rebbeKey(rb)}`, label: rebbeName(ctx, rb), count: rows.length, hours: ctx.stats(rows).h, links, body: `<ol class="of-mlist">${items}</ol>` };
      });
      const rows = all.flatMap((p) => p.rows);
      const sub = `${bi(`${num(all.length)} maamarim`, `${num(all.length)} מאמרים`)}${SEP}${oneTeacher(ctx, ctx.statsHtml(rows))}`;
      const intro = bi('The maamarim he explained, by the Rebbe who said them. A count is recordings: open a Rebbe to hear them, by year.', 'המאמרים שביאר, לפי הרבי שאמרם. המספר הוא מספר ההקלטות: פתחו רבי כדי לשמוע אותן, לפי שנה.');
      return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="of-intro">${intro}</p>${sections(ctx, secs, { closed: true, index: 'none' })}`;
    }
    const rb = page.data as string;
    const ps = all.filter((p) => p.rebbe === rb);
    const owners = [...new Set(ps.map((p) => p.owner ?? '~'))].sort((a, b) => pathCmp(subjPath(ctx, a), subjPath(ctx, b)));
    // One sefer only (the Rayatz: Sefer HaMaamarim): the years are the groups.
    const years = [...new Set(ps.map((p) => p.year))];
    const secs: Sec[] = owners.length === 1 && years.length > 1 ? years.map((y) => {
      const yp = ps.filter((p) => p.year === y);
      const rows = yp.flatMap((p) => p.rows);
      return { id: `y-${y ?? 'none'}`, label: yearLabel(y), count: rows.length, hours: ctx.stats(rows).h, body: yp.map((p) => pieceBlock(ctx, p)).join('') };
    }) : owners.map((o) => {
      const op = ps.filter((p) => (p.owner ?? '~') === o);
      const rows = op.flatMap((p) => p.rows);
      const label = o === '~' ? ctx.t('other') : o.startsWith('rebbe:') ? bi('Other maamarim', 'מאמרים נוספים') : ctx.subjectHtml(o);
      return { id: `o-${o.replace(/[^A-Za-z0-9_-]+/g, '-')}`, label, count: rows.length, hours: ctx.stats(rows).h, body: op.map((p) => pieceBlock(ctx, p)).join('') };
    });
    const rows = ps.flatMap((p) => p.rows);
    const sub = `${bi(`${num(ps.length)} maamarim`, `${num(ps.length)} מאמרים`)}${SEP}${oneTeacher(ctx, ctx.statsHtml(rows))}`;
    return `${pageHead(ctx, rebbeName(ctx, rb), sub)}${sections(ctx, secs, { closed: true })}`;
  },
};
export default maamarim;
