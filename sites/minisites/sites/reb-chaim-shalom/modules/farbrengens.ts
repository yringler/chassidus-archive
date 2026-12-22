/**
 * His farbrengens at the dates of the year.
 *
 *   /farbrengens/               occasions (calendar order) × years: each cell the parts of that farbrengen, linking to them
 *   /farbrengens/:occasion/     one occasion: a group per year (one farbrengen), its parts in order
 *   /farbrengens/:year/         one year: a group per occasion, in calendar order
 *
 * Fields: a row's occasion is its farbrengen's (`event.key`, `<speaker>:<occasion cal sid>:<year>`, method
 * `occasion_year`); a row with no event (no class year) is under each of its occasion `cal` sids (role occasion, a
 * month dropped beside its days). Year: rcs.ts `yearOf` (`class_date.taught_year`). Parts: `part_no`, then the day.
 *
 * params (/farbrengens/): program: key; intro?
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear, secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { doorRows, gbody, gpages, grp, groupPage, intro, linkLine, occasionsOf, occRank, params, sibs, yearHtml, yearKey, yearOf, type GPage, type Group, type R } from './rcs';

const NONE = 'no-occasion';

function top(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:farbrengens' && !x.path.includes(':'));
  if (!r) throw new Error('reb-chaim-shalom: no /farbrengens/ route');
  return r;
}

function rows(ctx: SiteCtx): R[] {
  return doorRows(ctx, String(top(ctx).params?.['program'] ?? 'farbrengens'));
}

/** The occasion sids a row is filed under. */
export function occs(ctx: SiteCtx, r: R): string[] {
  const k = r.event?.key;
  if (k) {
    const sid = k.slice(k.indexOf(':') + 1, k.lastIndexOf(':'));
    if (ctx.subject(sid)) return [sid];
  }
  return occasionsOf(ctx, r);
}

/** occasion sid (or NONE) → rows. */
function byOcc(ctx: SiteCtx): Map<string, R[]> {
  return ctx.cache('rcs:farbocc', () => {
    const m = new Map<string, R[]>();
    for (const r of rows(ctx)) {
      const os = occs(ctx, r);
      for (const o of os.length ? os : [NONE]) m.set(o, [...(m.get(o) ?? []), r]);
    }
    return new Map([...m].sort((a, b) => (a[0] === NONE ? 1 : b[0] === NONE ? -1 : occRank(ctx, a[0]) - occRank(ctx, b[0]))));
  });
}

function yearsOf(rs: R[]): string[] {
  return [...new Set(rs.map((r) => yearKey(yearOf(r))))].sort((a, b) => (a === 'no-year' ? 1 : b === 'no-year' ? -1 : Number(a) - Number(b)));
}

const yNum = (k: string): number | null => (k === 'no-year' ? null : Number(k));
const occKey = (ctx: SiteCtx, o: string): string => (o === NONE ? NONE : ctx.sectionKey(o));
function occLabel(ctx: SiteCtx, o: string): string {
  return o === NONE ? ctx.b({ en: 'No occasion named', he: 'בלי מועד' }) : ctx.subjectHtml(o);
}

