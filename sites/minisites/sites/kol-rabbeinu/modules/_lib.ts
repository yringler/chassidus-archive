/**
 * kol-rabbeinu: shared helpers for the site's own modules (not a route module itself).
 *
 * Events. A farbrengen is the `speaker(87)` rows with `genre:farbrengen` that share a year and a
 * delivered day (kol-rabbeinu.md, "Data needs"). Key `<yyyy>-<MM-DD>`, the URL of /f/<key>/.
 * Parts are ordered by the HM class the most parts belong to (`units[].ord`), then part_no, then
 * ordinal. The other voice rows of the same year and day (sichos, maamarim, yechidus) are the
 * event's `extras`.
 *
 * `year` in the data is the year of the text or the event the row is about, not a recording
 * date; pages call it "year" and the about page says so.
 */
import { createHash } from 'node:crypto';
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { clock, hebNum, num } from '../../../framework/shared/format';
import { MONTH_ORDER } from '../../../framework/modules/util';

export const REBBE = 87;
/** The first year of the Rebbe's leadership; the grid and ribbon start here. */
const FIRST = 5711;
const DAY_RE = /^cal:\d\d-\d\d$/;
const MONTH_RE = /^cal:\d\d$/;

/** The Rebbe's own recordings (the site also carries the speaker-less story clips). */
export function voice(ctx: SiteCtx): RecordingDetail[] {
  return ctx.cache('kr:voice', () => ctx.rows.filter((r) => r.speaker_id === REBBE));
}

export function isFarbrengen(r: RecordingDetail): boolean {
  return r.genre.includes('genre:farbrengen');
}

/** Day sids (`cal:MM-DD`) of a row, any role. */
export function days(r: RecordingDetail): Sid[] {
  return r.cal.filter((s) => DAY_RE.test(s));
}

/** The delivered day: the first day sid in role delivered/both, else the only day sid, else null. */
export function deliveredDay(r: RecordingDetail): Sid | null {
  const ds = days(r);
  return ds.find((s) => r.cal_role[s] === 'delivered' || r.cal_role[s] === 'both') ?? (ds.length === 1 ? (ds[0] as Sid) : null);
}

/** Month `MM` of a row: of its delivered day, else of any day, else of a month sid; null if none. */
export function monthOf(r: RecordingDetail): string | null {
  const d = deliveredDay(r) ?? days(r)[0];
  if (d) return d.slice(4, 6);
  const m = r.cal.find((s) => MONTH_RE.test(s));
  return m ? m.slice(4) : null;
}

export function yearOf(r: RecordingDetail): number | null {
  const m = /^year:(\d+)$/.exec(r.year[0] ?? '');
  return m ? Number(m[1]) : null;
}

/** Hebrew year without thousands, in the usual spelling (תשד״מ, not תשמ״ד; Chabad's תנש״א). */
export function heYear(y: number): string {
  const special: Record<number, string> = { 744: 'תשד״מ', 751: 'תנש״א' };
  const s = special[y % 1000];
  if (s) return s;
  const h = hebNum(y % 1000);
  return h.length > 1 ? `${h.slice(0, -1)}״${h.slice(-1)}` : `${h}׳`;
}

/** The Hebrew year with the monospaced Latin year beside it, in both interface languages. */
export function yearHtml(y: number): string {
  return `<span class="kr-y"><span class="kr-yh" lang="he" dir="rtl">${heYear(y)}</span> <span class="date" dir="ltr">${y}</span></span>`;
}

/** "1 part" / "4 parts". */
export function partsHtml(n: number): string {
  return `${num(n)} ${n === 1 ? pair('part', 'חלק') : pair('parts', 'חלקים')}`;
}

export function durHtml(s: number): string {
  return s > 0 ? `<span class="dur" dir="ltr">${clock(s)}</span>` : '';
}

export function secs(rows: RecordingDetail[]): number {
  return rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
}

