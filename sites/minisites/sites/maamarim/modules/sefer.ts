/**
 * maamarim's sefer pages (maamarim.md: Torah Or, Likkutei Torah, Samach-Vav … by section).
 * - Without `:work`: every sefer that owns maamarim here, grouped under its Rebbe.
 * - With `:work`: the sefer's maamarim by section. A maamar sits in the section of that sefer
 *   its recordings carry most often (see `placeOf`); parshiyos come in Torah order, other
 *   sections after them; maamarim with none are listed last. Sefarim with no sections are one
 *   list in alphabetical order. (The data's section `ord` is alphabetical, not the sefer's order.)
 *   A sefer with no sections whose maamarim mostly have a year is listed by year (`byYearOf`).
 *   A maamar the data hangs under a section of the sefer (unified subjects `parent_sid`: Sefer
 *   HaMaamarim's year sections since pipeline d1-8) sits in that section. Sections whose parent is
 *   itself a section of the sefer nest under it (Sefer HaMaamarim: Rebbe → year → maamarim).
 *   A hemshech (its sections have `Subject.level` `maamar`, team 5) is one ordered list of its
 *   maamarim in hemshech order (`hemshechList`), not one group per maamar section; a maamar-level
 *   section is never a piece's place (`placeOf`).
 */
import type { Sid } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { num } from '../../../framework/shared/format';
import { sections, subtree, type Sec } from '../../../framework/modules/util';
import { entry, legend, pieces, REBBEIM, rebbeOf, s, sidKey, sortKey, type PieceInfo } from './lib';

function works(ctx: SiteCtx): Map<Sid, PieceInfo[]> {
  return ctx.cache('maamarim:works', () => {
    const m = new Map<Sid, PieceInfo[]>();
    for (const p of pieces(ctx).values()) if (p.owner?.startsWith('work:')) m.set(p.owner, [...(m.get(p.owner) ?? []), p]);
    return m;
  });
}

/** Parsha order (chumash, then parsha), keyed by the parsha sid's tail (`bereishis`). */
function parshaOrder(ctx: SiteCtx): Map<string, number> {
  return ctx.cache('maamarim:parsha-order', () => {
    const ps = ctx.model.subjects.filter((x) => x.facet === 'parsha').sort((a, b) => {
      const ca = a.parent !== null ? (ctx.model.subjects[a.parent]?.ord ?? 0) : 0;
      const cb = b.parent !== null ? (ctx.model.subjects[b.parent]?.ord ?? 0) : 0;
      return ca - cb || a.ord - b.ord;
    });
    return new Map(ps.map((x, i) => [x.sid.slice(x.sid.indexOf(':') + 1), i]));
  });
}

const BOOK = /:sefer_[a-z]+$/;
/** A sefer listed by year with more years than this nests them under decades. */
const DECADES_OVER = 20;

/**
 * Where a maamar sits in its sefer. Sections named after a parsha (Torah Or, Likkutei Torah)
 * become that parsha; book-level sections (`sefer_bereishis`) are used only when nothing finer
 * is known, after the rows' own `parsha` column. Returns a section or parsha sid, or null.
 */
function placeOf(ctx: SiteCtx, p: PieceInfo, inWork: Set<string>, byYear = false): Sid | null {
  const own = ownSection(ctx, p.sid, inWork);
  if (own) return own;
  if (byYear) return p.year ? `year:${p.year}` : null;
  const po = parshaOrder(ctx);
  const asParsha = (sid: Sid) => {
    const tail = sid.slice(sid.lastIndexOf(':') + 1);
    return po.has(tail) ? `parsha:${tail}` : sid;
  };
  const top = (c: Map<Sid, number>) => [...c.entries()].sort((a, b) => b[1] - a[1] || orderOf(ctx, a[0]) - orderOf(ctx, b[0]))[0]?.[0] ?? null;
  const fine = new Map<Sid, number>();
  const book = new Map<Sid, number>();
  const par = new Map<Sid, number>();
  for (const r of p.rows) {
    for (const x of r.section) if (inWork.has(x) && !isMaamarSection(ctx, x)) (BOOK.test(x) ? book : fine).set(asParsha(x), ((BOOK.test(x) ? book : fine).get(asParsha(x)) ?? 0) + 1);
    for (const x of r.parsha) par.set(x, (par.get(x) ?? 0) + 1);
  }
  return top(fine) ?? top(par) ?? top(book);
}

