/**
 * jacobson's shelf: one page of rows under labeled headings, a class given in parts kept together.
 * params:
 *   where: expr                 the page's rows
 *   intro?: {he,en}
 *   flat?: true                 no headings: one list in class order (the farbrengen)
 *   groups?: [{title, where, links?: [{href, label}]}]   headings in order; a row goes under the first
 *                               group it matches; rows no group takes go under "Other" (none today)
 *   rtl?: true                  a Yiddish room: Hebrew type for its rows (the chrome flips to RTL with the Hebrew UI)
 *   parsha?: "/parsha/:key/"    a link to the parsha site's page for a class whose rows carry `parsha`
 *   volumes?: work sid          instead of `groups`: a group per volume of the work that has rows (its
 *                               `section` subjects of `level` `volume`, in `Subject.ord` order, labelled
 *                               by `Subject.short`), and inside it a heading per piece (`piece_sid`: a
 *                               Likkutei Sichos sicha, `piece_method` `ls_sicha`) in the volume's order,
 *                               with every class on it (an HM and an otzer recording of one sicha together)
 *
 * A class is the rows sharing `title_part.stem` (the data's part marker), or, for otzer rows, their
 * unit (an otzer class); its parts are in `title_part.n`, else `units[].ord`, order. Any other row is
 * a class of its own. Classes are in ordinal order. Nothing reads a title.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, secId, type Sec } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';
import { bil, params, t2 } from './lib';

interface GroupP { title: unknown; where: unknown; links?: { href: string; label: unknown }[] }

export interface Klass { key: string; label: string | null; rows: RecordingDetail[] }

function classKey(r: RecordingDetail): string {
  if (r.title_part) return `s:${r.title_part.stem}`;
  const u = r.units[0];
  if (r.src === 'otzer' && u) return `u:${u.uid}`;
  return `r:${r.id}`;
}

/** Rows as classes, in ordinal order of their first row; parts by `title_part.n`, else unit ord. */
export function classes(ctx: SiteCtx, rows: RecordingDetail[]): Klass[] {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of [...rows].sort((a, b) => a.o - b.o)) {
    const k = classKey(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()].map(([key, rs]) => {
    const sorted = rs.sort((a, b) => (a.title_part?.n ?? a.units[0]?.ord ?? 0) - (b.title_part?.n ?? b.units[0]?.ord ?? 0) || a.o - b.o);
    const first = sorted[0] as RecordingDetail;
    let label: string | null = null;
    if (sorted.length > 1) {
      if (first.title_part) label = first.title_part.stem;
      else if (first.units[0]) label = ctx.model.units.get(first.units[0].uid)?.title ?? null;
    }
    return { key, label, rows: sorted };
  });
}

function parshaLinks(ctx: SiteCtx, k: Klass, tpl: string | undefined): string {
  if (!tpl) return '';
  const ps = [...new Set(k.rows.flatMap((r) => r.parsha))];
  if (!ps.length) return '';
  // A joined reading (Vayakhel-Pekudei) is one page of the parsha site, in the order of the Torah.
  const sorted = ps.map((sid) => ctx.subject(sid)).filter((s) => !!s).sort((a, b) => (a?.ord ?? 0) - (b?.ord ?? 0));
  const ordered = sorted.length === ps.length ? sorted : [];
  if (!ordered.length) return '';
  const key = ordered.map((s) => ctx.sectionKey(s?.sid as string)).join('-');
  const lab = ordered.map((s) => ctx.subjectHtml(s?.sid as string)).join('–');
  return ` <a class="jc-parsha" href="${esc(tpl.replace(':key', key))}">${t2('Parshas', 'פרשת')} ${lab} <span aria-hidden="true">→</span></a>`;
}

/** One class: a single row, or a heading (the parts' shared stem) and its parts as one playable list. */
export function classHtml(ctx: SiteCtx, k: Klass, parsha?: string): string {
  if (k.rows.length === 1 && !parsha) return ctx.list(k.rows, { toolbar: false });
  const n = k.rows.length;
  const h = hours(k.rows.reduce((a, r) => a + (r.duration_s ?? 0), 0));
  const label = k.label ? `<span class="jc-class-t" dir="auto">${esc(k.label)}</span>` : '';
  const parts = n > 1 ? `<span class="jc-class-n">${num(n)} ${t2('parts', 'חלקים')} · ${num(h)} h</span>` : '';
  const links = parshaLinks(ctx, k, parsha);
  const headLine = label || parts || links ? `<p class="jc-class-h">${label}${parts}${links}</p>` : '';
  return `<div class="jc-class">${headLine}${ctx.list(k.rows, { x: n > 1 ? (_r, i) => [`Part ${i + 1}`, `חלק ${i + 1}`] : undefined })}</div>`;
}

