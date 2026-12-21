/**
 * A page of labelled closed groups over one of the site's shelves (lib.shelfOf: `sefer`, `subject`).
 * Each row of the shelf goes in the first group whose `where` it passes; a row that passes none fails the
 * build. So the counts on the page add up to the door's count on the home page.
 * params:
 *   shelf: "sefer" | "subject"
 *   intro?: {he,en}
 *   groups: [{
 *     title: {he,en}, sub?: {he,en}, where?: expr,
 *     split?: "section" | "parsha"   a sub-heading per section, or per parsha, then maamar (subOf); rows with none
 *                            last, under "No chapter or parsha in the data"
 *     link?: "/tanya/likkutei-amarim/:n/"   the sub-heading's page on a sister site (`Subject.n`)
 *     link_label?: {he,en}
 *   }]
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, sortInClass, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { params, shelfRows, t2, yearX, type Row, type Shelf } from './lib';

interface G { title: Bilingual; sub?: Bilingual; where?: unknown; split?: 'section' | 'parsha'; link?: string; link_label?: Bilingual }
interface Sub { key: string; rank: number; label: string; href: string | null; rows: Row[] }

export function assign(ctx: SiteCtx, route: { path: string; params?: Record<string, unknown> }): { g: G; rows: Row[] }[] {
  return ctx.cache(`rn:groups:${route.path}`, () => {
    const p = route.params ?? {};
    const groups = (Array.isArray(p['groups']) ? p['groups'] : []) as G[];
    const rows = shelfRows(ctx, p['shelf'] as Shelf);
    const out = groups.map((g) => ({ g, rows: [] as Row[] }));
    for (const r of rows) {
      const hit = out.find((x) => ctx.filter([r], x.g.where).length === 1);
      if (!hit) throw new Error(`reb-noson ${route.path}: row ${r.id} falls in no group`);
      hit.rows.push(r);
    }
    return out;
  });
}

/**
 * The row's sections below book level (`Subject.level` not `book`: a Likkutei Torah row carries both
 * "Sefer Vayikra" and "Tzav"), in `Subject.ord` order.
 */
function leafSections(ctx: SiteCtx, r: Row): string[] {
  return r.section.filter((s) => ctx.subject(s)?.level !== 'book').sort((a, b) => (ctx.subject(a)?.ord ?? 0) - (ctx.subject(b)?.ord ?? 0));
}

/** A parsha's place in the Torah: its chumash (`Subject.parent` ord), then its own ord. */
function parshaRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  const book = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return (book?.ord ?? 99) * 100 + (s?.ord ?? 0);
}

const NONE = { en: 'No chapter or parsha in the data', he: 'ללא פרק או פרשה בנתונים' };

/**
 * The sub-heading of a row.
 * - `section`: its section (a row on three or more sections, "Tanya chapters 1-17", gets a heading of its own,
 *   first to last); rank `Subject.ord`.
 * - `parsha`: its `parsha` (rank: the Torah's order); else its maamar (`piece_sid`, after the parshiyos); else its
 *   section; else none.
 */
function subOf(ctx: SiteCtx, g: G, r: Row): Omit<Sub, 'rows'> {
  const none = { key: '', rank: 1e9, label: ctx.b(NONE), href: null };
  if (g.split === 'parsha') {
    const p = r.parsha[0];
    if (p) return { key: p, rank: parshaRank(ctx, p), label: ctx.subjectHtml(p), href: null };
    const pc = r.piece_sid ? ctx.model.pieces.get(r.piece_sid) : undefined;
    if (pc && r.piece_sid) return { key: r.piece_sid, rank: 1e6 + (pc.year ?? 0), label: `<span lang="he" dir="rtl">${esc(pc.label_he ?? r.piece_sid)}</span>`, href: null };
  }
  const ls = leafSections(ctx, r);
  if (!ls.length) return none;
  if (ls.length >= 3) {
    const a = ls[0] as string;
    const b = ls[ls.length - 1] as string;
    return { key: ls.join('|'), rank: (ctx.subject(a)?.ord ?? 0) + 0.5, label: `${ctx.subjectHtml(a)} – ${ctx.subjectHtml(b)}`, href: null };
  }
  const sid = ls[0] as string;
  const sub = ctx.subject(sid);
  const n = sub?.n ?? null;
  return { key: sid, rank: (g.split === 'parsha' ? 2e6 : 0) + (sub?.ord ?? 0), label: ctx.subjectHtml(sid), href: g.link && n !== null ? g.link.replace(':n', String(n)) : null };
}

function subs(ctx: SiteCtx, g: G, rows: Row[]): Sub[] {
  const m = new Map<string, Sub>();
  for (const r of rows) {
    const o = subOf(ctx, g, r);
    let s = m.get(o.key);
    if (!s) m.set(o.key, (s = { ...o, rows: [] }));
    s.rows.push(r);
  }
  return [...m.values()].sort((a, b) => a.rank - b.rank);
}

const groups: ModuleDef = {
  name: 'site:groups',
  pages(route, ctx) {
    assign(ctx, route);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: '', en: '' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const gs = assign(ctx, route).filter((x) => x.rows.length);
    const all = gs.flatMap((x) => x.rows);
    const intro = p['intro'] ? `<p class="rn-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const secs: Sec[] = gs.map((x, i) => {
      const sub = x.g.sub ? `<p class="rn-gsub">${ctx.b(x.g.sub)}</p>` : '';
      let inner: string;
      if (x.g.split) {
        inner = `<ol class="rn-subs">${subs(ctx, x.g, x.rows).map((s) => {
          const link = s.href ? ` <a class="rn-chip" href="${esc(s.href)}">${ctx.b(x.g.link_label ?? { en: 'Every teacher', he: 'כל מגידי השיעור' })} <span aria-hidden="true">→</span></a>` : '';
          return `<li class="rn-sub"><h3><span class="rn-sub-t">${s.label}</span> <span class="ms-n">${num(s.rows.length)}</span>${link}</h3>${ctx.list(sortInClass(s.rows), { toolbar: false, x: yearX })}</li>`;
        }).join('')}</ol>`;
      } else inner = ctx.list(sortInClass(x.rows), { toolbar: x.rows.length > 1, x: yearX });
      return { id: secId('g-', i + 1), label: ctx.b(x.g.title), count: x.rows.length, hours: ctx.stats(x.rows).h, body: sub + inner };
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}${sections(ctx, secs, { closed: true, index: 'none' })}`;
  },
};
export default groups;
