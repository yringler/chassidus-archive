/**
 * One page of the teacher's classes on a sefer (or a slice of them), grouped by one field, the
 * groups in the order the data gives them, each a collapsible group with its count, and an index
 * (or, for a hemshech, the strip of its maamarim) at the top. Every list here is under 400 rows,
 * so one page holds it (the route's `where` keeps it so; the build fails otherwise).
 *
 * Fields read, never a title: `piece_sid` (+ `pieces.json` year and label), `hemshech.maamar`
 * (+ `hemshechim.json` order), `units[].uid` / `ord` (+ `units.json` title), `parsha` (subject
 * order), `cal`, `l`.
 *
 * params:
 *   where?: expr
 *   by: "piece" | "hemshech" | "unit" | "parsha" | "cal" | "l"
 *     piece:    by maamar; groups by the maamar's year (`Piece.year`), then its parsha, then first class
 *     hemshech: by `hemshech.maamar`, in the hemshech's order (`hemshech: "samach-vav"`), with the
 *               strip of all its maamarim on top (his lit, linking to the group)
 *     unit:     by class: a row of a curriculum course under that course (in its order, linking its page), any other under
 *               its primary class (`UnitRef.primary`), in class order; largest first. A channel row in no class goes
 *               under its playlist (`ytchassidus.playlist`, two rows or more), in the playlist's order
 *     parsha:   by `parsha[0]` in Torah order (chumash, then parsha); `nest: "chumash"` puts the
 *               parshiyos under their chumash (the parsha subject's parent)
 *     cal:      by the row's most specific `cal` (a day, else an occasion, else a month), in the year's order
 *     l:        by language
 *   lists?: [{playlists: [n], title: {he,en}}]   (by unit) playlists that are one course, under one name
 *   work?: sid           the work this page is the sefer page of (the `site:index` board links here)
 *   others?: "/maamarim/m/:piece/"   (by piece) the sister site's page for a maamar other teachers taught
 *   hemshech?: "samach-vav"; others_hemshech?: "/hemshechim/samach-vav/m/:key/"   (by hemshech)
 *   intro?: {he,en}; note?: {he,en}   lines under the title (note: a data caveat)
 *   links?: [{href, label:{he,en}}]   site-relative links under the title
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Bilingual, type Hemshech, type RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { calOrder, dayHtml, hebYear, MONTH_ORDER, secId, sections, sortInClass, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseHref, courseOfRow, oneTeacher, othersHref, params, type Params } from './lib';

type By = 'piece' | 'hemshech' | 'unit' | 'parsha' | 'cal' | 'l';
const BYS: By[] = ['piece', 'hemshech', 'unit', 'parsha', 'cal', 'l'];
const OTHER = '\u0000other';

interface G { key: string; rank: number[]; label: string; rows: RecordingDetail[]; links?: string; anchor?: string }

function hemshechim(ctx: SiteCtx): Hemshech[] {
  return ctx.cache('rl:hemshechim', () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
  });
}

/** Torah order of a parsha sid: its chumash's order, then its own. */
function parshaRank(ctx: SiteCtx, sid: string): number {
  const s = ctx.subject(sid);
  if (!s) return 1e6;
  const parent = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  return (parent?.ord ?? 99) * 1000 + s.ord;
}

/** The row's most specific `cal` sid and its place in the year: a day, else an occasion, else a month. */
function calKey(ctx: SiteCtx, r: RecordingDetail): [string, number] | null {
  const day = r.cal.find((c) => /^cal:\d\d-\d\d$/.test(c));
  if (day) return [day, calOrder(day)];
  const named = r.cal.find((c) => !/^cal:\d\d$/.test(c));
  const month = r.cal.find((c) => /^cal:\d\d$/.test(c));
  // A named day (Parshas Zachor) sits after the days of the month the row also carries, if any.
  if (named) return [named, month ? MONTH_ORDER.indexOf(month.slice(4)) * 100 + 50 : 5000 + (ctx.subject(named)?.ord ?? 0)];
  if (month) return [month, MONTH_ORDER.indexOf(month.slice(4)) * 100];
  return null;
}

