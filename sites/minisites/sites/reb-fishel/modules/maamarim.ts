/**
 * reb-fishel's English maamarim course (course `maamarim` in lib.ts): the HM classes he gave on
 * the Rebbe's (and the Rebbe Rayatz's) maamarim, two page kinds by `params.part`:
 *
 * - `index` (`/maamarim/`): the classes grouped by the year of the maamar, `params.first_year`
 *   first (the 5716 Tishrei–Kislev run), then by year; each class a ledger line to its page.
 * - `class` (`/maamarim/:unit/`): one class in its parts (`units[].ord`), play-through, with the
 *   other classes here on the same maamar and the maamar on the `maamarim` site.
 *
 * A row in two HM classes (20 rows: HM files some parts twice) goes to the class that holds more of
 * its maamar (`piece_sid`), then the one whose rows are more nearly all that maamar, then the first:
 * so uLecachtem 5716 part 1 stays with parts 2–6 (unit 63202, not the B'Chof Hei folder 63199), and
 * Boruch SheAsah Nisim 5715 gets its own class (63398) instead of sharing one with Ashrei Sivchar.
 * Classes are ordered by year, then kept next to the other classes here on the same maamar (HM
 * splits some maamarim over two folders), then by HM unit id. `params.piece_title` lists units
 * whose HM title is only the speaker's name (63397, 63398): they are named by their maamar instead.
 * A class's year is the year of its maamar (`piece_sid` → `Piece.year`, the most common among its
 * rows), else the latest `year` sid of its rows: some classes carry the year of the HM folder they
 * sit in as well as their own (reb-fishel.md data gap 5), and the folder's is the earlier one.
 *
 * params: part, first_year?: 5716, others?: "/maamarim/m/:piece/" (reb-yoel's `othersHref`),
 *         piece_title?: [unit ids named by their maamar]
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear, siblings, yearNum } from '../../../framework/modules/util';
import { othersHref } from '../../reb-yoel/modules/maamarim';
import { afterHead, courseBody, ledgerLine, note, ordIn, params, rowsOf, SEP, t2 } from './lib';

/** `named`: the title is the maamar's (`params.piece_title`), so it is not repeated under it. */
interface Klass { uid: number; title: string; named: boolean; rows: RecordingDetail[]; year: number | null; pieces: string[] }

/** The HM class a row is listed under here (see the header: the class holding most of its maamar). */
function homeUnit(r: RecordingDetail, members: Map<number, RecordingDetail[]>): number | undefined {
  if (r.units.length < 2) return r.units[0]?.uid;
  const score = (uid: number): [number, number] => {
    const rs = members.get(uid) ?? [];
    const same = r.piece_sid ? rs.filter((x) => x.piece_sid === r.piece_sid).length : 0;
    return [same, rs.length ? same / rs.length : 0];
  };
  let best = r.units[0]?.uid;
  for (const u of r.units.slice(1)) {
    const [a, b] = score(u.uid);
    const [c, d] = score(best as number);
    if (a > c || (a === c && b > d)) best = u.uid;
  }
  return best;
}

export function classes(ctx: SiteCtx, firstYear: number | null, pieceTitle: number[] = []): Klass[] {
  return ctx.cache('rf:classes', () => {
    const members = new Map<number, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'maamarim')) for (const u of r.units) members.set(u.uid, [...(members.get(u.uid) ?? []), r]);
    const m = new Map<number, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'maamarim')) {
      const u = homeUnit(r, members);
      if (u !== undefined) m.set(u, [...(m.get(u) ?? []), r]);
    }
    const out: Klass[] = [...m.entries()].map(([uid, rs]) => {
      const rows = [...rs].sort((a, b) => ordIn(a, uid) - ordIn(b, uid) || a.o - b.o);
      const pc = new Map<string, number>();
      for (const r of rows) if (r.piece_sid) pc.set(r.piece_sid, (pc.get(r.piece_sid) ?? 0) + 1);
      const pieces = [...pc.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
      const py = pieces.map((p) => ctx.model.pieces.get(p)?.year ?? null).find((y) => y !== null) ?? null;
      const ys = rows.flatMap((r) => r.year.map(yearNum)).filter((y): y is number => y !== null);
      const year = py ?? (ys.length ? Math.max(...ys) : null);
      const own = ctx.model.units.get(uid)?.title?.trim() || String(uid);
      const pc0 = pieces[0] ? ctx.model.pieces.get(pieces[0]) : undefined;
      const named = (pieceTitle.includes(uid) ? pc0?.label_he : null) ?? null;
      return { uid, title: named ?? own, named: named !== null, rows, year, pieces };
    });
    const yk = (k: Klass) => (k.year === null ? 1e5 : k.year === firstYear ? 0 : k.year);
    // Within a year, a class sits next to the first class here on the same maamar.
    const lead = new Map<string, number>();
    for (const k of [...out].sort((a, b) => a.uid - b.uid)) for (const p of k.pieces.slice(0, 1)) if (!lead.has(p)) lead.set(p, k.uid);
    const lk = (k: Klass) => (k.pieces[0] ? (lead.get(k.pieces[0]) ?? k.uid) : k.uid);
    return out.sort((a, b) => yk(a) - yk(b) || lk(a) - lk(b) || a.uid - b.uid);
  });
}