/** `cal:03-19` → its label pair [en, he] as plain text. */
export function dayText(ctx: SiteCtx, sid: Sid): [string, string] {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return [s.label_en ?? s.label_he ?? sid, s.label_he ?? s.label_en ?? sid];
  const mm = sid.slice(4, 6);
  const d = Number(sid.slice(7));
  const m = ctx.subject(`cal:${mm}`);
  return [`${d} ${m?.label_en ?? mm}`, `${hebNum(d)} ${m?.label_he ?? mm}`];
}

/** Bilingual chrome text from a pair, with the Hebrew in an RTL isolate. */
export function pair(en: string, he: string): string {
  return en === he ? `<span dir="auto">${esc(en)}</span>` : `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

/** Day sid → MM-DD (the URL key of a day page). */
export function dayKey(sid: Sid): string {
  return sid.slice(4);
}

/** Sort key of a day by Hebrew month order (Tishrei first, Adar I before Adar). */
export function dayOrder(sid: Sid): number {
  return MONTH_ORDER.indexOf(sid.slice(4, 6)) * 100 + Number(sid.slice(7));
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface Ev {
  key: string;
  year: number;
  cal: Sid;
  rows: RecordingDetail[];
  /** Other voice rows of the same year and delivered day. */
  extras: RecordingDetail[];
  /** HM category title of the event (the "by months" leaf, e.g. `יט כסלו תשל"ט`). */
  label: string | null;
  parsha: Sid[];
  /** Occasion day sids other than the delivered day. */
  occasions: Sid[];
  secs: number;
}

function order(rows: RecordingDetail[]): RecordingDetail[] {
  const freq = new Map<number, number>();
  for (const r of rows) for (const u of r.units) freq.set(u.uid, (freq.get(u.uid) ?? 0) + 1);
  const uid = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const ord = (r: RecordingDetail) => r.units.find((u) => u.uid === uid)?.ord ?? r.part_no ?? 100000 + r.o;
  return [...rows].sort((a, b) => ord(a) - ord(b) || a.o - b.o);
}

function eventLabel(ctx: SiteCtx, r: RecordingDetail): string | null {
  const paths = r.hm_paths.map((p) => p.map((id) => ctx.model.hmCats.get(id)?.title ?? ''));
  const byMonth = paths.find((p) => p.includes('לפי חדשים')) ?? paths[0];
  const t = byMonth?.[byMonth.length - 1];
  return t ? t.trim() : null;
}

/** Every farbrengen event, chronological (year, then Hebrew month order). */
export function events(ctx: SiteCtx): Ev[] {
  return ctx.cache('kr:events', () => {
    const by = new Map<string, Ev>();
    const extra = new Map<string, RecordingDetail[]>();
    for (const r of voice(ctx)) {
      const y = yearOf(r);
      const d = deliveredDay(r);
      if (y === null || d === null) continue;
      const key = `${y}-${dayKey(d)}`;
      if (!isFarbrengen(r)) {
        extra.set(key, [...(extra.get(key) ?? []), r]);
        continue;
      }
      let e = by.get(key);
      if (!e) {
        e = { key, year: y, cal: d, rows: [], extras: [], label: eventLabel(ctx, r), parsha: [], occasions: [], secs: 0 };
        by.set(key, e);
      }
      e.rows.push(r);
      for (const p of r.parsha) if (!e.parsha.includes(p)) e.parsha.push(p);
      for (const s of days(r)) if (s !== d && (r.cal_role[s] === 'occasion' || r.cal_role[s] === 'both') && !e.occasions.includes(s)) e.occasions.push(s);
    }
    const out = [...by.values()];
    for (const e of out) {
      e.rows = order(e.rows);
      e.extras = order(extra.get(e.key) ?? []);
      e.secs = secs(e.rows);
    }
    return out.sort((a, b) => a.year - b.year || dayOrder(a.cal) - dayOrder(b.cal));
  });
}