/** In the order of the farbrengen: its day, then the part. */
function inOrder(rs: R[]): R[] {
  return [...rs].sort((a, b) => (a.event?.key ?? '~').localeCompare(b.event?.key ?? '~')
    || (a.class_date?.recorded_date ?? '~').localeCompare(b.class_date?.recorded_date ?? '~')
    || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

function occPages(ctx: SiteCtx, path: string): PageSpec[] {
  return ctx.cache(`rcs:farbocc:${path}`, () => [...byOcc(ctx)].flatMap(([o, rs]) => {
    const groups: Group[] = yearsOf(rs).map((y) => grp(secId('y-', y), yearHtml(ctx, yNum(y)), inOrder(rs.filter((r) => yearKey(yearOf(r)) === y))));
    const s = ctx.subject(o);
    const title: Bilingual = o === NONE ? { en: 'Farbrengens, no occasion named', he: 'התוועדויות בלי מועד' } : { en: `Farbrengens · ${s?.label_en ?? s?.label_he ?? o}`, he: `התוועדויות · ${s?.label_he ?? o}` };
    return gpages(ctx, path.replace(':occasion', occKey(ctx, o)), { occasion: occKey(ctx, o) }, title, groups, { occ: o });
  }));
}

/**
 * A year whose farbrengens are mostly one recording each (12 or more occasions, 80% of them a single
 * recording: the @chassidus channel's 5781) is one list in calendar order, each row labelled with its
 * occasion, not a column of one-row groups (consumable rule R5).
 */
function mostlySingle(groups: Group[]): boolean {
  return groups.length >= 12 && groups.filter((g) => g.subs.reduce((a, s) => a + s.rows.length, 0) === 1).length >= 0.8 * groups.length;
}

/** A row's occasions as its list label (the flat year page). */
function occX(ctx: SiteCtx): (r: R) => [string, string] | null {
  return (r) => {
    const os = occs(ctx, r).map((o) => ctx.subject(o)).filter((s) => !!s);
    if (!os.length) return null;
    return [os.map((s) => s.label_en ?? s.label_he ?? s.sid).join(', '), os.map((s) => s.label_he ?? s.label_en ?? s.sid).join(', ')];
  };
}

function yearPages(ctx: SiteCtx, path: string): PageSpec[] {
  return ctx.cache(`rcs:farbyear:${path}`, () => yearsOf(rows(ctx)).flatMap((y) => {
    let groups: Group[] = [...byOcc(ctx)].map(([o, rs]) => [o, rs.filter((r) => yearKey(yearOf(r)) === y)] as [string, R[]]).filter(([, rs]) => rs.length)
      .map(([o, rs]) => grp(secId('o-', occKey(ctx, o)), occLabel(ctx, o), inOrder(rs)));
    const flat = mostlySingle(groups);
    if (flat) groups = [grp('farbrengens', '', [...new Set(groups.flatMap((g) => g.subs.flatMap((s) => s.rows)))])];
    const n = yNum(y);
    const title: Bilingual = n ? { en: `Farbrengens ${n}`, he: `התוועדויות ${hebYear(n)}` } : { en: 'Farbrengens, year not known', he: 'התוועדויות, שנה לא ידועה' };
    return gpages(ctx, path.replace(':year', y), { year: y }, title, groups, { y, flat });
  }));
}

const farbrengens: ModuleDef = {
  name: 'site:farbrengens',
  pages(route, ctx) {
    if (route.path.includes(':occasion')) return occPages(ctx, route.path);
    if (route.path.includes(':year')) return yearPages(ctx, route.path);
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Farbrengens', he: 'התוועדויות' } }];
  },
  render(page, route, ctx) {
    const all = rows(ctx);
    const occRoute = ctx.routes.find((x) => x.module === 'site:farbrengens' && x.path.includes(':occasion'));
    const back = linkLine(ctx, [{ href: ctx.href('site:farbrengens', (q) => typeof q['program'] === 'string'), label: ctx.b({ en: 'All farbrengens', he: 'כל ההתוועדויות' }) }]);
    if (route.path.includes(':occasion')) {
      const d = page.data as GPage & { occ: string };
      const os = [...byOcc(ctx).keys()];
      const i = os.indexOf(d.occ);
      const lk = (o: string | undefined) => (o ? { href: ctx.href('site:farbrengens', () => true, { occasion: occKey(ctx, o) }) as string, label: occLabel(ctx, o) } : null);
      const rs = byOcc(ctx).get(d.occ) ?? [];
      const note = `<p class="rcs-note">${ctx.b({ en: 'A farbrengen a year, its parts in order. Where the year is not known the parts of several farbrengens are listed together.', he: 'התוועדות לכל שנה, חלקיה לפי הסדר. כשהשנה אינה ידועה, חלקי כמה התוועדויות רשומים יחד.' })}</p>`;
      return `${pageHead(ctx, occLabel(ctx, d.occ), ctx.statsHtml(rs))}${back}${note}${gbody(ctx, d)}${sibs(ctx, lk(os[i - 1]), lk(os[i + 1]))}`;
    }
    if (route.path.includes(':year')) {
      const d = page.data as GPage & { y: string; flat: boolean };
      const ys = yearsOf(all);
      const i = ys.indexOf(d.y);
      const lk = (y: string | undefined) => (y ? { href: ctx.href('site:farbrengens', () => true, { year: y }) as string, label: yearHtml(ctx, yNum(y)) } : null);
      const rs = all.filter((r) => yearKey(yearOf(r)) === d.y);
      const yr = yNum(d.y);
      const ylink = yr !== null ? ctx.href('site:years', () => true, { year: d.y }) : null;
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rs))}${back}${linkLine(ctx, [{ href: ylink, label: ctx.b({ en: 'Everything he taught that year', he: 'כל מה שלימד באותה שנה' }) }])}${gbody(ctx, d, d.flat ? { x: occX(ctx) } : {})}${sibs(ctx, lk(ys[i - 1]), lk(ys[i + 1]))}`;
    }
    // The grid.
    const ys = yearsOf(all);
    const op = occRoute ? occPages(ctx, occRoute.path) : [];
    const head = `<tr><th scope="col">${ctx.b({ en: 'Occasion', he: 'מועד' })}</th>${ys.map((y) => {
      const h = ctx.href('site:farbrengens', () => true, { year: y });
      const t = yNum(y) === null ? '?' : ctx.b({ en: String(yNum(y)), he: hebYear(yNum(y) as number) });
      return `<th scope="col">${h ? `<a href="${esc(h)}">${t}</a>` : t}</th>`;
    }).join('')}</tr>`;
    const body = [...byOcc(ctx)].map(([o, rs]) => {
      const oh = ctx.href('site:farbrengens', () => true, { occasion: occKey(ctx, o) });
      const mine = op.filter((pg) => (pg.data as { occ: string }).occ === o);
      const cells = ys.map((y) => {
        const n = rs.filter((r) => yearKey(yearOf(r)) === y).length;
        if (!n) return '<td class="is-none"><span aria-label="0">·</span></td>';
        const at = groupPage(mine, secId('y-', y));
        return `<td class="is-some"><a href="${esc(`${ctx.base}${at ?? ''}#${secId('y-', y)}`)}">${num(n)}</a></td>`;
      }).join('');
      return `<tr><th scope="row">${oh ? `<a href="${esc(oh)}">${occLabel(ctx, o)}</a>` : occLabel(ctx, o)} <span class="ms-n">${num(rs.length)}</span></th>${cells}</tr>`;
    }).join('');
    const legend = `<p class="rcs-note">${ctx.b({ en: 'Each number is the recorded parts of his farbrengen on that occasion in that year (the year is the Hebrew year, from 5768 to 5782; “?”: not known). A farbrengen on two days (Yud-Beis and Yud-Gimmel Tammuz) is under the occasion its data names; one with no year is under each of its days.', he: 'כל מספר הוא חלקי ההתוועדות שלו במועד זה באותה שנה ("?": שנה לא ידועה). התוועדות ללא שנה רשומה תחת כל אחד מימיה.' })}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro(ctx, params(route))}<div class="rcs-gridwrap"><table class="rcs-grid rcs-fgrid"><thead>${head}</thead><tbody>${body}</tbody></table></div>${legend}`;
  },
};
export default farbrengens;