function groups(ctx: SiteCtx, p: Params, rows: RecordingDetail[], by: By): G[] {
  const m = new Map<string, G>();
  const add = (key: string, rank: number[], label: () => string, r: RecordingDetail) => {
    let g = m.get(key);
    if (!g) m.set(key, (g = { key, rank, label: label(), rows: [] }));
    g.rows.push(r);
  };
  const lists = (Array.isArray(p['lists']) ? p['lists'] : []) as { playlists: number[]; title: Bilingual }[];
  const other = () => ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' });
  if (by === 'hemshech') {
    const h = hemshechim(ctx).find((x) => x.key === p['hemshech']);
    if (!h) throw new Error(`site:grouped: hemshech ${String(p['hemshech'])} is not in hemshechim.json`);
    const at = new Map(h.maamarim.map((x, i) => [x.key, i]));
    for (const r of rows) {
      const m = r.hemshech?.hemshech === h.key ? r.hemshech.maamar : null;
      const i = m !== null ? at.get(m) : undefined;
      if (i === undefined) add(OTHER, [1e6], other, r);
      else {
        const x = h.maamarim[i];
        add(x?.key ?? String(i), [i], () => `<span class="rl-no">${num(i + 1)}</span> <span lang="he" dir="rtl">${esc(x?.he ?? '')}</span>${x?.when ? ` <span class="rl-when">${ctx.b(x.when)}</span>` : ''}`, r);
      }
    }
  }
  for (const r of by === 'hemshech' ? [] : rows) {
    if (by === 'piece') {
      const sid = r.piece_sid;
      if (!sid) { add(OTHER, [1e6], other, r); continue; }
      const pc = ctx.model.pieces.get(sid);
      const par = r.parsha[0];
      add(sid, [pc?.year ?? 1e5, par ? parshaRank(ctx, par) : 1e6, r.o], () => {
        const t = pc?.label_he ?? ctx.subject(sid)?.label_he ?? sid;
        const y = pc?.year && !pc.label_year ? ` <span class="rl-when" lang="he" dir="rtl">${hebYear(pc.year)}</span>` : '';
        const ps = par ? ` <span class="rl-when">${ctx.subjectHtml(par)}</span>` : '';
        return `<span dir="auto">${esc(t)}</span>${y}${ps}`;
      }, r);
    } else if (by === 'unit') {
      // A row of a curriculum course goes under that course; any other under its primary class (`UnitRef.primary`).
      const c = courseOfRow(ctx).get(r.id);
      if (c) { add(`c-${c.key}`, [0], () => c.short, r); continue; }
      const u = r.units.find((x) => x.primary) ?? r.units[0];
      if (!u) {
        const n = r.ytchassidus?.playlist ?? null;
        const list = lists.find((l) => n !== null && l.playlists.includes(n));
        const name = r.series_id ? ctx.model.series.get(r.series_id)?.name : null;
        if (list) add(`pl-${list.playlists[0]}`, [0], () => ctx.b(list.title), r);
        else if (n !== null && name && rows.filter((x) => x.ytchassidus?.playlist === n).length > 1) add(`pl-${n}`, [0], () => `<span dir="auto">${esc(name)}</span>`, r);
        else add(OTHER, [1e9], other, r);
        continue;
      }
      add(String(u.uid), [0], () => `<span dir="auto">${esc(ctx.model.units.get(u.uid)?.title ?? String(u.uid))}</span>`, r);
    } else if (by === 'parsha') {
      const par = r.parsha[0];
      if (!par) { add(OTHER, [1e9], other, r); continue; }
      add(par, [parshaRank(ctx, par)], () => ctx.subjectHtml(par), r);
    } else if (by === 'cal') {
      const k = calKey(ctx, r);
      if (!k) { add(OTHER, [1e9], other, r); continue; }
      add(k[0], [k[1]], () => (/^cal:\d\d-\d\d$/.test(k[0]) ? dayHtml(ctx, k[0]) : ctx.subjectHtml(k[0])), r);
    } else if (by === 'l') {
      add(r.l ?? '', [r.l === 'yi' ? 0 : r.l === 'en' ? 1 : 2], () => (r.l === 'yi' || r.l === 'en' || r.l === 'he' ? ctx.t(r.l) : other()), r);
    }
  }
  const out = [...m.values()];
  if (by === 'unit') for (const g of out) if (g.key !== OTHER) g.rank = [-g.rows.length, g.rows[0]?.o ?? 0];
  out.sort((a, b) => {
    for (let i = 0; i < Math.max(a.rank.length, b.rank.length); i++) {
      const d = (a.rank[i] ?? 0) - (b.rank[i] ?? 0);
      if (d) return d;
    }
    return a.key.localeCompare(b.key);
  });
  for (const g of out) {
    if (by === 'unit' && g.key.startsWith('c-')) {
      // A curriculum course: its rows in the course's order, and a link to its page.
      const c = g.rows[0] ? courseOfRow(ctx).get(g.rows[0].id) : undefined;
      const at = new Map((c?.rows ?? []).map((r, i) => [r.id, i]));
      g.rows.sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
      const h = c ? courseHref(ctx, c) : null;
      if (h) g.links = `<a class="rl-golink" href="${esc(h)}">${ctx.b({ en: `As a course, with progress (course ${c?.n})`, he: `כקורס, עם מעקב התקדמות (קורס ${c?.n})` })} <span class="ry-arr" aria-hidden="true">→</span></a>`;
    } else if (by === 'unit' && g.key.startsWith('pl-')) {
      g.rows.sort((a, b) => (b.ytchassidus?.playlist ?? 0) - (a.ytchassidus?.playlist ?? 0) || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o);
    } else if (by === 'unit' && g.key !== OTHER) {
      const uid = Number(g.key);
      const ord = (r: RecordingDetail) => r.units.find((u) => u.uid === uid)?.ord ?? 0;
      g.rows.sort((a, b) => ord(a) - ord(b) || a.o - b.o);
    } else g.rows = sortInClass(g.rows);
    if (by === 'piece' && g.key !== OTHER) {
      const h = othersHref(ctx, typeof p['others'] === 'string' ? p['others'] : null, g.key);
      const n = (ctx.model.pieces.get(g.key)?.speakers.length ?? 1) - 1;
      if (h) g.links = `<a class="rl-golink" href="${esc(h)}">${ctx.b({ en: `Every class on it, with ${n} other ${n === 1 ? 'teacher' : 'teachers'}`, he: `כל השיעורים עליו, עם עוד ${n} מגידי שיעור` })} <span class="ry-arr" aria-hidden="true">→</span></a>`;
    }
    if (by === 'hemshech' && g.key !== OTHER && typeof p['others_hemshech'] === 'string') {
      g.links = `<a class="rl-golink" href="${esc(p['others_hemshech'].replace(':key', encodeURIComponent(g.key)))}">${ctx.b({ en: 'This maamar with every teacher, in the Hemshechim collection', he: 'מאמר זה אצל כל מגידי השיעור, באוסף ההמשכים' })} <span class="ry-arr" aria-hidden="true">→</span></a>`;
    }
    g.anchor = secId('g-', g.key === OTHER ? 'other' : g.key);
  }
  return out;
}