/**
 * A section that is one maamar (unified subjects `level` `maamar`: a hemshech's maamarim, d1-13) is not a
 * place to group maamarim under: it names the maamar itself, and its `ord` is the maamar's place in the hemshech.
 */
function isMaamarSection(ctx: SiteCtx, sid: Sid): boolean {
  return ctx.subject(sid)?.level === 'maamar';
}

/** A maamar's place in its hemshech: the `ord` of the maamar-level section of this sefer its rows carry, else null. */
function hemshechOrd(ctx: SiteCtx, p: PieceInfo, inWork: Set<string>): number | null {
  const o = p.rows.flatMap((r) => r.section.filter((x) => inWork.has(x) && isMaamarSection(ctx, x)).map((x) => ctx.subject(x)?.ord ?? Infinity));
  return o.length ? Math.min(...o) : null;
}

/** A hemshech: a sefer whose maamarim the data places by maamar-level sections. Listed in one list, in that order. */
function isHemshech(ctx: SiteCtx, w: Sid): boolean {
  return ctx.cache(`maamarim:sefer-hemshech:${w}`, () => {
    const inWork = subtree(ctx, w);
    return (works(ctx).get(w) ?? []).some((p) => hemshechOrd(ctx, p, inWork) !== null);
  });
}

/** The data's parent of a subject when it is a section of this sefer (unified subjects `parent_sid`), else null. */
function ownSection(ctx: SiteCtx, sid: Sid, inWork: Set<string>): Sid | null {
  const s = ctx.subject(sid);
  const par = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return par && par.facet === 'section' && inWork.has(par.sid) ? par.sid : null;
}

/** Sort key of a place: parshiyos in Torah order, then other sections, then book-level ones. */
function orderOf(ctx: SiteCtx, sid: Sid): number {
  if (sid.startsWith('year:')) return Number(sid.slice(5));
  if (sid.startsWith('parsha:')) return parshaOrder(ctx).get(sid.slice(7)) ?? 999;
  const s = ctx.subject(sid);
  // a section under a section (a year of one Rebbe's Sefer HaMaamarim) sorts inside its parent
  const par = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  if (par?.facet === 'section') return orderOf(ctx, par.sid) * 1000 + (s?.ord ?? 999);
  return (BOOK.test(sid) ? 3000 : 1000) + (s?.ord ?? 999);
}

/**
 * A sefer with no sections of its own in the data whose maamarim mostly carry a year (the Rebbeim's
 * Sefer HaMaamarim, printed by year) is listed by the year of each maamar (pieces.json `year`).
 */
function byYearOf(ctx: SiteCtx, w: Sid): boolean {
  return ctx.cache(`maamarim:sefer-by-year:${w}`, () => {
    const ps = works(ctx).get(w) ?? [];
    const own = [...subtree(ctx, w)].some((x) => ctx.subject(x)?.facet === 'section');
    return !own && ps.filter((p) => p.year).length * 2 > ps.length;
  });
}

/** A hemshech's maamarim in its order (`hemshechOrd`); those the data does not place, alphabetical, last. */
function hemshechList(ctx: SiteCtx, ps: PieceInfo[], inWork: Set<string>): PieceInfo[] {
  const ord = new Map(ps.map((p) => [p.sid, hemshechOrd(ctx, p, inWork) ?? Infinity]));
  return [...ps].sort((a, b) => (ord.get(a.sid) as number) - (ord.get(b.sid) as number) || sortKey(a.label).localeCompare(sortKey(b.label), 'he') || (a.year ?? 0) - (b.year ?? 0));
}

