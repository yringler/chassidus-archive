/**
 * moadim's group builders (not a route module): rows by teacher, by year and by maamar as
 * framework sections (DESIGN C2, C3, C5), shared by the occasion, month and Pirkei Avos pages.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { createHash } from 'node:crypto';
import { esc, type SiteCtx } from '../../../build/context';
import { bySpeaker, group, hebYear, INDEX_MIN, secAllButton, sectionIndex, sortInClass, whoTable, yearGrid, type Sec, type Teach } from '../../../framework/modules/util';
import { rowYear, t2 } from './lib';
import { mostlySingle } from '../../_lib/single';
import { tellerName } from '../../_lib/stories';

/**
 * A group opens on its own only up to this many rows: under a page head, a table and the
 * trail there is room for about ten compact rows inside two screens.
 */
export const OPEN_MAX = 10;

/** A row list in compact rows (DESIGN C9), whatever its length: lists here sit inside groups. */
export function rowList(ctx: SiteCtx, rows: RecordingDetail[], x?: XFn): string {
  return ctx.list(sortInClass(rows), { toolbar: false, cls: 'ms-list-c', ...(x ? { x } : {}) });
}

/** A subheading level inside a group. */
export type Hn = 'h3' | 'h4' | 'h5';

/** A row's extra label: its year. */
export type XFn = (r: RecordingDetail) => [string, string] | null;
/** The row's year (lib.rowYear: `class_date.taught_year`, else the `year` facet). */
export const yearX: XFn = (r) => {
  const y = rowYear(r);
  return y ? [String(y), hebYear(y)] : null;
};

export const yearHtml = (y: number): string => `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;

/** The page key of a maamar (as the maamarim site: first 10 hex digits of sha256(piece_sid)). */
export function pieceKey(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

/** ד"ה label of a maamar (with its year), or "Other maamarim" for rows with no named piece. */
export function pieceLabel(ctx: SiteCtx, sid: string): string {
  const p = sid ? ctx.model.pieces.get(sid) : undefined;
  if (!p) return t2('Other maamarim', 'מאמרים נוספים');
  return `<span dir="rtl" lang="he">ד"ה <bdi>${p.label_he ?? sid}</bdi></span>${p.year ? ` <span class="ms-q">${yearHtml(p.year)}</span>` : ''}`;
}

/**
 * Teachers as sections: one group per teacher with 2+ rows (`t-<sp>`), teachers with one row
 * together in "One recording each" (`t-one`), and the who-teaches table when there are 3+.
 */
export function teacherSecs(ctx: SiteCtx, rows: RecordingDetail[], o: { x?: XFn; level?: 2 | 3; prefix?: string; body?: (rs: RecordingDetail[]) => string } = {}): { table: string; secs: Sec[] } {
  const pre = o.prefix ?? 't-';
  const by = bySpeaker(rows);
  const many = by.filter(([, rs]) => rs.length > 1);
  const ones = by.filter(([, rs]) => rs.length === 1).flatMap(([, rs]) => rs);
  const list = (rs: RecordingDetail[]) => (o.body ? o.body(rs) : rowList(ctx, rs, o.x));
  const secs: Sec[] = many.map(([sp, rs]) => ({
    id: `${pre}${sp ?? 'x'}`, label: ctx.speakerHtml(sp), count: rs.length, hours: ctx.stats(rs).h, body: list(rs), sp, level: o.level ?? 2,
  }));
  if (ones.length) secs.push({ id: `${pre}one`, label: `${ctx.t('oneEach')} <span class="ms-q">(${ones.length})</span>`, count: ones.length, hours: ctx.stats(ones).h, body: list(ones), level: o.level ?? 2 });
  const teach: Teach[] = by.map(([sp, rs]) => ({
    sp, langs: [...new Set(rs.map((r) => r.l).filter((l): l is NonNullable<typeof l> => !!l))], classes: rs.length, hours: ctx.stats(rs).h, href: rs.length > 1 ? `#${pre}${sp ?? 'x'}` : `#${pre}one`,
  }));
  const table = by.length >= 3 && secs.length >= 3 ? whoTable(ctx, teach, ones.length >= 2 ? { singles: `#${pre}one` } : {}) : '';
  return { table, secs };
}