export function eventMap(ctx: SiteCtx): Map<string, Ev> {
  return ctx.cache('kr:eventmap', () => new Map(events(ctx).map((e) => [e.key, e])));
}

export function eventHref(ctx: SiteCtx, key: string): string | null {
  return ctx.href('site:event', () => true, { event: key });
}
export function dayHref(ctx: SiteCtx, sid: Sid): string | null {
  return ctx.href('site:day', () => true, { cal: dayKey(sid) });
}
/** Where a year's group sits on a (paged) day page: `${sid}|${year}` → site path. Filled by site:day's pages(). */
export function dayPageOf(ctx: SiteCtx): Map<string, string> {
  return ctx.cache('kr:daypageof', () => new Map<string, string>());
}
/** Link to one year's group on a day page (its page and anchor). */
export function dayYearHref(ctx: SiteCtx, sid: Sid, y: number): string | null {
  const p = dayPageOf(ctx).get(`${sid}|${y}`);
  if (p) return `${ctx.base}${p}#y${y}`;
  return dayHref(ctx, sid);
}
export function yearHref(ctx: SiteCtx, y: number): string | null {
  return ctx.href('site:year', () => true, { year: String(y) });
}

/** Selection rows per day sid (any role), memoised. */
export function rowsByDay(ctx: SiteCtx): Map<Sid, RecordingDetail[]> {
  return ctx.cache('kr:byday', () => {
    const m = new Map<Sid, RecordingDetail[]>();
    for (const r of ctx.rows) for (const s of days(r)) m.set(s, [...(m.get(s) ?? []), r]);
    return new Map([...m.entries()].sort((a, b) => dayOrder(a[0]) - dayOrder(b[0])));
  });
}

/** Years that have rows (any selection row), ascending. */
export function yearsWithRows(ctx: SiteCtx): number[] {
  return ctx.cache('kr:years', () => [...new Set(ctx.rows.map(yearOf).filter((y): y is number => y !== null))].sort((a, b) => a - b));
}

// ---------------------------------------------------------------------------
// Kinds of recording
// ---------------------------------------------------------------------------

const KINDS: [string, string, string][] = [
  ['genre:story', 'stories', 'סיפורים'],
  ['genre:yechidus', 'yechidus', 'יחידות'],
  ['genre:maamar', 'maamarim', 'מאמרים'],
  ['genre:sicha', 'sichos', 'שיחות'],
];

/** "3 sichos, 1 maamar": each row counted once, under its first kind. */
export function kindCounts(rows: RecordingDetail[]): string {
  const n = KINDS.map(() => 0);
  let other = 0;
  for (const r of rows) {
    const i = KINDS.findIndex(([g]) => r.genre.includes(g));
    if (i < 0) other++;
    else n[i] = (n[i] ?? 0) + 1;
  }
  const parts = KINDS.map(([, en, he], i) => (n[i] ? `${num(n[i] ?? 0)} ${pair(en, he)}` : '')).filter(Boolean);
  if (other) parts.push(`${num(other)} ${pair('other', 'אחר')}`);
  return parts.join(', ');
}

// ---------------------------------------------------------------------------
// Maamarim with classes (the bridge to /maamarim/)
// ---------------------------------------------------------------------------

/** `/maamarim/m/<sha256(piece_sid)[:10]>/` for a row whose piece has a class by another speaker, else null. */
export function classesHref(ctx: SiteCtx, r: RecordingDetail): { href: string; n: number; label: string } | null {
  if (!r.piece_sid || r.piece_sid.startsWith('piece:none:')) return null;
  const pc = ctx.model.pieces.get(r.piece_sid);
  if (!pc || !pc.speakers.some((s) => s !== REBBE)) return null;
  // The maamarim site's page key: the first 10 hex of sha256(piece_sid) (maamarim.md).
  const key = createHash('sha256').update(r.piece_sid).digest('hex').slice(0, 10);
  const others = pc.speakers.filter((x) => x !== REBBE).length;
  return { href: `/maamarim/m/${key}/`, n: others, label: pc.label_he ?? ctx.subject(r.piece_sid)?.label_he ?? r.title };
}

