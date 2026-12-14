/**
 * A sefer (or any slice of the site) as maamar-courses under headings: each maamar a block of its
 * parts in order (lib.ts `maamarGroups`), the blocks under the chapter, parsha, volume or year
 * they belong to, and those, where the data has a level above, under it (Sefer HaMaamarim: the
 * Rebbe, then the year).
 * params:
 *   where: expr                 the rows
 *   by?: "section" | "work" | "occasion" | "none"   (default section)
 *        section:  the most specific of the rows' `section` sids (lib.ts `leaf`: `Subject.parent`, `Subject.level`)
 *        work:     the most specific of the rows' `work` sids; rows with none under `genre`, else "Other"
 *        occasion: lib.ts `occasion` (a farbrengen's `occasion`, else the finest `cal` sid, else the first topic)
 *        year:     the year the class was given (`class_date.taught_year`), latest first; rows with none under "Other"
 *   tag?: "occasion"            each class's occasion (lib.ts `occasion`) beside its title
 *   outer?: true                a level above: the heading subject's parent, when the rows have two or more
 *   chips?: true                language chips (`l`)
 *   missing?: sid               list the sections of this work that have no row ("not in the archive")
 *   intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { langChips, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { bil, coursesHtml, groupsHtml, leaf, maamarGroups, occasion, occasionOrder, oneTeacher, params, pathCmp, subjPath, taughtYear, type MGroup, type Params } from './lib';
import type { SiteCtx } from '../../../build/context';

const OTHER = '~other';

/** Heading label of a subject: its short label, else its label (team 5 labels every numbered section from `n`: `פרק א` / `Chapter 1`). */
export function headLabel(ctx: SiteCtx, sid: string): string {
  if (sid === OTHER) return ctx.t('other');
  const s = ctx.subject(sid);
  if (!s) return ctx.subjectHtml(sid);
  if (s.short && (s.short.he || s.short.en)) return bi(s.short.en ?? s.label_en ?? s.short.he, s.short.he ?? s.label_he);
  return ctx.subjectHtml(sid);
}

function keyOf(ctx: SiteCtx, r: RecordingDetail, by: string): string {
  if (by === 'section') return leaf(ctx, r.section) ?? OTHER;
  if (by === 'work') return leaf(ctx, r.work) ?? r.genre[0] ?? OTHER;
  if (by === 'occasion') return occasion(ctx, r) ?? OTHER;
  if (by === 'year') {
    // The year subject of the year the class was given (`year:<n>` is that subject's sid).
    const y = taughtYear(r);
    return y !== null && ctx.subject(`year:${y}`) ? `year:${y}` : OTHER;
  }
  return OTHER;
}

function order(ctx: SiteCtx, by: string): (a: string, b: string) => number {
  return (a, b) => {
    if (a === OTHER || b === OTHER) return a === b ? 0 : a === OTHER ? 1 : -1;
    if (by === 'occasion') return pathCmp(occasionOrder(ctx, a), occasionOrder(ctx, b)) || a.localeCompare(b);
    if (by === 'year') return pathCmp(subjPath(ctx, b), subjPath(ctx, a));
    return pathCmp(subjPath(ctx, a), subjPath(ctx, b)) || a.localeCompare(b, 'en', { numeric: true });
  };
}

export interface Placed { key: string; groups: MGroup[]; rows: RecordingDetail[] }

/** The rows as maamar-courses, each under the heading most of its rows carry. */
export function place(ctx: SiteCtx, rows: RecordingDetail[], by: string): Placed[] {
  const groups = maamarGroups(ctx, [...rows].sort((a, b) => a.o - b.o));
  const at = new Map<string, MGroup[]>();
  for (const g of groups) {
    const n = new Map<string, number>();
    for (const r of g.rows) {
      const k = keyOf(ctx, r, by);
      n.set(k, (n.get(k) ?? 0) + 1);
    }
    let k = OTHER;
    for (const [x, c] of n) if (k === OTHER || c > (n.get(k) ?? 0)) k = x;
    at.set(k, [...(at.get(k) ?? []), g]);
  }
  return [...at.keys()].sort(order(ctx, by)).map((key) => {
    const gs = at.get(key) as MGroup[];
    return { key, groups: gs, rows: gs.flatMap((g) => g.rows) };
  });
}

const parentOf = (ctx: SiteCtx, sid: string): string => {
  const s = ctx.subject(sid);
  const p = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return p?.sid ?? OTHER;
};

export function seferBody(ctx: SiteCtx, rows: RecordingDetail[], p: Params): string {
  const by = typeof p['by'] === 'string' ? p['by'] : 'section';
  const placed = place(ctx, rows, by);
  const tag = p['tag'] === 'occasion' ? 'occasion' as const : undefined;
  const hrs = (rs: RecordingDetail[]) => ctx.stats(rs).h;
  const idOf = (k: string) => `s-${k.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'x'}`;
  const outer = p['outer'] === true ? [...new Set(placed.map((x) => parentOf(ctx, x.key)))] : [];
  let secs: Sec[];
  if (outer.length >= 2) {
    secs = outer.sort(order(ctx, 'section')).map((o) => {
      const inner = placed.filter((x) => parentOf(ctx, x.key) === o);
      const rs = inner.flatMap((x) => x.rows);
      const body = inner.map((x) => `<h3 class="of-sub" id="${esc(idOf(x.key))}">${headLabel(ctx, x.key)} <span class="ms-n">${num(x.rows.length)}</span></h3>${groupsHtml(ctx, x.groups, { level: 4, tag })}`).join('');
      return { id: idOf(o), label: headLabel(ctx, o), count: rs.length, hours: hrs(rs), body };
    });
  } else {
    secs = placed.map((x) => ({ id: idOf(x.key), label: headLabel(ctx, x.key), count: x.rows.length, hours: hrs(x.rows), body: groupsHtml(ctx, x.groups, { tag }) }));
  }
  if (secs.length === 1 && secs[0]) return (secs[0].body ?? '');
  return sections(ctx, secs, { closed: true });
}

/** Sections of `work` with none of the rows: "not in the archive: chapter 7". */
function missingHtml(ctx: SiteCtx, work: string, rows: RecordingDetail[]): string {
  const w = ctx.subject(work);
  if (!w) return '';
  const have = new Set(rows.flatMap((r) => r.section));
  const kids = (ctx.model.children.get(w.i) ?? []).filter((s) => s.facet === 'section' && !have.has(s.sid));
  if (!kids.length) return '';
  return `<p class="ms-note of-missing">${bi('Not in the archive:', 'אין בארכיון:')} ${kids.map((s) => headLabel(ctx, s.sid)).join(', ')}</p>`;
}

const sefer: ModuleDef = {
  name: 'site:sefer',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const rows = ctx.filter(ctx.rows, p['where']);
    const intro = bil(p['intro']);
    const chips = p['chips'] === true ? langChips(ctx, rows) : '';
    const missing = typeof p['missing'] === 'string' ? missingHtml(ctx, p['missing'], rows) : '';
    const courses = coursesHtml(ctx, rows);
    const sub = `${oneTeacher(ctx, ctx.statsHtml(rows))}${courses ? ` <span class="ms-sep" aria-hidden="true">·</span> ${courses}` : ''}`;
    const head = pageHead(ctx, ctx.b(page.title as Bilingual), sub);
    const body = seferBody(ctx, rows, p);
    return `${head}${intro ? `<p class="of-intro">${ctx.b(intro)}</p>` : ''}${missing}${chips}<div class="of-sefer">${body}</div>`;
  },
};
export default sefer;