/** Rows by year (`y-<year>`, oldest first; unknown year last); the year is lib.rowYear. */
export function byYear(rows: RecordingDetail[]): [number, RecordingDetail[]][] {
  const m = new Map<number, RecordingDetail[]>();
  for (const r of rows) {
    const y = rowYear(r);
    m.set(y, [...(m.get(y) ?? []), r]);
  }
  return [...m.entries()].sort((a, b) => (a[0] || 1e9) - (b[0] || 1e9));
}

export const yearId = (y: number): string => (y ? `y-${y}` : 'y-x');
export const yearLabel = (y: number): string => (y ? yearHtml(y) : t2('Year unknown', 'שנה לא ידועה'));

/**
 * Years (DESIGN C5): the year grid on top when there are 12 or more, and the body by decade:
 * one group per decade (`y-5730s`), each year under its own heading (`y-<year>`) inside. Years
 * in `pages` have a page of their own: the grid links there and the body leaves them out. With
 * fewer than 12 years (no grid) each year is its own group.
 */
export function yearSecs(ctx: SiteCtx, rows: RecordingDetail[], o: { x?: XFn; level?: 2 | 3; pages?: Map<number, string>; body?: (rs: RecordingDetail[], y: number, h: Hn) => string; prefix?: string } = {}): { grid: string; secs: Sec[] } {
  const ys = byYear(rows);
  const known = ys.filter(([y]) => y);
  const lv = o.level ?? 2;
  // Two bands' years on one page need their own ids (`farbrengen-y-5770`): `prefix` goes before `y-`.
  const pre = o.prefix ?? '';
  const yid = (y: number) => pre + yearId(y);
  // Subheadings inside a year's list: one below the group's (year group) or below the year's heading (decade group).
  const list = (rs: RecordingDetail[], y = 0, deep = false) => (o.body ? o.body(rs, y, `h${lv + (deep ? 2 : 1)}` as Hn) : rowList(ctx, rs, o.x));
  if (known.length < 12) {
    const secs: Sec[] = ys.map(([y, rs]) => {
      const href = o.pages?.get(y);
      const base = { id: yid(y), label: yearLabel(y), count: rs.length, hours: ctx.stats(rs).h, level: lv };
      return href ? { ...base, href } : { ...base, body: list(rs, y) };
    });
    return { grid: '', secs };
  }
  const grid = yearGrid(ctx, new Map(known.map(([y, rs]) => [y, { n: rs.length, href: o.pages?.get(y) ?? `#${yid(y)}` }])));
  const dec = new Map<number, [number, RecordingDetail[]][]>();
  for (const [y, rs] of ys) {
    if (o.pages?.has(y)) continue;
    const d = y ? Math.floor(y / 10) * 10 : 0;
    dec.set(d, [...(dec.get(d) ?? []), [y, rs]]);
  }
  const h = lv === 2 ? 'h3' : 'h4';
  const secs: Sec[] = [...dec.entries()].sort((a, b) => (a[0] || 1e9) - (b[0] || 1e9)).map(([d, yl]) => {
    const rs = yl.flatMap(([, x]) => x);
    const label = d ? `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}</span>` : yearLabel(0);
    const body = d ? yl.map(([y, x]) => `<${h} class="ms-subhead" id="${yid(y)}">${yearLabel(y)} <span class="ms-n">${x.length}</span></${h}>${list(x, y, true)}`).join('') : list(rs);
    return { id: pre + (d ? `y-${d}s` : 'y-x'), label, count: rs.length, hours: ctx.stats(rs).h, level: lv, body };
  });
  return { grid, secs };
}

/**
 * Sections as closed groups (DESIGN C2): a group opens only when it is the only one and holds no
 * more than the trigger. Groups with a page of their own are link lines. `level` 3 for groups
 * nested in an outer group; at the top level a section index comes first over 8 groups, and an
 * "Expand all" bar when two or more groups are closed.
 */