export function bridgeHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const r of rows) {
    const c = classesHref(ctx, r);
    if (!c || seen.has(c.href)) continue;
    seen.add(c.href);
    items.push(`<li><a href="${esc(c.href)}"><span dir="auto">${esc(c.label)}</span> · ${pair('Classes on the maamar', 'שיעורים על המאמר')} <span class="ms-n">${num(c.n)} ${pair(c.n === 1 ? 'teacher' : 'teachers', 'מגידי שיעור')}</span></a></li>`);
  }
  return items.length ? `<aside class="kr-bridge"><ul>${items.join('')}</ul></aside>` : '';
}

// ---------------------------------------------------------------------------
// The grid: years × months, shaded by hours
// ---------------------------------------------------------------------------


/**
 * Years across, the thirteen months down (Tishrei … Elul, Adar I before Adar), one shaded
 * cell per (year, month) with rows. Rows before 5711 share one "earlier" column; rows with no
 * year or no month are counted in a last column / row, so the grid's total is the site total.
 */
export function heatmap(ctx: SiteCtx): string {
  const rows = ctx.rows;
  const NOY = -1;
  const EARLY = 0;
  const NOM = 'x';
  const cell = new Map<string, { n: number; s: number }>();
  const col = (r: RecordingDetail) => {
    const y = yearOf(r);
    return y === null ? NOY : y < FIRST ? EARLY : y;
  };
  for (const r of rows) {
    const k = `${col(r)}|${monthOf(r) ?? NOM}`;
    const c = cell.get(k) ?? { n: 0, s: 0 };
    c.n++;
    c.s += r.duration_s ?? 0;
    cell.set(k, c);
  }
  const ys = yearsWithRows(ctx).filter((y) => y >= FIRST);
  const hasEarly = rows.some((r) => col(r) === EARLY);
  const hasNoY = rows.some((r) => col(r) === NOY);
  const cols: number[] = [...(hasEarly ? [EARLY] : []), ...ys, ...(hasNoY ? [NOY] : [])];
  const months = [...MONTH_ORDER, NOM].filter((m) => m !== NOM || rows.some((r) => monthOf(r) === null));
  const max = Math.max(1, ...[...cell.values()].map((c) => c.s));
  const level = (s: number) => (s <= 0 ? 1 : Math.min(4, Math.max(1, Math.ceil(4 * Math.sqrt(s / max)))));
  const colHead = (y: number) => {
    if (y === EARLY) return `<th scope="col" class="kr-hm-y kr-hm-xy">${pair('earlier', 'קודם')}</th>`;
    if (y === NOY) return `<th scope="col" class="kr-hm-y kr-hm-xy">${pair('no year', 'ללא שנה')}</th>`;
    const h = yearHref(ctx, y);
    const inner = `<span class="kr-hm-yh" lang="he" dir="rtl">${heYear(y)}</span><span class="kr-hm-yl" dir="ltr">${String(y).slice(2)}</span>`;
    return `<th scope="col" class="kr-hm-y">${h ? `<a href="${esc(h)}" title="${y}">${inner}</a>` : inner}</th>`;
  };
  const monthHead = (m: string) => {
    if (m === NOM) return `<th scope="row">${pair('no month', 'ללא חודש')}</th>`;
    const s = ctx.subject(`cal:${m}`);
    return `<th scope="row">${pair(s?.label_en ?? m, s?.label_he ?? m)}</th>`;
  };
  let total = 0;
  let totalS = 0;
  const body = months.map((m) => {
    const tds = cols.map((y) => {
      const c = cell.get(`${y}|${m}`);
      if (!c) return '<td></td>';
      total += c.n;
      totalS += c.s;
      const h = y > 0 ? yearHref(ctx, y) : null;
      const inner = `<span class="kr-hm-n">${c.n}</span>`;
      return `<td class="c${level(c.s)}">${h ? `<a href="${esc(`${h}#m-${m}`)}">${inner}</a>` : inner}</td>`;
    }).join('');
    return `<tr>${monthHead(m)}${tds}</tr>`;
  }).join('');
  const legend = `<p class="kr-hm-legend"><span>${pair('Shade: hours of audio', 'הגוון: שעות הקלטה')}</span> <span class="kr-hm-key" aria-hidden="true"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></span> <span>${pair('Number: recordings', 'המספר: הקלטות')}</span> · <span>${pair('Total', 'סה״כ')} <span class="date">${num(total)}</span> · <span class="dur">${num(Math.round(totalS / 3600))}</span> ${pair('h', 'שעות')}</span></p>`;
  const caption = `<caption>${pair('Recordings by year and month. The year is that of the farbrengen, text or event, as the source dates it.', 'ההקלטות לפי שנה וחודש. השנה היא שנת ההתוועדות, המאמר או המאורע, כפי שהמקור מתארך אותם.')}</caption>`;
  return `<figure class="kr-hm"><div class="kr-hm-scroll" tabindex="0"><table>${caption}<thead><tr><td></td>${cols.map(colHead).join('')}</tr></thead><tbody>${body}</tbody></table></div><figcaption>${legend}</figcaption></figure>`;
}