/** The hemshech's strip: every maamar in order, his lit and linking to its group. */
function strip(ctx: SiteCtx, p: Params, gs: G[]): string {
  const h = hemshechim(ctx).find((x) => x.key === p['hemshech']);
  if (!h) return '';
  const have = new Map(gs.map((g) => [g.key, g]));
  const cells = h.maamarim.map((x, i) => {
    const g = have.get(x.key);
    const t = `<span class="rl-strip-n">${num(i + 1)}</span><span class="rl-strip-t" lang="he" dir="rtl">${esc(x.he)}</span>`;
    return g
      ? `<li class="on"><a href="#${esc(g.anchor ?? '')}" title="${esc(x.he)}">${t}<span class="rl-strip-c">${num(g.rows.length)}</span></a></li>`
      : `<li class="off"><span title="${esc(x.he)}">${t}<span class="ms-vh">${ctx.t('missing')}</span></span></li>`;
  }).join('');
  const lit = h.maamarim.filter((x) => have.has(x.key)).length;
  return `<figure class="rl-strip" data-sec-index><figcaption>${ctx.b({ en: `${lit} of the ${h.maamarim.length} maamarim of the hemshech, in order`, he: `${lit} מתוך ${h.maamarim.length} מאמרי ההמשך, לפי הסדר` })}</figcaption><ol>${cells}</ol></figure>`;
}