function yearHtml(y: number | null): string {
  return y === null ? t2('Year not given', 'שנה לא צוינה') : `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
}

function firstYear(route: Parameters<ModuleDef['pages']>[0]): number | null {
  const v = params(route)['first_year'];
  return typeof v === 'number' ? v : null;
}

function pieceTitle(route: Parameters<ModuleDef['pages']>[0]): number[] {
  const v = params(route)['piece_title'];
  return Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number') : [];
}

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    if (params(route)['part'] === 'class') {
      return classes(ctx, firstYear(route), pieceTitle(route)).map((k) => ({ path: route.path.replace(':unit', String(k.uid)), vars: { unit: String(k.uid) }, title: { en: k.title, he: k.title }, data: k }));
    }
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Maamarim', he: 'מאמרים' } }];
  },
  render(page, route, ctx) {
    if (params(route)['part'] === 'class') return renderClass(page, route, ctx);
    return renderIndex(page, route, ctx);
  },
};
export default maamarim;

function classHref(ctx: SiteCtx, uid: number): string {
  return `${ctx.base}/maamarim/${uid}/`;
}

function renderIndex(page: PageSpec, route: Parameters<ModuleDef['render']>[1], ctx: SiteCtx): string {
  const ks = classes(ctx, firstYear(route), pieceTitle(route));
  const all = rowsOf(ctx, 'maamarim');
  const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all));
  const intro = note(ctx, {
    en: 'His English classes on maamarim of the Rebbe and the Rebbe Rayatz, each maamar taken part by part. They are grouped by the year the maamar was said; the run from Rosh Hashana to Chof-Hei Kislev 5716 comes first, in order.',
    he: 'שיעוריו באנגלית על מאמרי הרבי והרבי הריי"צ, כל מאמר חלק אחר חלק, לפי שנת אמירת המאמר. הסדרה מראש השנה עד כ"ה כסלו תשט"ז ראשונה, לפי הסדר.',
  });
  const years = new Map<number | null, Klass[]>();
  for (const k of ks) years.set(k.year, [...(years.get(k.year) ?? []), k]);
  const blocks = [...years.entries()].map(([y, list]) => {
    const lines = list.map((k) => ledgerLine(ctx, `<span dir="auto">${esc(k.title)}</span>`, k.rows, classHref(ctx, k.uid), k.pieces[0] && !k.named ? ctx.subjectHtml(k.pieces[0]) : undefined)).join('');
    return `<li class="rf-year"><h2>${yearHtml(y)}</h2><ol class="rf-ledger">${lines}</ol></li>`;
  }).join('');
  return `${head}${intro}<nav class="rf-grid" data-sec-index data-grid="outline" aria-label="Classes by year"><ol class="rf-years">${blocks}</ol></nav>`;
}

function renderClass(page: PageSpec, route: Parameters<ModuleDef['render']>[1], ctx: SiteCtx): string {
  const k = page.data as Klass;
  let html = courseBody(ctx, page, route, `<span dir="auto">${esc(k.title)}</span>`, [{ title: null, rows: k.rows }]);
  const tags: string[] = [`<span class="rf-tag">${yearHtml(k.year)}</span>`];
  for (const p of k.pieces) tags.push(`<span class="rf-tag">${ctx.subjectHtml(p)}</span>`);
  html = afterHead(html, `<p class="rf-tags">${tags.join(' ')}</p>`);
  const ks = classes(ctx, firstYear(route), pieceTitle(route));
  // The same maamar in other classes here (HM splits some maamarim over two folders).
  const same = ks.filter((x) => x.uid !== k.uid && x.pieces.some((p) => k.pieces.includes(p)));
  const sameHtml = same.length
    ? `<section class="rf-also"><h2>${t2('The same maamar in another class here', 'אותו מאמר בשיעור אחר כאן')}</h2><ul class="rf-ledger rf-ledger-u">${same.map((x) => ledgerLine(ctx, `<span dir="auto">${esc(x.title)}</span>`, x.rows, classHref(ctx, x.uid))).join('')}</ul></section>`
    : '';
  const others = k.pieces.map((p) => {
    const href = othersHref(ctx, params(route), p);
    const pc = ctx.model.pieces.get(p);
    if (!href || !pc) return '';
    const n = pc.speakers.length - 1;
    return `<a class="rf-out" href="${esc(href)}"><bdi>${ctx.subjectHtml(p)}</bdi>: ${ctx.b({ en: `${n} other ${n === 1 ? 'teacher' : 'teachers'}`, he: `עוד ${n} מגידי שיעור` })} <span class="rf-arr" aria-hidden="true">→</span></a>`;
  }).filter(Boolean).join(SEP);
  const othersHtml = others ? `<p class="rf-others">${others}</p>` : '';
  const at = ks.findIndex((x) => x.uid === k.uid);
  const link = (x: Klass | undefined) => (x ? { href: classHref(ctx, x.uid), label: `<span dir="auto">${esc(x.title)}</span>` } : null);
  const sib = siblings(ctx, { label: 'Classes', prev: link(ks[at - 1]), next: link(ks[at + 1]), at: [at + 1, ks.length] });
  return `${html}${sameHtml}${othersHtml}${sib}`;
}
