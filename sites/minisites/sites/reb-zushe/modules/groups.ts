/**
 * A short page of labelled groups (the one-class maamarim, the rest). Every row of the page's
 * scope must fall in exactly one group, or the build fails: the counts on the page add up.
 * params:
 *   where?: expr                    the page's scope (with `courses`); the summaries are `{"class_kind": "summary"}`
 *   courses?: "none" | "any"        "none" (default): rows of a course are left out
 *   kind?: "summary" | "other"      only the summaries (`class_kind`), or everything else
 *   intro?: {he,en}
 *   groups: [{
 *     title: {he,en}, sub?: {he,en}, where?: expr,
 *     split?: "hemshech" | "piece" | "piece_or_sefer" | "section"   a sub-heading per maamar of the hemshech
 *              (`hemshech.maamar`, in hemshechim.json order, "N of M"), per piece (`piece_sid`, by year),
 *              or per section (`section`, by number)
 *     link?: "/hemshechim/samach-vav/m/:key/"     the sub-heading's page elsewhere: key is the
 *              hemshech maamar key, sha10 of the piece sid, or the section's number (Subject.n)
 *     link_label?: {he,en}
 *   }]
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { secId, sections, sortInClass, type Sec } from '../../../framework/modules/util';
import { courseIds, fill, hemshechPlace, params, pieceName, sha10 } from './lib';

interface G { title: Bilingual; sub?: Bilingual; where?: unknown; split?: 'hemshech' | 'piece' | 'piece_or_sefer' | 'section'; link?: string; link_label?: Bilingual }
interface Sub { key: string; rank: number; label: string; note: string; href: string | null; rows: RecordingDetail[] }

function scope(ctx: SiteCtx, p: Record<string, unknown>): RecordingDetail[] {
  const ids = courseIds(ctx);
  const rows = ctx.filter(ctx.rows, p['where']);
  return p['courses'] === 'any' ? rows : rows.filter((r) => !ids.has(r.id));
}

function assign(ctx: SiteCtx, route: { path: string; params?: Record<string, unknown> }): { g: G; rows: RecordingDetail[] }[] {
  return ctx.cache(`rz:groups:${route.path}`, () => {
    const p = route.params ?? {};
    const groups = (Array.isArray(p['groups']) ? p['groups'] : []) as G[];
    const rows = scope(ctx, p);
    const out = groups.map((g) => ({ g, rows: [] as RecordingDetail[] }));
    for (const r of rows) {
      const hit = out.filter((x) => ctx.filter([r], x.g.where).length === 1);
      if (hit.length !== 1) throw new Error(`reb-zushe ${route.path}: row ${r.id} falls in ${hit.length} groups (needs exactly 1)`);
      (hit[0] as { rows: RecordingDetail[] }).rows.push(r);
    }
    return out;
  });
}

function subs(ctx: SiteCtx, g: G, rows: RecordingDetail[]): Sub[] {
  const m = new Map<string, Sub>();
  const add = (key: string, mk: () => Omit<Sub, 'rows' | 'key'>, r: RecordingDetail) => {
    let s = m.get(key);
    if (!s) m.set(key, (s = { key, rows: [], ...mk() }));
    s.rows.push(r);
  };
  for (const r of rows) {
    if (g.split === 'hemshech') {
      const pl = hemshechPlace(ctx, r);
      if (!pl) throw new Error(`reb-zushe: row ${r.id} has no hemshech maamar`);
      const mm = pl.h.maamarim[pl.i];
      add(mm?.key ?? String(pl.i), () => ({
        rank: pl.i,
        label: `<span class="ui-en">${esc(mm?.en ?? '')}</span><span class="ui-he" lang="he" dir="rtl">${esc(mm?.he ?? '')}</span>`,
        note: `<span class="rz-of"><span class="ui-en">${pl.i + 1} of ${pl.h.maamarim.length}</span><span class="ui-he" lang="he" dir="rtl">${pl.i + 1} מתוך ${pl.h.maamarim.length}</span></span>`,
        href: fill(g.link, mm?.key ?? ''),
      }), r);
    } else if (g.split === 'piece_or_sefer' && !r.piece_sid) {
      const sid = r.section[0] ?? r.work[0] ?? '';
      add(sid || 'none', () => ({ rank: 1e6, label: sid ? ctx.subjectHtml(sid) : ctx.b({ en: 'Maamar not named', he: 'לא צוין איזה מאמר' }), note: '', href: null }), r);
    } else if (g.split === 'piece' || g.split === 'piece_or_sefer') {
      const sid = r.piece_sid;
      if (!sid) throw new Error(`reb-zushe: row ${r.id} has no piece`);
      const pc = ctx.model.pieces.get(sid);
      add(sid, () => ({ rank: pc?.year ?? 0, label: pieceName(ctx, pc, sid), note: pc?.owner ? ctx.subjectHtml(pc.owner) : '', href: fill(g.link, sha10(sid)) }), r);
    } else if (g.split === 'section') {
      const sid = r.section[0] ?? r.work[0];
      if (!sid) throw new Error(`reb-zushe: row ${r.id} has no section and no sefer`);
      const s = ctx.subject(sid);
      add(sid, () => ({ rank: s?.n ?? s?.ord ?? 0, label: ctx.subjectHtml(sid), note: '', href: s?.n != null ? fill(g.link, String(s.n)) : null }), r);
    }
  }
  return [...m.values()].sort((a, b) => a.rank - b.rank);
}

const rzGroups: ModuleDef = {
  name: 'site:groups',
  pages(route, ctx) {
    assign(ctx, route);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: '', en: '' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const gs = assign(ctx, route).filter((x) => x.rows.length);
    const all = gs.flatMap((x) => x.rows);
    const intro = p['intro'] ? `<p class="rz-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    // Closed groups (the framework's sections): the page stays short, each group opens in place.
    const secs: Sec[] = gs.map((x, i) => {
      const sub = x.g.sub ? `<p class="rz-gsub">${ctx.b(x.g.sub)}</p>` : '';
      let inner: string;
      if (x.g.split) {
        inner = `<ol class="rz-subs">${subs(ctx, x.g, x.rows).map((s) => {
          const link = s.href ? ` <a class="rz-chip" href="${esc(s.href)}">${ctx.b(x.g.link_label ?? { en: 'More on it', he: 'עוד עליו' })} <span class="rz-arr" aria-hidden="true">→</span></a>` : '';
          return `<li class="rz-sub"><h3><span class="rz-sub-t">${s.label}</span>${s.note ? ` <span class="rz-sub-n">${s.note}</span>` : ''}</h3>${link}${ctx.list(sortInClass(s.rows), { toolbar: false })}</li>`;
        }).join('')}</ol>`;
      } else inner = ctx.list(sortInClass(x.rows), { toolbar: false });
      return { id: secId('g-', i + 1), label: ctx.b(x.g.title), count: x.rows.length, hours: ctx.stats(x.rows).h, body: sub + inner };
    });
    // Small groups (5 rows or fewer) start open; the page stays within two screens.
    const open = secs.filter((x) => x.count <= 5).map((x) => x.id);
    const body = sections(ctx, secs, { closed: true, index: 'none', open });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}${body}`;
  },
};
export default rzGroups;
