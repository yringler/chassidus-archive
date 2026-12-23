/**
 * reb-fishel's English maamarim course (course `maamarim` in lib.ts): the HM classes he gave on
 * the Rebbe's (and the Rebbe Rayatz's) maamarim, two page kinds by `params.part`:
 *
 * - `index` (`/maamarim/`): the classes grouped by the year of the maamar, `params.first_year`
 *   first (the 5716 Tishrei–Kislev run), then by year; each class a ledger line to its page.
 * - `class` (`/maamarim/:unit/`): one class in its parts (`units[].ord`), play-through, with the
 *   other classes here on the same maamar and the maamar on the `maamarim` site; under the title, the study guide and
 *   teachers side by side on it (framework/modules/aids.ts).
 *
 * A row in two HM classes (20 rows: HM files some parts twice) is listed under its primary class
 * (`UnitRef.primary`, unified `placements.class_uid`). Class titles are `Unit.title` (units whose HM
 * title was only the speaker's name take their parent category's, `title_method` `speaker_parent`).
 * Classes are ordered by year, then kept next to the other classes here on the same maamar (HM
 * splits some maamarim over two folders), then by HM unit id.
 * A class's year is the year of its maamar (`piece_sid` → `Piece.year`, the most common among its
 * rows), else the latest `year` sid of its rows: some classes carry the year of the HM folder they
 * sit in as well as their own (reb-fishel.md data gap 5), and the folder's is the earlier one.
 *
 * params: part, first_year?: 5716, others?: "/maamarim/m/:piece/" (reb-yoel's `othersHref`)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { subjectAids } from '../../../framework/modules/aids';
import { hebYear, siblings, yearNum } from '../../../framework/modules/util';
import { othersHref } from '../../reb-yoel/modules/maamarim';
import { afterHead, courseBody, ledgerLine, note, ordIn, params, rowsOf, SEP, t2, taughtTag } from './lib';

interface Klass { uid: number; title: string; rows: RecordingDetail[]; year: number | null; pieces: string[] }

/** The HM class a row is listed under here: its primary class (`UnitRef.primary`), else its only one. */
function homeUnit(r: RecordingDetail): number | undefined {
  return (r.units.find((u) => u.primary) ?? r.units[0])?.uid;
}

export function classes(ctx: SiteCtx, firstYear: number | null): Klass[] {
  return ctx.cache('rf:classes', () => {
    const m = new Map<number, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'maamarim')) {
      const u = homeUnit(r);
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
      const title = ctx.model.units.get(uid)?.title?.trim() || String(uid);
      return { uid, title, rows, year, pieces };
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

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    if (params(route)['part'] === 'class') {
      return classes(ctx, firstYear(route)).map((k) => ({ path: route.path.replace(':unit', String(k.uid)), vars: { unit: String(k.uid) }, title: { en: k.title, he: k.title }, data: k }));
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
  const ks = classes(ctx, firstYear(route));
  const all = rowsOf(ctx, 'maamarim');
  const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all));
  const intro = note(ctx, {
    en: 'His English classes on maamarim of the Rebbe and the Rebbe Rayatz, each maamar taken part by part. They are grouped by the year the maamar was said; the run from Rosh Hashana to Chof-Hei Kislev 5716 comes first, in order.',
    he: 'שיעוריו באנגלית על מאמרי הרבי והרבי הריי"צ, כל מאמר חלק אחר חלק, לפי שנת אמירת המאמר. הסדרה מראש השנה עד כ"ה כסלו תשט"ז ראשונה, לפי הסדר.',
  });
  const years = new Map<number | null, Klass[]>();
  for (const k of ks) years.set(k.year, [...(years.get(k.year) ?? []), k]);
  const blocks = [...years.entries()].map(([y, list]) => {
    const lines = list.map((k) => ledgerLine(ctx, `<span dir="auto">${esc(k.title)}</span>`, k.rows, classHref(ctx, k.uid), k.pieces[0] ? ctx.subjectHtml(k.pieces[0]) : undefined)).join('');
    return `<li class="rf-year"><h2>${yearHtml(y)}</h2><ol class="rf-ledger">${lines}</ol></li>`;
  }).join('');
  return `${head}${intro}<nav class="rf-grid" data-sec-index data-grid="outline" aria-label="Classes by year"><ol class="rf-years">${blocks}</ol></nav>`;
}

function renderClass(page: PageSpec, route: Parameters<ModuleDef['render']>[1], ctx: SiteCtx): string {
  const k = page.data as Klass;
  let html = courseBody(ctx, page, route, `<span dir="auto">${esc(k.title)}</span>`, [{ title: null, rows: k.rows }]);
  const tags: string[] = [`<span class="rf-tag">${yearHtml(k.year)}</span>`];
  for (const p of k.pieces) tags.push(`<span class="rf-tag">${ctx.subjectHtml(p)}</span>`);
  const taught = taughtTag(ctx, k.rows);
  if (taught) tags.push(taught);
  html = afterHead(html, `${k.pieces.map((p) => subjectAids(ctx, p)).join('')}<p class="rf-tags">${tags.join(' ')}</p>`);
  const ks = classes(ctx, firstYear(route));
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