export function secsHtml(ctx: SiteCtx, secs: Sec[], o: { level?: 2 | 3; index?: boolean; openMax?: number } = {}): string {
  const lv = o.level ?? 2;
  const inBody = secs.filter((s) => s.body);
  if (lv === 3 && inBody.length === 1 && secs.length === 1) {
    const s = inBody[0] as Sec;
    return `<h4 class="ms-subhead" id="${esc(s.id)}">${s.label} <span class="ms-n">${s.count}</span></h4>${s.body}`;
  }
  const open = inBody.length === 1 && (inBody[0] as Sec).count <= (o.openMax ?? OPEN_MAX);
  const body = secs
    .map((s) => s.body
      ? group(s.label, (s.links ? `<p class="ms-sec-links">${s.links}</p>` : '') + s.body, { id: s.id, count: s.count, ...(s.hours !== undefined ? { hours: s.hours } : {}), level: lv, open, ...(s.sp !== undefined ? { sp: s.sp, cls: 'ms-group-sp' } : {}) })
      : s.href ? `<p class="ms-sec-out"><a href="${esc(s.href)}" data-sec-out>${s.label}</a> <span class="ms-n" data-n="${s.count}">${s.count}${s.hours ? ` <span class="ms-sep" aria-hidden="true">·</span> ${s.hours} ${ctx.t('hours')}` : ''}</span></p>` : '')
    .join('');
  if (lv === 3) return body;
  const idx = o.index !== false && secs.length > INDEX_MIN ? sectionIndex(ctx, secs) : '';
  const bar = !idx && !open && inBody.length >= 2 ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '';
  return idx + bar + body;
}

/** True when every row of the sections is inside a closed group or on another page. */
export function allClosed(secs: Sec[], openMax = OPEN_MAX): boolean {
  const inBody = secs.filter((s) => s.body);
  return !(inBody.length === 1 && (inBody[0] as Sec).count <= openMax);
}

/**
 * Teachers on a page: with 3+ teachers the who-teaches table is the index and the rows sit in
 * one closed group, each teacher under his own heading (`t-<sp>`, which the table links); with
 * fewer, one group per teacher.
 */
export function teacherBlock(ctx: SiteCtx, rows: RecordingDetail[], o: { x?: XFn; level?: 2 | 3; title?: string; prefix?: string; body?: (rs: RecordingDetail[]) => string } = {}): string {
  const lv = o.level ?? 2;
  const pre = o.prefix ?? 't-';
  const { table, secs } = teacherSecs(ctx, rows, { ...(o.x ? { x: o.x } : {}), ...(o.body ? { body: o.body } : {}), level: lv, prefix: pre });
  if (!table) return secsHtml(ctx, secs, { level: lv });
  const h = lv === 2 ? 'h3' : 'h4';
  const inner = secs.map((s) => `<${h} class="ms-subhead" id="${esc(s.id)}">${s.label} <span class="ms-n">${s.count}</span></${h}>${s.body}`).join('');
  const title = o.title ?? `<span class="ui-en">All ${rows.length}, by teacher</span><span class="ui-he" lang="he" dir="rtl">כל ה־${rows.length}, לפי מגיד שיעור</span>`;
  return table + group(title, inner, { id: `${pre}all`, count: rows.length, hours: ctx.stats(rows).h, level: lv, open: rows.length <= OPEN_MAX });
}

/** A zichronos.app story (Rabbi Seligson's Zichronos of the Rebbe): `src`, a field. */
export const isZichronos = (r: RecordingDetail): boolean => r.src === 'zichronos';

/**
 * Rows by source: the archive's rows as `render` lays them out, then Rabbi Seligson's zichronos
 * stories under their own labelled subheading (`zrender`, default a plain list). Without zichronos
 * rows, just `render(rows)`.
 */
