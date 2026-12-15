/**
 * A page for one or more smaller works (Kuntres HaAvoda; Torah Or, Likkutei Torah, Derech Mitzvosecha):
 * per work, its sections in book order (the deepest `section` sid of each row: a chapter, a parsha
 * under its sefer, a megilla), each a group of his classes in both tracks.
 * params: works: [sid…], intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sectionIndex, sections, type Sec } from '../../../framework/modules/util';
import { chapterHtml, classList, closedGroups, hoursOf, params, SEP, langsLine } from './lib';

/**
 * The row's most specific section: of its sections that are no other's parent, one that is not a
 * whole book (`Subject.level` `book`), then the one with the fewest recordings in the archive
 * (`Subject.canonical`). A row tagged with a sefer of the Chumash and a parsha (siblings in the data,
 * levels `book` and `parsha`) goes under the parsha.
 */
export function leafSection(ctx: SiteCtx, r: RecordingDetail): string | null {
  const subs = r.section.map((s) => ctx.subject(s)).filter((s): s is NonNullable<typeof s> => !!s);
  const book = (s: (typeof subs)[number]) => (s.level === 'book' ? 1 : 0);
  const leaves = subs.filter((s) => !subs.some((x) => x.parent === s.i)).sort((a, b) => book(a) - book(b) || a.canonical - b.canonical || a.i - b.i);
  return leaves[0]?.sid ?? null;
}

function sortKey(ctx: SiteCtx, sid: string): number[] {
  const out: number[] = [];
  let s = ctx.subject(sid);
  while (s && s.facet === 'section') {
    out.unshift(s.ord);
    s = s.parent !== null ? ctx.model.subjects[s.parent] ?? undefined : undefined;
  }
  return out;
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1);
    if (d) return d;
  }
  return 0;
}


export function sectionSecs(ctx: SiteCtx, rows: RecordingDetail[], prefix: string): Sec[] {
  const by = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const k = leafSection(ctx, r) ?? '';
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  const keys = [...by.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : cmp(sortKey(ctx, a), sortKey(ctx, b))));
  return keys.map((sid) => {
    const rs = by.get(sid) as RecordingDetail[];
    const s = sid ? ctx.subject(sid) : undefined;
    const parent = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
    const up = parent && parent.facet === 'section' ? `<span class="gp-up">${ctx.subjectHtml(parent.sid)}</span> ` : '';
    const label = sid ? `${up}${typeof s?.n === 'number' ? chapterHtml(ctx, sid) : ctx.subjectHtml(sid)}` : bi('Not tied to one section', 'לא למקום מסוים');
    return { id: `${prefix}${s ? s.i : 'x'}`, label: `${label} <span class="gp-langs">${langsLine(ctx, rs)}</span>`, count: rs.length, hours: hoursOf(rs), body: classList(ctx, rs, 3, { flat: true }) };
  });
}

const mod: ModuleDef = {
  name: 'site:work',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: '', en: '' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const works = (Array.isArray(p['works']) ? p['works'] : []).map(String);
    const intro = p['intro'] ? `<p class="gp-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const all = ctx.rows.filter((r) => works.some((w) => r.work.includes(w)));
    if (works.length === 1) {
      return `${pageHead(ctx, ctx.b(page.title), `${langsLine(ctx, all)}${SEP}${ctx.statsHtml(all)}`)}${intro}${sections(ctx, sectionSecs(ctx, all, 's-'), { index: 'auto' })}`;
    }
    const per = works.map((w) => ({ w, rows: ctx.rows.filter((r) => r.work.includes(w)) })).filter((x) => x.rows.length);
    const secs = per.map((x) => ({ ...x, secs: sectionSecs(ctx, x.rows, `s${ctx.subject(x.w)?.i ?? ''}-`) }));
    // One index for the whole page (the build would put its own inside the first grid of groups).
    const flat = secs.flatMap((x) => x.secs);
    const index = flat.length > 1 ? sectionIndex(ctx, flat) : '';
    const blocks = secs.map((x) => `<section class="gp-work"><h2>${ctx.subjectHtml(x.w)} <span class="ms-n">${langsLine(ctx, x.rows)}${SEP}${ctx.statsHtml(x.rows)}</span></h2>${closedGroups(x.secs)}</section>`).join('');
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro}${index}${blocks}`;
  },
};
export default mod;