/** A sefer's maamarim in the order its page lists them: by section, alphabetical inside; unplaced last. */
export function seferOrder(ctx: SiteCtx, w: Sid): PieceInfo[] {
  return ctx.cache(`maamarim:sefer-order:${w}`, () => {
    const ps = works(ctx).get(w) ?? [];
    const inWork = subtree(ctx, w);
    if (isHemshech(ctx, w)) return hemshechList(ctx, ps, inWork);
    const byYear = byYearOf(ctx, w);
    const bySec = new Map<Sid | null, PieceInfo[]>();
    for (const p of ps) {
      const sec = placeOf(ctx, p, inWork, byYear);
      bySec.set(sec, [...(bySec.get(sec) ?? []), p]);
    }
    const alpha = (l: PieceInfo[]) => [...l].sort((a, b) => sortKey(a.label).localeCompare(sortKey(b.label), 'he') || (a.year ?? 0) - (b.year ?? 0));
    const secs = [...bySec.keys()].filter((x): x is Sid => x !== null).sort((a, b) => orderOf(ctx, a) - orderOf(ctx, b));
    return [...secs.flatMap((x) => alpha(bySec.get(x) ?? [])), ...alpha(bySec.get(null) ?? [])];
  });
}

const sefer: ModuleDef = {
  name: 'site:sefer',
  pages(route, ctx) {
    const title = route.title ?? { en: 'Sefarim', he: 'ספרים' };
    if (!route.path.includes(':work')) return [{ path: route.path, vars: {}, title }];
    return [...works(ctx).keys()].map((w) => {
      const sub = ctx.subject(w);
      return { path: route.path.replace(':work', sidKey(w)), vars: { work: sidKey(w) }, title: { en: sub?.label_en ?? w, he: sub?.label_he ?? w }, data: w };
    });
  },
  render(page, _route, ctx) {
    const ws = works(ctx);
    if (page.data === undefined) {
      const groups = new Map<Sid, Sid[]>();
      for (const w of ws.keys()) {
        const rb = rebbeOf(ctx, w) ?? '';
        groups.set(rb, [...(groups.get(rb) ?? []), w]);
      }
      const order = [...REBBEIM, ''];
      const html = [...groups.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([rb, list]) => {
        const items = list.sort((a, b) => (ws.get(b)?.length ?? 0) - (ws.get(a)?.length ?? 0)).map((w) => {
          const ps = ws.get(w) ?? [];
          const href = ctx.href('site:sefer', () => true, { work: sidKey(w) });
          const rows = ps.reduce((a, p) => a + p.rows.length, 0);
          return `<li><a class="ms-door" href="${esc(href ?? '#')}"><span class="ms-door-t">${ctx.subjectHtml(w)}</span><span class="ms-door-n"><span class="ms-n">${num(ps.length)}</span> ${s('maamarim')} <span class="ms-sep" aria-hidden="true">·</span> <span class="ms-n">${num(rows)}</span> ${ctx.t('recordings')}</span></a></li>`;
        }).join('');
        return `<section class="sf-group"><h2>${rb ? ctx.subjectHtml(rb) : ctx.t('other')}</h2><nav class="ms-doors"><ul>${items}</ul></nav></section>`;
      }).join('');
      return `${pageHead(ctx, s('sefarim'), s('sefarimSub'))}${html}`;
    }
    const w = page.data as Sid;
    const ps = ws.get(w) ?? [];
    const inWork = subtree(ctx, w);
    const hemshech = isHemshech(ctx, w);
    const byYear = byYearOf(ctx, w);
    const bySec = new Map<Sid | null, PieceInfo[]>();
    for (const p of ps) {
      const sec = placeOf(ctx, p, inWork, byYear);
      bySec.set(sec, [...(bySec.get(sec) ?? []), p]);
    }
    const alpha = (l: PieceInfo[]) => l.sort((a, b) => sortKey(a.label).localeCompare(sortKey(b.label), 'he') || (a.year ?? 0) - (b.year ?? 0));
    const secs = [...bySec.keys()].filter((x): x is Sid => x !== null).sort((a, b) => orderOf(ctx, a) - orderOf(ctx, b));
    // Sections: collapsible groups (closed when two or more hold over 20 maamarim), with the
    // framework's section index in place of the old jump list.
    const block = (title: string, l: PieceInfo[], id: string): Sec => ({ id, label: title, count: l.length, body: `<ul lang="he" dir="rtl" class="cat-list">${alpha(l).map((p) => entry(ctx, p)).join('')}</ul>` });
    let blocks = secs.map((x) => block(ctx.subjectHtml(x), bySec.get(x) ?? [], `s-${ctx.sectionKey(x)}`));
    // Sections the data nests under a section of the sefer (Sefer HaMaamarim: a Rebbe's series, then
    // its years) become groups of that parent, each section inside under its short label when the data has one.
    const outer = new Map<Sid, Sid[]>();
    for (const x of secs) {
      const up = ownSection(ctx, x, inWork);
      if (up && !bySec.has(up)) outer.set(up, [...(outer.get(up) ?? []), x]);
    }
    if (outer.size) {
      const short = (x: Sid) => {
        const sub = ctx.subject(x);
        return sub?.short ? bi(sub.short.en ?? sub.label_en ?? x, sub.short.he ?? sub.label_he ?? x) : ctx.subjectHtml(x);
      };
      const tops = [...new Set(secs.map((x) => (outer.has(ownSection(ctx, x, inWork) ?? '') ? (ownSection(ctx, x, inWork) as Sid) : x)))];
      blocks = tops.sort((a, b) => orderOf(ctx, a) - orderOf(ctx, b)).map((t) => {
        const ys = outer.get(t);
        if (!ys) return block(ctx.subjectHtml(t), bySec.get(t) ?? [], `s-${ctx.sectionKey(t)}`);
        const inner = ys.map((x) => ({ ...block(short(x), bySec.get(x) ?? [], `s-${ctx.sectionKey(t)}-${ctx.sectionKey(x)}`), level: 3 as const }));
        return { id: `s-${ctx.sectionKey(t)}`, label: short(t), count: ys.reduce((a, x) => a + (bySec.get(x)?.length ?? 0), 0), body: sections(ctx, inner, { index: 'none' }) };
      });
    }
    // Many years: the years nested under their decades (decade → year → maamarim), so the page opens on a dozen groups.
    if (!outer.size && byYear && secs.length > DECADES_OVER) {
      const dec = new Map<number, Sid[]>();
      for (const x of secs) {
        const d = Math.floor(orderOf(ctx, x) / 10) * 10;
        dec.set(d, [...(dec.get(d) ?? []), x]);
      }
      blocks = [...dec.entries()].map(([d, ys]) => {
        const inner = ys.map((x) => ({ ...block(ctx.subjectHtml(x), bySec.get(x) ?? [], `s-${ctx.sectionKey(x)}`), level: 3 as const }));
        return { id: `s-d${d}`, label: bi(`${d}–${d + 9}`, `${hebYear(d)}–${hebYear(d + 9)}`), count: ys.reduce((a, x) => a + (bySec.get(x)?.length ?? 0), 0), body: sections(ctx, inner, { index: 'none' }) };
      });
    }
    const rest = bySec.get(null);
    if (rest?.length && secs.length) blocks.push(block(s(byYear ? 'noYear' : 'noSection'), rest, 's-none'));
    // A hemshech (d1-13): one numbered list in the hemshech's order, the data's maamar-level sections.
    const body = hemshech ? `<ol lang="he" dir="rtl" class="cat-list cat-cols">${seferOrder(ctx, w).map((p) => entry(ctx, p)).join('')}</ol>` : blocks.length ? sections(ctx, blocks, { index: 'auto' }) : rest?.length ? `<ul lang="he" dir="rtl" class="cat-list cat-cols">${alpha(rest).map((p) => entry(ctx, p)).join('')}</ul>` : '';
    const jump = '';
    const rows = ps.reduce((a, p) => a + p.rows.length, 0);
    const up = ctx.routes.find((r) => r.module === 'site:sefer' && !r.path.includes(':'));
    const back = up ? `<p class="ms-note"><a href="${esc(ctx.base + up.path)}"><span class="ms-arr" aria-hidden="true">←</span> ${s('sefarim')}</a></p>` : '';
    const rb = rebbeOf(ctx, w);
    return `${back}${pageHead(ctx, ctx.subjectHtml(w), `${rb ? `${ctx.subjectHtml(rb)} <span class="ms-sep" aria-hidden="true">·</span> ` : ''}${num(ps.length)} ${s('maamarim')} <span class="ms-sep" aria-hidden="true">·</span> ${num(rows)} ${ctx.t('recordings')}`)}${jump}${legend(ctx)}${body}`;
  },
};
export default sefer;
