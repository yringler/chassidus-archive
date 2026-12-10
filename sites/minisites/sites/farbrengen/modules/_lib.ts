/**
 * farbrengen: shared helpers for the site's own modules (not a route module itself).
 *
 * Events (farbrengen.md, "Data needs"). The framework's `ctx.events()` groups by the delivered
 * day and the first HM path's leaf, which drops the rows dated by month only (321 here) and
 * splits a speaker-less evening filed under two HM trees into two. This site groups instead by
 *   (speaker, or for a speaker-less row the set of its HM leaf categories) × (its whole `cal`
 *   set: days, months, named days) × year,
 * which is the spec's "distinct (speaker, date, year)" count and keeps every row in an event.
 * The event's name is the HM category title (the "התוועדות חסידים" tree first).
 * Parts are ordered by the HM class most parts belong to (`units[].ord`), then part_no, then
 * ordinal.
 *
 * Dates and years. Almost every row's day is its *occasion* (cal_role "occasion"): the
 * farbrengen is for Yud-Tes Kislev, not necessarily held on it. `year` is the year the source
 * files the farbrengen under, not a recording date. Pages say "for" a date and "year (as the
 * source gives it)".
 */
import type { RecordingDetail, Sid } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { clock, hebNum, hours, num } from '../../../framework/shared/format';
import { MONTH_ORDER } from '../../../framework/modules/util';

const DAY_RE = /^cal:\d\d-\d\d$/;
const MONTH_RE = /^cal:\d\d$/;
/** "Sit down": a complete farbrengen of at least this long. */
export const SIT_MIN_S = 3600;

export type Row = RecordingDetail;

export function days(r: Row): Sid[] {
  return r.cal.filter((s) => DAY_RE.test(s));
}

export function yearOf(r: Row): number | null {
  const m = /^year:(\d+)$/.exec(r.year[0] ?? '');
  return m ? Number(m[1]) : null;
}

/** Hebrew year without thousands, in the usual spelling (תשד״מ, תנש״א). */
export function heYear(y: number): string {
  const special: Record<number, string> = { 744: 'תשד״מ', 751: 'תנש״א' };
  const s = special[y % 1000];
  if (s) return s;
  const h = hebNum(y % 1000);
  return h.length > 1 ? `${h.slice(0, -1)}״${h.slice(-1)}` : `${h}׳`;
}

/** Bilingual chrome text from a pair, the Hebrew in an RTL isolate. */
export function pair(en: string, he: string): string {
  return en === he ? `<span dir="auto">${esc(en)}</span>` : `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

/** The year as a quiet label: Hebrew letters with the number beside them. */
export function yearHtml(y: number | null): string {
  if (y === null) return `<span class="fb-y fb-noy">${pair('no year given', 'ללא שנה')}</span>`;
  return `<span class="fb-y"><span class="fb-yh" lang="he" dir="rtl">${heYear(y)}</span> <span class="fb-yn" dir="ltr">${y}</span></span>`;
}

export function durHtml(s: number): string {
  return s > 0 ? `<span class="fb-dur" dir="ltr">${clock(s)}</span>` : '';
}

export function partsHtml(n: number): string {
  return `${num(n)} ${n === 1 ? pair('part', 'חלק') : pair('parts', 'חלקים')}`;
}

/** "12 recordings · 8.5 hours [· 3 speakers]" (the framework's Hebrew word is "classes"). */
export function recStats(rows: Row[], withSpeakers = false): string {
  const h = hours(secs(rows));
  const sp = new Set(rows.map((r) => r.speaker_id).filter((x) => x !== null)).size;
  const parts = [`${num(rows.length)} ${recWord(rows.length)}`];
  if (h > 0) parts.push(`${num(h)} ${pair('hours', 'שעות')}`);
  if (withSpeakers && sp) parts.push(`${num(sp)} ${sp === 1 ? pair('speaker', 'מתוועד') : pair('speakers', 'מתוועדים')}`);
  return `<span class="ms-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
}

export function recWord(n: number): string {
  return n === 1 ? pair('recording', 'הקלטה') : pair('recordings', 'הקלטות');
}

export function secs(rows: Row[]): number {
  return rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
}

/** Sort key of a cal sid by Hebrew month order (Tishrei first; months before their days). */
export function calOrder(sid: Sid): number {
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return 1e6;
  return MONTH_ORDER.indexOf(m[1] as string) * 100 + (m[2] ? Number(m[2]) : 0);
}

/** `cal:03-19` → `03-19`, the URL key of a day page. */
export function dayKey(sid: Sid): string {
  return sid.slice(4);
}