const grouped: ModuleDef = {
  name: 'site:grouped',
  pages(route, ctx) {
    const by = params(route)['by'] as By;
    if (!BYS.includes(by)) throw new Error(`site:grouped: params.by must be one of ${BYS.join(', ')}`);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const by = p['by'] as By;
    const rows = ctx.filter(ctx.rows, p['where']);
    const gs = groups(ctx, p, rows, by);
    const secs: Sec[] = gs.map((g) => {
      const s: Sec = { id: g.anchor ?? secId('g-', g.key), label: g.label, count: g.rows.length, hours: ctx.stats(g.rows).h, body: ctx.list(g.rows) };
      if (g.links) s.links = g.links;
      return s;
    });
    const sub = `${num(gs.filter((g) => g.key !== OTHER).length)} ${ctx.b(({ piece: { en: 'maamarim', he: 'מאמרים' }, hemshech: { en: 'maamarim', he: 'מאמרים' }, unit: { en: 'classes', he: 'שיעורים' }, parsha: { en: 'parshiyos', he: 'פרשיות' }, cal: { en: 'dates', he: 'תאריכים' }, l: { en: 'languages', he: 'שפות' } } as Record<By, Bilingual>)[by])} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(rows)}`;
    const intro = p['intro'] ? `<p class="ry-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const note = p['note'] ? `<p class="ms-note rl-caveat">${ctx.b(p['note'] as Bilingual)}</p>` : '';
    const links = (Array.isArray(p['links']) ? p['links'] : []) as { href: string; label: Bilingual }[];
    const line = links.length ? `<p class="ry-course-tags">${links.map((l) => `<a class="ry-back" href="${esc(ctx.base + l.href)}">${ctx.b(l.label)}</a>`).join(' ')}</p>` : '';
    const top = by === 'hemshech' ? strip(ctx, p, gs) : '';
    let body: string;
    if (by === 'parsha' && p['nest'] === 'chumash') {
      // The parshiyos under their chumash (the parsha subject's parent): five groups, each with its parshiyos.
      const books: { key: string; secs: Sec[]; rows: RecordingDetail[] }[] = [];
      gs.forEach((g, i) => {
        const sub = g.key === OTHER ? undefined : ctx.subject(g.key);
        const parent = sub && sub.parent !== null ? ctx.model.subjects[sub.parent] : undefined;
        const key = parent?.sid ?? OTHER;
        let b = books[books.length - 1];
        if (!b || b.key !== key) books.push((b = { key, secs: [], rows: [] }));
        b.secs.push({ ...(secs[i] as Sec), level: 3 });
        b.rows.push(...g.rows);
      });
      const outer: Sec[] = books.map((b) => ({
        id: secId('b-', b.key === OTHER ? 'other' : b.key.slice(b.key.indexOf(':') + 1)),
        label: b.key === OTHER ? ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' }) : ctx.subjectHtml(b.key),
        count: b.rows.length,
        hours: ctx.stats(b.rows).h,
        body: sections(ctx, b.secs, { index: 'none' }),
      }));
      body = sections(ctx, outer, { index: 'list', closed: true });
    } else body = sections(ctx, secs, { index: by === 'hemshech' ? 'none' : gs.length > 3 ? 'list' : 'none' });
    return oneTeacher(ctx, `${pageHead(ctx, ctx.b(page.title), sub)}${line}${intro}${note}${top}${body}`);
  },
};
export default grouped;