export function sourceSplit(ctx: SiteCtx, rows: RecordingDetail[], render: (rs: RecordingDetail[]) => string, o: { h?: 'h3' | 'h4'; zrender?: (rs: RecordingDetail[]) => string } = {}): string {
  const z = rows.filter(isZichronos);
  if (!z.length) return render(rows);
  const rest = rows.filter((r) => !isZichronos(r));
  const h = o.h ?? 'h4';
  const name = tellerName(ctx);
  const head = `<${h} class="ms-subhead mo-src"><span class="ui-en">Zichronos of the Rebbe · ${esc(name.en)}</span><span class="ui-he" lang="he" dir="rtl">זכרונות פון רבי׳ן · ${esc(name.he)}</span> <span class="ms-n">${z.length}</span></${h}>`;
  return `${rest.length ? render(rest) : ''}${head}${(o.zrender ?? ((rs) => rowList(ctx, rs)))(z)}`;
}

// ---------------------------------------------------------------------------
// Farbrengens by event, halachos by series
// ---------------------------------------------------------------------------

/**
 * The farbrengen a row is part of: `event.key` (chasidut.net's farbrengens, and the canonical rows
 * given a chasidut copy's event); else the framework's farbrengen event (`ctx.events`, the
 * farbrengen site's rule over speaker × `cal` set × `year`, with HM's leaf category for a row with
 * no speaker), which is how HM's farbrengens are grouped until they carry `event` (moadim.md data gap 3).
 */
export function eventKeyOf(ctx: SiteCtx, r: RecordingDetail): string {
  if (r.event?.key) return `e:${r.event.key}`;
  if (r.farbrengen?.key) return `c:${r.farbrengen.key}`; // a chazara: the farbrengen it reviews
  const idx = ctx.cache('mo:fev', () => {
    const m = new Map<string, string>();
    for (const e of ctx.events({ has: ['genre', 'genre:farbrengen'] })) for (const x of e.rows) m.set(x.id, `f:${e.key}`);
    return m;
  });
  return idx.get(r.id) ?? `r:${r.id}`;
}

/** A row's place in its farbrengen: `part_no`, then the ordinal. */
const partOrder = (a: RecordingDetail, b: RecordingDetail): number => (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || a.o - b.o;

/** Rows by farbrengen, each in part order; the farbrengens by their first day (`class_date.recorded_date`), then speaker. */
export function byEvent(ctx: SiteCtx, rows: RecordingDetail[]): RecordingDetail[][] {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const k = eventKeyOf(ctx, r);
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  }
  const day = (rs: RecordingDetail[]) => rs.map((r) => r.class_date?.recorded_date ?? r.farbrengen?.days[0]?.date ?? '').filter(Boolean).sort()[0] ?? '~';
  return [...m.values()].map((rs) => [...rs].sort(partOrder)).sort((a, b) => day(a).localeCompare(day(b)) || ((a[0] as RecordingDetail).speaker_id ?? 1e9) - ((b[0] as RecordingDetail).speaker_id ?? 1e9) || (a[0] as RecordingDetail).o - (b[0] as RecordingDetail).o);
}

/** A farbrengen's heading: its speaker, the day it was held (`class_date.recorded_date`) and HM's event label (`hm_event.label`); the count of parts follows it. */
function eventHead(ctx: SiteCtx, rs: RecordingDetail[]): string {
  const r = rs[0] as RecordingDetail;
  const d = rs.map((x) => x.class_date?.recorded_date ?? '').filter(Boolean).sort()[0];
  const date = d ? ` <span class="ms-q">${civilDay(d)}</span>` : '';
  const fb = r.farbrengen;
  if (fb?.key) return `${ctx.speakerHtml(r.speaker_id)} <span class="ms-q">${t2(fb.label, fb.label_he || fb.label)}</span>${fb.days[0] ? ` <span class="ms-q">${civilDay(fb.days[0].date)}</span>` : ''}`;
  const hm = r.hm_event?.label ? ` <span class="ms-q"><bdi lang="he" dir="rtl">${esc(r.hm_event.label)}</bdi></span>` : '';
  return `${ctx.speakerHtml(r.speaker_id)}${date}${hm}`;
}