/** Label of any cal sid (a day, a month, a named day) as bilingual HTML. */
export function calHtml(ctx: SiteCtx, sid: Sid): string {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return ctx.subjectHtml(sid);
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return `<span dir="auto">${esc(sid)}</span>`;
  const mon = ctx.subject(`cal:${m[1]}`);
  const me = mon?.label_en ?? m[1] as string;
  const mh = mon?.label_he ?? m[1] as string;
  return m[2] ? pair(`${Number(m[2])} ${me}`, `${hebNum(Number(m[2]))} ${mh}`) : pair(me, mh);
}

/** Plain-text label pair of a cal sid, for page titles. */
export function calText(ctx: SiteCtx, sid: Sid): [string, string] {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return [s.label_en ?? s.label_he ?? sid, s.label_he ?? s.label_en ?? sid];
  const m = /^cal:(\d\d)(?:-(\d\d))?$/.exec(sid);
  if (!m) return [sid, sid];
  const mon = ctx.subject(`cal:${m[1]}`);
  const me = mon?.label_en ?? m[1] as string;
  const mh = mon?.label_he ?? m[1] as string;
  return m[2] ? [`${Number(m[2])} ${me}`, `${hebNum(Number(m[2]))} ${mh}`] : [me, mh];
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export interface Ev {
  /** URL key: `<yyyy|0>-<MM-DD|MM|x>-<speaker id|c<min leaf>|n>`, `-2`… on a clash. */
  key: string;
  speaker: number | null;
  year: number | null;
  /** The event's cal sids: days first (month order), then months, then named days. */
  cal: Sid[];
  /** Its day sids (the day pages it is listed on). */
  days: Sid[];
  /** The month when the source gives no day. */
  month: string | null;
  label: string | null;
  rows: Row[];
  secs: number;
}

function leaves(r: Row): number[] {
  return [...new Set(r.hm_paths.map((p) => p[p.length - 1]).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
}

/** The HM category name of a row: its "התוועדות חסידים" path first; a bare month leaf gets its parent. */
function catLabel(ctx: SiteCtx, r: Row): string | null {
  const paths = r.hm_paths.map((p) => p.map((id) => ctx.model.hmCats.get(id)?.title?.trim() ?? ''));
  const p = paths.find((x) => x.includes('התוועדות חסידים')) ?? paths[0];
  if (!p || !p.length) return null;
  const leaf = p[p.length - 1] as string;
  const parent = p.length > 1 ? (p[p.length - 2] as string) : '';
  const months = new Set(MONTH_ORDER.map((m) => ctx.subject(`cal:${m}`)?.label_he).filter(Boolean));
  if (months.has(leaf) && parent && parent !== 'נושאים') return `${parent} · ${leaf}`;
  const q = parent.split(' - ').slice(1).join(' - ').trim();
  if (q && !leaf.includes(q)) return `${leaf} · ${q}`;
  return leaf || null;
}

function order(rows: Row[]): Row[] {
  const freq = new Map<number, number>();
  for (const r of rows) for (const u of r.units) freq.set(u.uid, (freq.get(u.uid) ?? 0) + 1);
  const uid = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const ord = (r: Row) => r.units.find((u) => u.uid === uid)?.ord ?? r.part_no ?? 100000 + r.o;
  return [...rows].sort((a, b) => ord(a) - ord(b) || a.o - b.o);
}

/** Every event, chronological: year (no year last), then month order. */
export function events(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:events', () => {
    const by = new Map<string, Ev>();
    for (const r of ctx.rows) {
      const who = r.speaker_id !== null ? `s${r.speaker_id}` : `c${leaves(r).join('+')}`;
      const cal = [...r.cal].sort((a, b) => calOrder(a) - calOrder(b) || a.localeCompare(b));
      const y = yearOf(r);
      const g = `${who}|${cal.join(',')}|${y ?? ''}`;
      let e = by.get(g);
      if (!e) {
        const ds = cal.filter((s) => DAY_RE.test(s));
        const mo = ds.length ? null : (cal.find((s) => MONTH_RE.test(s))?.slice(4) ?? null);
        e = { key: g, speaker: r.speaker_id, year: y, cal, days: ds, month: mo, label: catLabel(ctx, r), rows: [], secs: 0 };
        by.set(g, e);
      }
      e.rows.push(r);
    }
    const out = [...by.values()];
    const used = new Map<string, number>();
    for (const e of out) {
      e.rows = order(e.rows);
      e.secs = secs(e.rows);
    }
    out.sort((a, b) => (a.year ?? 1e5) - (b.year ?? 1e5) || calOrder(a.cal[0] ?? '') - calOrder(b.cal[0] ?? '') || (a.speaker ?? 1e9) - (b.speaker ?? 1e9) || a.key.localeCompare(b.key));
    for (const e of out) {
      const when = e.days[0] ? dayKey(e.days[0]) : e.month ?? 'x';
      const who = e.speaker !== null ? String(e.speaker) : (() => { const l = leaves(e.rows[0] as Row)[0]; return l !== undefined ? `c${l}` : 'n'; })();
      const base = `${e.year ?? 0}-${when}-${who}`;
      const n = (used.get(base) ?? 0) + 1;
      used.set(base, n);
      e.key = n === 1 ? base : `${base}-${n}`;
    }
    return out;
  });
}

export function eventMap(ctx: SiteCtx): Map<string, Ev> {
  return ctx.cache('fb:eventmap', () => new Map(events(ctx).map((e) => [e.key, e])));
}

/** Events per day sid (an event with two days is on both). */
export function eventsByDay(ctx: SiteCtx): Map<Sid, Ev[]> {
  return ctx.cache('fb:byday', () => {
    const m = new Map<Sid, Ev[]>();
    for (const e of events(ctx)) for (const d of e.days) m.set(d, [...(m.get(d) ?? []), e]);
    return new Map([...m.entries()].sort((a, b) => calOrder(a[0]) - calOrder(b[0])));
  });
}

export function eventsBySpeaker(ctx: SiteCtx): Map<number | null, Ev[]> {
  return ctx.cache('fb:bysp', () => {
    const m = new Map<number | null, Ev[]>();
    for (const e of events(ctx)) m.set(e.speaker, [...(m.get(e.speaker) ?? []), e]);
    return m;
  });
}

export function eventsByYear(ctx: SiteCtx): Map<number | null, Ev[]> {
  return ctx.cache('fb:byyear', () => {
    const m = new Map<number | null, Ev[]>();
    for (const e of events(ctx)) m.set(e.year, [...(m.get(e.year) ?? []), e]);
    return new Map([...m.entries()].sort((a, b) => (a[0] ?? 1e5) - (b[0] ?? 1e5)));
  });
}

export function rowsOf(evs: Ev[]): Row[] {
  return evs.flatMap((e) => e.rows);
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export const NO_SPEAKER = 'none';
export const NO_YEAR = 'none';

export function eventHref(ctx: SiteCtx, key: string): string | null {
  return ctx.href('site:event', () => true, { event: key });
}
export function dayHref(ctx: SiteCtx, sid: Sid): string | null {
  return ctx.href('site:day', () => true, { cal: dayKey(sid) });
}
export function whoHref(ctx: SiteCtx, sp: number | null): string | null {
  return ctx.href('site:who', () => true, { speaker: sp === null ? NO_SPEAKER : String(sp) });
}
export function yearHref(ctx: SiteCtx, y: number | null): string | null {
  return ctx.href('site:year', () => true, { year: y === null ? NO_YEAR : String(y) });
}

/** Who spoke, or the honest "no speaker named" for the speaker-less rows. */
export function whoHtml(ctx: SiteCtx, sp: number | null): string {
  return sp === null ? pair('No speaker named', 'ללא שם המתוועד') : ctx.speakerHtml(sp);
}

/** The date of an event as its label: "for 19 Kislev", or the month when no day is given. */
export function whenHtml(ctx: SiteCtx, e: Ev, link = true): string {
  if (e.days.length) {
    return e.days.map((d) => {
      const h = link ? dayHref(ctx, d) : null;
      return h ? `<a href="${esc(h)}">${calHtml(ctx, d)}</a>` : calHtml(ctx, d);
    }).join(' · ');
  }
  if (e.month) return `${calHtml(ctx, `cal:${e.month}`)} <span class="fb-q">${pair('(month only)', '(החודש בלבד)')}</span>`;
  const named = e.cal.filter((s) => !MONTH_RE.test(s) && !DAY_RE.test(s));
  if (named.length) return named.map((s) => calHtml(ctx, s)).join(' · ');
  return pair('no date given', 'ללא תאריך');
}

const norm = (s: string) => s.replace(/[׳']/g, "'").replace(/[״"]/g, '"').replace(/\s+/g, ' ').trim();

/**
 * What the event's HM name says beyond its date and year: "מלוה מלכה" of "י״ט כסלו ה׳תש״פ ·
 * מלוה מלכה", nothing of "סוכות ה'תשפ"ז" on a Sukkos 5787 farbrengen. Null when nothing is left.
 */
export function labelRest(ctx: SiteCtx, e: Ev): string | null {
  if (!e.label) return null;
  // The year ("ה'תשפ"ב"), then each date label, matched with or without geresh/gershayim.
  let rest = norm(e.label).replace(/(^|\s)ה?'?ת[א-ת]*"[א-ת](?=\s|$)/g, ' ');
  // Longest labels first, so "יט כסלו" goes before the month "כסלו".
  const labels = e.cal.map((s) => ctx.subject(s)?.label_he).filter((x): x is string => !!x).sort((a, b) => b.length - a.length);
  for (const he of labels) {
    const chars = norm(he).replace(/['"]/g, '').split('');
    rest = rest.replace(new RegExp(chars.map((c) => `${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?`).join('')), ' ');
  }
  rest = rest.replace(/\s+/g, ' ').replace(/^[\s\-–·,]+|[\s\-–·,]+$/g, '').trim();
  return rest.replace(/['"\s]/g, '').length > 2 ? rest : null;
}

/**
 * One event as a row at the long table: who (or the event name), when, year, parts and length,
 * linking to its page. `show` picks the fields the surrounding page does not already say.
 */
export function eventRow(ctx: SiteCtx, e: Ev, show: { who?: boolean; when?: boolean; year?: boolean } = {}): string {
  const h = eventHref(ctx, e.key);
  const who = show.who !== false ? `<span class="fb-who">${whoHtml(ctx, e.speaker)}</span>` : '';
  const nm = e.speaker === null ? e.label : labelRest(ctx, e);
  const name = nm ? `<span class="fb-name" dir="auto">${esc(nm)}</span>` : '';
  const when = show.when ? `<span class="fb-when">${whenHtml(ctx, e, false)}</span>` : '';
  const year = show.year ? yearHtml(e.year) : '';
  const meta = `<span class="fb-meta">${partsHtml(e.rows.length)}${e.secs ? ` · ${durHtml(e.secs)}` : ''}</span>`;
  const main = `<span class="fb-main">${who}${name}${when}</span>`;
  const inner = `${year ? `<span class="fb-side">${year}</span>` : ''}${main}${meta}`;
  return `<li class="event-row">${h ? `<a href="${esc(h)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
}

export function eventList(ctx: SiteCtx, evs: Ev[], show: { who?: boolean; when?: boolean; year?: boolean } = {}): string {
  return evs.length ? `<ul class="fb-events">${evs.map((e) => eventRow(ctx, e, show)).join('')}</ul>` : '';
}

/** A stable pseudo-random number in [0, 1) from a string. */
export function rand(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

/** Complete farbrengens of an hour or more that can be played through. */
export function longEvents(ctx: SiteCtx): Ev[] {
  return ctx.cache('fb:long', () => events(ctx).filter((e) => e.secs >= SIT_MIN_S && e.speaker !== null && e.rows.every((r) => r.play || r.link)));
}

/** The parts of an event as a play-through list: "Part 4 of 15" and the time it starts at. */
export function partsList(ctx: SiteCtx, e: Ev): string {
  let at = 0;
  const starts = e.rows.map((r) => {
    const s = at;
    at += r.duration_s ?? 0;
    return s;
  });
  const n = e.rows.length;
  return ctx.list(e.rows, {
    toolbar: false,
    cls: 'ms-course fb-parts',
    x: (_r, i) => {
      if (n === 1) return null;
      const c = clock(starts[i] ?? 0);
      return [`Part ${i + 1} of ${n} · from ${c}`, `חלק ${i + 1} מתוך ${n} · מ-${c}`];
    },
  });
}

/** A playable evening: progress, the big "Play the whole evening" button and the parts. */
export function evening(ctx: SiteCtx, e: Ev, big = true, collapse = false): string {
  const playable = e.rows.some((r) => r.play);
  const progress = e.rows.length > 1 ? `<div class="ms-progress" data-ms-progress><progress max="${e.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${e.rows.length} ${ctx.t('heard')}</span></div>` : '';
  const play = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn${big ? ' ms-btn-big' : ''} ms-playall fb-playall" data-ms-playall>${pair('Play the whole evening', 'נגן את כל ההתוועדות')}</button></div>` : '';
  const list = partsList(ctx, e);
  const parts = collapse ? `<details class="fb-parts-d"><summary>${pair('The parts', 'החלקים')} <span class="ms-n">${e.rows.length}</span></summary>${list}</details>` : list;
  return `<div data-ms-queue data-ms-course>${progress}${play}${parts}</div>`;
}

/** The strip to the farbrengen niggunim in the niggunim collection. */
export function niggunimStrip(): string {
  return `<aside class="fb-niggunim"><a href="/niggunim/kind/farbrengen/"><span class="fb-n-t">${pair('Niggunim for a farbrengen', 'ניגוני התוועדות')}</span> <span class="fb-n-s">${pair('in the Niggunim collection', 'באוסף הניגונים')} →</span></a></aside>`;
}

/** The note on dates and years every list page carries once. */
export function datesNote(): string {
  return `<p class="fb-note">${pair(
    'Dates are the occasion a farbrengen was held for, and the year is the one the source files it under; neither is a recording date.',
    'התאריך הוא המועד שלכבודו נערכה ההתוועדות, והשנה היא זו שהמקור מתייק אותה תחתיה; אף אחד מהם אינו תאריך ההקלטה.',
  )}</p>`;
}