/**
 * Years as a ribbon of links with a bar of hours (the home page and /years/): 5711 on, then the
 * few earlier years (the year of the text, story or event) on a quiet line below.
 */
export function ribbon(ctx: SiteCtx): string {
  const by = new Map<number, number>();
  for (const r of ctx.rows) {
    const y = yearOf(r);
    if (y !== null) by.set(y, (by.get(y) ?? 0) + (r.duration_s ?? 0));
  }
  const max = Math.max(1, ...by.values());
  const all = [...by.entries()].sort((a, b) => a[0] - b[0]);
  const items = all.filter(([y]) => y >= FIRST).map(([y, s]) => {
    const h = yearHref(ctx, y);
    const inner = `${yearHtml(y)}<span class="kr-rb-bar" aria-hidden="true" style="--w:${Math.max(4, Math.round((s / max) * 100))}%"></span>`;
    return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
  });
  const early = all.filter(([y]) => y < FIRST).map(([y]) => {
    const h = yearHref(ctx, y);
    return h ? `<a href="${esc(h)}">${yearHtml(y)}</a>` : yearHtml(y);
  });
  const earlyHtml = early.length ? `<p class="kr-early">${pair('Earlier, by the year of the text, story or event:', 'קודם לכן, לפי שנת המאמר, הסיפור או המאורע:')} ${early.join(' ')}</p>` : '';
  return `<nav class="kr-ribbon" aria-label="Years" data-he-label="שנים"><ol>${items.join('')}</ol>${earlyHtml}</nav>`;
}

/** The thirteen months as a strip linking into the calendar page. */
export function monthStrip(ctx: SiteCtx): string {
  const cal = ctx.href('site:day');
  const counts = new Map<string, number>();
  for (const r of ctx.rows) {
    const m = monthOf(r);
    if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  const items = MONTH_ORDER.filter((m) => counts.has(m)).map((m) => {
    const s = ctx.subject(`cal:${m}`);
    const inner = `<span class="kr-ms-t">${pair(s?.label_en ?? m, s?.label_he ?? m)}</span><span class="ms-n">${num(counts.get(m) ?? 0)}</span>`;
    return `<li>${cal ? `<a href="${esc(`${cal}#m-${m}`)}">${inner}</a>` : inner}</li>`;
  });
  return `<nav class="kr-months" aria-label="Months" data-he-label="חודשים"><ol>${items.join('')}</ol></nav>`;
}
