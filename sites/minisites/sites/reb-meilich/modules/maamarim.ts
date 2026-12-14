/**
 * A door's maamarim as a short catalogue: each maamar he taught, with its shiurim and hours, linking
 * to its page (`/m/:piece/`), which holds exactly the shiurim counted. Optionally grouped by a
 * section facet (Sefer HaMaamarim Melukat's volumes): a maamar whose rows sit under two volumes
 * (the HM and otzer copies file it differently) is listed once, under the first volume by the
 * section's `ord`. Rows of the door with no `piece_sid` are listed in place, under their group.
 * params:
 *   where: expr          the door's rows (also the home door's count)
 *   door: true           breadcrumbs of maamar pages lead here
 *   group?: "decade" | "work:…"   group by the decade of `Piece.year`, or by the row's section whose
 *                        parent subject (`Subject.parent`) is this work
 *   order?: "ord" | "year"   maamarim by the piece subject's `ord` (default) or by `Piece.year`
 *   tag?: "work:sefer_hamaamarim_melukat"   show the maamar's sections whose parent subject is this
 *                        work (its volumes) on its line, by their short label (`Subject.short.he`, else `label_he`)
 *   intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { hebYear, sections } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';
import { params, parentSid, pieceHref, pieceLabel, pieceRows, pieceTitleHtml, runs, seconds, shiurim, srcName, t2, twoCopiesNote, SEP } from './lib';

/** "HM 1 · Otzer 2" (runs per source), when the maamar has more than one run. */
function runsLine(ctx: Parameters<ModuleDef['render']>[2], rows: RecordingDetail[]): string {
  const rs = runs(ctx, rows);
  if (rs.length < 2) return '';
  const by = new Map<string, number>();
  for (const r of rs) by.set(r.src, (by.get(r.src) ?? 0) + 1);
  const bits = [...by].map(([s, n]) => `${srcName(ctx, s as RecordingDetail['src'])} ${num(n)}`);
  return `<span class="rm-runs">${t2('runs', 'מהלכים')}: ${bits.join(SEP)}</span>`;
}

/** "5720s" / "תש״כ–תשכ״ט" */
function decadeHtml(d: number): string {
  return `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}–${hebYear(d + 9)}</span>`;
}