/** The rows of each group in order (first match wins), and the rows left over. */
export function grouped(ctx: SiteCtx, rows: RecordingDetail[], groups: GroupP[]): { g: GroupP; rows: RecordingDetail[] }[] {
  const left = new Set(rows.map((r) => r.id));
  const out = groups.map((g) => {
    const rs = ctx.filter(rows, g.where).filter((r) => left.has(r.id));
    for (const r of rs) left.delete(r.id);
    return { g, rows: rs };
  });
  const rest = rows.filter((r) => left.has(r.id));
  if (rest.length) out.push({ g: { title: { en: 'Other', he: 'שונות' }, where: null }, rows: rest });
  return out.filter((x) => x.rows.length);
}

/** A group per volume (`level` `volume` under the work) that has rows, in `Subject.ord` order. */
function volumeGroups(ctx: SiteCtx, rows: RecordingDetail[], work: number): GroupP[] {
  const vols = new Set(rows.flatMap((r) => r.section));
  return (ctx.model.children.get(work) ?? []).filter((v) => v.level === 'volume' && vols.has(v.sid)).map((v) => {
    const title: Bilingual = { en: v.short?.en ?? v.label_en ?? v.sid, he: v.short?.he ?? v.label_he ?? v.sid };
    return { title, where: { has: ['section', v.sid] } };
  });
}

/** Rows by piece, pieces in their order (`Piece.ord`, unified pieces `ord`), rows with none last. */
function byPiece(ctx: SiteCtx, rows: RecordingDetail[]): { piece: string | null; rows: RecordingDetail[] }[] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
  const ord = (p: string | null) => (p ? (ctx.model.pieces.get(p)?.ord ?? 1e6) : 2e6);
  return [...m.entries()].sort((a, b) => ord(a[0]) - ord(b[0])).map(([piece, rs]) => ({ piece, rows: rs }));
}

const shelf: ModuleDef = {
  name: 'site:shelf',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const intro = bil(p['intro']);
    const parsha = typeof p['parsha'] === 'string' ? p['parsha'] : undefined;
    const headHtml = `<header class="ms-pagehead"><h1>${ctx.b(page.title)}</h1><p class="ms-sub">${ctx.statsHtml(rows)}</p></header>${intro ? `<p class="jc-intro">${ctx.b(intro)}</p>` : ''}`;
    const wrap = (html: string) => (p['rtl'] === true ? `<div class="jc-yi">${html}</div>` : html);
    if (p['flat'] === true) {
      const ordered = classes(ctx, rows).flatMap((k) => k.rows);
      return wrap(`${headHtml}${ctx.list(ordered, { x: (_r, i) => [`Part ${i + 1}`, `חלק ${i + 1}`] })}`);
    }
    const vw = typeof p['volumes'] === 'string' ? ctx.subject(p['volumes']) : undefined;
    if (p['volumes'] !== undefined && !vw) throw new Error(`jacobson site:shelf: volumes ${String(p['volumes'])} is not a subject`);
    const groups = vw ? volumeGroups(ctx, rows, vw.i) : (Array.isArray(p['groups']) ? p['groups'] : []) as GroupP[];
    const body = (rs: RecordingDetail[]) => (vw ? byPiece(ctx, rs).map((g) => `${g.piece ? `<h3 class="jc-sicha">${ctx.subjectHtml(g.piece)}</h3>` : ''}${classes(ctx, g.rows).map((k) => classHtml(ctx, k, parsha)).join('')}`).join('') : classes(ctx, rs).map((k) => classHtml(ctx, k, parsha)).join(''));
    const secs: Sec[] = grouped(ctx, rows, groups).map(({ g, rows: rs }, i) => {
      const title = bil(g.title) ?? { en: `Group ${i + 1}`, he: `קבוצה ${i + 1}` };
      const links = (g.links ?? []).map((l) => {
        const lb = bil(l.label);
        return `<a href="${esc(ctx.base + l.href)}">${lb ? ctx.b(lb) : esc(l.href)} <span aria-hidden="true">→</span></a>`;
      }).join(' ');
      return {
        id: secId('g-', title.en), label: ctx.b(title), count: rs.length,
        hours: hours(rs.reduce((a, r) => a + (r.duration_s ?? 0), 0)),
        body: body(rs),
        ...(links ? { links } : {}),
      };
    });
    return wrap(`${headHtml}${sections(ctx, secs, { index: secs.length > 3 ? 'list' : 'auto', closed: secs.length > 3 })}`);
  },
};
export default shelf;