function civilDay(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  return `<time datetime="${esc(iso)}"><span class="ui-en">${esc(d.toLocaleDateString('en-GB', o))}</span><span class="ui-he" lang="he" dir="rtl">${esc(d.toLocaleDateString('he-IL', o))}</span></time>`;
}

/**
 * Farbrengens as a list of events: each a subheading (speaker, day, parts) over its parts in
 * order, so a four-part farbrengen is one entry. `h` is the heading level inside a group.
 */
export function eventList(ctx: SiteCtx, rows: RecordingDetail[], h: Hn = 'h4'): string {
  return byEvent(ctx, rows).map((rs) => `<${h} class="ms-subhead mo-event">${eventHead(ctx, rs)} <span class="ms-n">${rs.length}</span></${h}>${ctx.list(rs, { toolbar: false, cls: 'ms-list-c' })}`).join('');
}

/**
 * Farbrengens as closed groups, one per event (`ev-<n>`), with an index over 8 (a year page).
 */
export function eventSecs(ctx: SiteCtx, rows: RecordingDetail[]): Sec[] {
  return byEvent(ctx, rows).map((rs, i): Sec => ({ id: `ev-${i + 1}`, label: eventHead(ctx, rs), count: rs.length, hours: ctx.stats(rs).h, body: ctx.list(rs, { toolbar: false, cls: 'ms-list-c' }), level: 2 }));
}

/**
 * A year whose farbrengens are mostly one recording each (`_lib/single`) as one list, not a column of one-row
 * groups: by speaker (most recordings first, no speaker last), a farbrengen of several parts kept together with
 * each part numbered. Null when the groups are worth having.
 */
export function eventFlat(ctx: SiteCtx, rows: RecordingDetail[]): string | null {
  const evs = byEvent(ctx, rows);
  if (!mostlySingle(evs.map((rs) => rs.length))) return null;
  const rank = new Map(bySpeaker(rows).map(([sp], i) => [sp, sp === null ? 1e6 : i]));
  const at = (rs: RecordingDetail[]) => rank.get((rs[0] as RecordingDetail).speaker_id) ?? 1e6;
  const flat = [...evs].sort((a, b) => at(a) - at(b));
  const part = new Map(flat.filter((rs) => rs.length > 1).flatMap((rs) => rs.map((r, i) => [r.id, [i + 1, rs.length] as const] as const)));
  return ctx.list(flat.flat(), {
    toolbar: false, cls: 'ms-list-c',
    x: (r) => { const p = part.get(r.id); return p ? [`Part ${p[0]} of ${p[1]}`, `חלק ${p[0]} מתוך ${p[1]}`] : null; },
  });
}

/** A series' own name: the last of its `label_parts` (`הלכות פסח` of `הלכה / הלכות פסח`), else `Series.name`. */
function seriesName(ctx: SiteCtx, id: string | null | undefined): string | null {
  const s = id ? ctx.model.series.get(id) : undefined;
  return s ? (s.label_parts[s.label_parts.length - 1] ?? s.name ?? null) : null;
}

/** Rows under series subheadings (`series_id` → `Series.label_parts`), the largest first; rows of no series last. */
export function seriesList(ctx: SiteCtx, rows: RecordingDetail[], h: Hn = 'h4'): string {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) {
    const k = r.series_id ?? '';
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  }
  if (m.size < 2) return rowList(ctx, rows);
  return [...m].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([k, rs]) => {
    const name = seriesName(ctx, k);
    const head = name ? `<bdi>${esc(name)}</bdi>` : t2('No series', 'ללא סדרה');
    return `<${h} class="ms-subhead">${head} <span class="ms-n">${rs.length}</span></${h}>${rowList(ctx, rs)}`;
  }).join('');
}

/** The series names of some rows, the largest first (for the `/halacha/` index). */
export function seriesNames(ctx: SiteCtx, rows: RecordingDetail[]): string[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const n = seriesName(ctx, r.series_id);
    if (n) m.set(n, (m.get(n) ?? 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}