/** More maamarim than this on one page: closed groups (see render). */
const MANY_LINES = 12;
const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const ids = new Set(rows.map((r) => r.id));
    const decade = p['group'] === 'decade';
    const prefix = typeof p['group'] === 'string' ? (p['group'] as string) : null;
    const secOrd = (sid: string) => (sid.startsWith('d') && decade ? Number(sid.slice(1)) : ctx.subject(sid)?.ord ?? 1e6);
    const groupOf = (r: RecordingDetail): string => {
      if (decade) {
        const y = r.piece_sid ? ctx.model.pieces.get(r.piece_sid)?.year ?? null : null;
        return y ? `d${Math.floor(y / 10) * 10}` : '';
      }
      if (!prefix) return '';
      const s = r.section.filter((x) => parentSid(ctx, x) === prefix).sort((a, b) => secOrd(a) - secOrd(b));
      return s[0] ?? '';
    };
    // Each maamar under the first group any of its rows has.
    const pieces = new Map<string, RecordingDetail[]>();
    const loose: RecordingDetail[] = [];
    for (const r of rows) {
      if (r.piece_sid) pieces.set(r.piece_sid, [...(pieces.get(r.piece_sid) ?? []), r]);
      else loose.push(r);
    }
    for (const [sid, rs] of pieces) {
      const all = pieceRows(ctx).get(sid) ?? [];
      if (all.length !== rs.length || !all.every((r) => ids.has(r.id))) throw new Error(`reb-meilich ${route.path}: maamar ${sid} has rows outside the door (${rs.length} of ${all.length}); its count would not open what it counts`);
    }
    const groups = new Map<string, { sids: string[]; loose: RecordingDetail[] }>();
    const g = (k: string) => groups.get(k) ?? groups.set(k, { sids: [], loose: [] }).get(k) as { sids: string[]; loose: RecordingDetail[] };
    for (const [sid, rs] of pieces) {
      const k = rs.map(groupOf).filter(Boolean).sort((a, b) => secOrd(a) - secOrd(b))[0] ?? '';
      g(k).sids.push(sid);
    }
    for (const r of loose) g(groupOf(r)).loose.push(r);
    const year = (sid: string) => ctx.model.pieces.get(sid)?.year ?? 1e6;
    const ord = (sid: string) => ctx.model.pieces.get(sid)?.ord ?? 1e6;   // `Piece.ord` (unified pieces `ord`)
    const byYear = p['order'] === 'year';
    const keys = [...groups.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || secOrd(a) - secOrd(b));
    const list = (k: string): string => {
      const gr = groups.get(k) as { sids: string[]; loose: RecordingDetail[] };
      gr.sids.sort((a, b) => (byYear ? year(a) - year(b) : ord(a) - ord(b)) || pieceLabel(ctx, a).localeCompare(pieceLabel(ctx, b), 'he'));
      const items = gr.sids.map((sid) => {
        const rs = pieces.get(sid) ?? [];
        const href = pieceHref(ctx, sid);
        const t = pieceTitleHtml(ctx, sid);
        const tagPre = typeof p['tag'] === 'string' ? (p['tag'] as string) : null;
        const tags = tagPre ? [...new Set(rs.flatMap((r) => r.section.filter((x) => parentSid(ctx, x) === tagPre)))].sort((a, b) => (ctx.subject(a)?.ord ?? 1e6) - (ctx.subject(b)?.ord ?? 1e6)) : [];
        const tagLabel = (x: string) => { const su = ctx.subject(x); return esc(su?.short?.he ?? su?.label_he ?? x); };
        const tagHtml = tags.length ? `<span class="rm-tags"><span class="rm-tags-h">${ctx.subjectHtml(tagPre as string)}:</span> ${tags.map((x) => `<span class="rm-tag" lang="he" dir="rtl">${tagLabel(x)}</span>`).join(' ')}</span>` : '';
        return `<li class="rm-cat-i">${href ? `<a href="${esc(href)}">${t}</a>` : t} <span class="rm-cat-n">${shiurim(ctx, rs)}</span>${tagHtml}${runsLine(ctx, rs)}</li>`;
      }).join('');
      const looseHtml = gr.loose.length
        ? `<div class="rm-loose"><p class="rm-loose-h">${t2('Not tied to a maamar in the data', 'בנתונים אינם משויכים למאמר')} <span class="rm-cat-n">${shiurim(ctx, gr.loose)}</span></p>${ctx.list(gr.loose)}</div>`
        : '';
      return `${items ? `<ol class="rm-cat">${items}</ol>` : ''}${looseHtml}`;
    };
    const intro = p['intro'] ? `<p class="rm-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const srcs = new Set(rows.map((r) => r.src));
    const sub = `${num(pieces.size)} ${t2('maamarim', 'מאמרים')}${SEP}${shiurim(ctx, rows)}`;
    const head = pageHead(ctx, ctx.b(page.title), sub) + intro + (srcs.size > 1 ? twoCopiesNote(ctx) : '');
    if (!prefix) return `${head}${list('')}`;
    const secs = keys.map((k) => {
      const gr = groups.get(k) as { sids: string[]; loose: RecordingDetail[] };
      const rs = [...gr.sids.flatMap((s) => pieces.get(s) ?? []), ...gr.loose];
      return {
        id: `v-${k ? (decade ? k : ctx.sectionKey(k)) : 'other'}`,
        label: k ? (decade ? decadeHtml(Number(k.slice(1))) : ctx.subjectHtml(k)) : t2('Not tied to a maamar', 'לא משויכים למאמר'),
        count: rs.length,
        hours: hours(seconds(rs)),
        body: list(k),
      };
    });
    // A maamar group is a few catalogue lines (a maamar per line), not its shiurim: open, with the index
    // above. The group of rows on no maamar lists shiurim themselves, so it starts closed.
    // Past MANY_LINES maamarim in all, the groups close (the first stays open) and their closed
    // summaries are the index, so the page fits in two screens (check:heights).
    const lines = keys.reduce((a, k) => a + (groups.get(k)?.sids.length ?? 0), 0);
    if (lines > MANY_LINES) return `${head}${sections(ctx, secs, { index: 'none', closed: true, open: secs.slice(0, 1).map((x) => x.id) })}`;
    return `${head}${sections(ctx, secs, { index: 'list', open: secs.filter((x) => x.id !== 'v-other').map((x) => x.id) })}`;
  },
};
export default maamarim;
