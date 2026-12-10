/**
 * parsha: helpers shared by the site's modules (build time only).
 *
 * - The parsha order (chumash, then parsha `ord`) and each parsha's chumash.
 * - The weeks of the luach: every Shabbos with its diaspora and Israel reading
 *   (`parsha` / `parsha_il`, empty on a yom tov Shabbos), and the joined (double) readings.
 * - A parsha page's bands: the Rebbe's voice; maamarim grouped by `piece_sid`; sichos;
 *   short ideas; the remaining classes.
 * - Rows with a length mark (`data-len`) for the CSS-only length chips in theme.css.
 */
import type { Bilingual, RecordingDetail, Sid, Subject } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import type { DayCopy } from '../../../build/derive';
import { num } from '../../../framework/shared/format';
import { sortInClass, yearNum } from '../../../framework/modules/util';
import { hebYear } from '../../../framework/modules/course/index';

export const CHUMASHIM = ['bereishis', 'shemos', 'vayikra', 'bamidbar', 'devarim'] as const;
export type Chumash = (typeof CHUMASHIM)[number];

/** The Rebbe (speaker 87): his recordings open every parsha page. */
export const REBBE = 87;

export interface ParshaInfo { sid: Sid; key: string; chumash: Chumash; label: Bilingual; i: number }

/** All parshiyos in Torah order. */
export function parshiyos(ctx: SiteCtx): ParshaInfo[] {
  return ctx.cache('pl:parshiyos', () => {
    const subs = ctx.model.subjects.filter((s) => s.facet === 'parsha');
    const ch = (s: Subject): Chumash => {
      const p = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
      const c = (p?.sid ?? '').replace(/^chumash:/, '') as Chumash;
      if (!CHUMASHIM.includes(c)) throw new Error(`parsha: ${s.sid} has no chumash parent`);
      return c;
    };
    return subs
      .map((s) => ({ s, c: ch(s) }))
      .sort((a, b) => CHUMASHIM.indexOf(a.c) - CHUMASHIM.indexOf(b.c) || a.s.ord - b.s.ord)
      .map(({ s, c }, i) => ({ sid: s.sid, key: ctx.sectionKey(s.sid), chumash: c, label: { he: s.label_he ?? s.sid, en: s.label_en ?? s.label_he ?? s.sid }, i }));
  });
}

export function info(ctx: SiteCtx, sid: Sid): ParshaInfo {
  const p = parshiyos(ctx).find((x) => x.sid === sid);
  if (!p) throw new Error(`parsha: unknown parsha ${sid}`);
  return p;
}

/** URL key of a reading: one parsha (`vayakhel`) or a joined pair (`vayakhel-pekudei`). */
export function readingKey(ctx: SiteCtx, sids: Sid[]): string {
  return sids.map((s) => info(ctx, s).key).join('-');
}

export function readingLabel(ctx: SiteCtx, sids: Sid[]): Bilingual {
  const ps = sids.map((s) => info(ctx, s));
  return { he: ps.map((p) => p.label.he).join('–'), en: ps.map((p) => p.label.en).join('–') };
}

/** Canonical selection rows per parsha sid, in ordinal order. */
export function rowsOf(ctx: SiteCtx, sid: Sid): RecordingDetail[] {
  const m = ctx.cache('pl:rowsOf', () => {
    const out = new Map<Sid, RecordingDetail[]>();
    for (const r of ctx.rows) for (const p of r.parsha) out.set(p, [...(out.get(p) ?? []), r]);
    return out;
  });
  return m.get(sid) ?? [];
}

// --- weeks ---------------------------------------------------------------------

export interface Week {
  /** Shabbos, civil `YYYY-MM-DD`. */
  d: string;
  hd: Bilingual;
  hy: number;
  dia: Sid[];
  il: Sid[];
}

const isShabbos = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 6;

/** Every Shabbos in the collection's luach copy. */
export function weeks(ctx: SiteCtx): Week[] {
  return ctx.cache('pl:weeks', () => ctx.days.filter((x) => isShabbos(x.d)).map((x) => ({ d: x.d, hd: x.hd, hy: x.hy, dia: x.parsha, il: x.parsha_il })));
}

/** The joined readings (two parshiyos on one Shabbos) of either schedule, in Torah order. */
export function doubles(ctx: SiteCtx): Sid[][] {
  return ctx.cache('pl:doubles', () => {
    const seen = new Map<string, Sid[]>();
    for (const w of weeks(ctx)) for (const l of [w.dia, w.il]) if (l.length > 1) seen.set(l.join('|'), l);
    return [...seen.values()].sort((a, b) => info(ctx, a[0] as Sid).i - info(ctx, b[0] as Sid).i);
  });
}

/** Weeks whose diaspora or Israel reading includes one of `sids` (or, for a joined page, equals them). */
export function weeksOf(ctx: SiteCtx, sids: Sid[]): Week[] {
  const joined = sids.length > 1;
  const hit = (l: Sid[]) => (joined ? l.join('|') === sids.join('|') : l.includes(sids[0] as Sid));
  return weeks(ctx).filter((w) => hit(w.dia) || hit(w.il));
}

/** The Shabbos a luach day looks ahead to (itself on Shabbos), or null past the luach's end. */
export function shabbosOf(days: DayCopy[], i: number): DayCopy | null {
  for (let j = i; j < Math.min(days.length, i + 7); j++) if (isShabbos((days[j] as DayCopy).d)) return days[j] as DayCopy;
  return null;
}

export function civil(d: string): string {
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// --- links --------------------------------------------------------------------

export function readingHref(ctx: SiteCtx, sids: Sid[]): string {
  return `${ctx.base}/${readingKey(ctx, sids)}/`;
}

export function readingLink(ctx: SiteCtx, sids: Sid[], cls = ''): string {
  return `<a${cls ? ` class="${cls}"` : ''} href="${esc(readingHref(ctx, sids))}" data-ch="${info(ctx, sids[0] as Sid).chumash}">${ctx.b(readingLabel(ctx, sids))}</a>`;
}

export function chumashLabel(ctx: SiteCtx, c: Chumash): string {
  return ctx.subjectHtml(`chumash:${c}`);
}

// --- bands ---------------------------------------------------------------------

export type Band = 'rebbe' | 'maamarim' | 'sichos' | 'ideas' | 'more';
export const BANDS: Band[] = ['rebbe', 'maamarim', 'sichos', 'ideas', 'more'];
export const BAND_TITLE: Record<Band, Bilingual> = {
  rebbe: { en: "The Rebbe's voice", he: 'קול רבינו' },
  maamarim: { en: 'Maamarim', he: 'מאמרים' },
  sichos: { en: 'Sichos', he: 'שיחות' },
  ideas: { en: 'Short ideas', he: 'רעיונות קצרים' },
  more: { en: 'More classes on the parsha', he: 'עוד שיעורים על הפרשה' },
};
export const BAND_SUB: Partial<Record<Band, Bilingual>> = {
  rebbe: { en: 'Maamarim and sichos in the Rebbe’s own voice', he: 'מאמרים ושיחות בקולו של הרבי' },
  maamarim: { en: 'One block per maamar (ד"ה), with every teacher who taught it', he: 'כל מאמר (ד"ה) בגוש אחד, עם כל מגידי השיעור עליו' },
};

/** Work order inside the maamarim band (the spec's "By work" order). */
const WORK_ORDER = ['work:torah_or', 'work:likkutei_torah', 'work:sefer_hamaamarim_melukat', 'work:sefer_hamaamarim', 'work:hemshech_samach_vav', 'work:hemshech_ayin_beis'];
const workRank = (r: RecordingDetail) => {
  const i = r.work.map((w) => WORK_ORDER.indexOf(w)).filter((x) => x >= 0);
  return i.length ? Math.min(...i) : WORK_ORDER.length;
};

const realPiece = (r: RecordingDetail): string | null => (r.piece_sid && !r.piece_sid.startsWith('piece:none:') ? r.piece_sid : null);

export function bandOf(r: RecordingDetail): Band {
  if (r.speaker_id === REBBE) return 'rebbe';
  if (realPiece(r) || r.genre.includes('genre:maamar')) return 'maamarim';
  if (r.genre.some((g) => g === 'genre:sicha' || g === 'genre:farbrengen' || g === 'genre:story')) return 'sichos';
  if (r.genre.includes('genre:ideas')) return 'ideas';
  return 'more';
}

/** A maamar block: rows sharing a `piece_sid` (a maamar row with none is a block of its own). */
export interface Block { key: string; piece: string | null; rows: RecordingDetail[] }

export interface Group { p: number; band: Band; block: Block | null }

function speakerOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const n = new Map<number | null, number>();
  for (const r of rows) n.set(r.speaker_id, (n.get(r.speaker_id) ?? 0) + 1);
  return sortInClass(rows).sort((a, b) => (a.speaker_id === null ? 1 : 0) - (b.speaker_id === null ? 1 : 0) || (n.get(b.speaker_id) ?? 0) - (n.get(a.speaker_id) ?? 0) || (a.speaker_id ?? 0) - (b.speaker_id ?? 0));
}

/** The groups of one reading (one or two parshiyos), in page order. */
export function readingGroups(ctx: SiteCtx, sids: Sid[]): { group: Group; rows: RecordingDetail[] }[] {
  const out: { group: Group; rows: RecordingDetail[] }[] = [];
  const used = new Set<string>();
  sids.forEach((sid, p) => {
    // On a joined page a row tagged with both parshiyos is listed once, under the first.
    const rows = rowsOf(ctx, sid).filter((r) => !used.has(r.id));
    for (const r of rows) used.add(r.id);
    const by: Record<Band, RecordingDetail[]> = { rebbe: [], maamarim: [], sichos: [], ideas: [], more: [] };
    for (const r of rows) by[bandOf(r)].push(r);
    // The Rebbe: by year, then class order.
    by.rebbe = sortInClass(by.rebbe).sort((a, b) => (yearNum(a.year[0] ?? '') ?? 9999) - (yearNum(b.year[0] ?? '') ?? 9999));
    if (by.rebbe.length) out.push({ group: { p, band: 'rebbe', block: null }, rows: by.rebbe });
    // Maamarim: one block per piece, Torah Or and Likkutei Torah first, then the most taught.
    const blocks = new Map<string, Block>();
    for (const r of by.maamarim) {
      const pc = realPiece(r);
      const k = pc ?? `row:${r.id}`;
      const b = blocks.get(k) ?? { key: k, piece: pc, rows: [] };
      b.rows.push(r);
      blocks.set(k, b);
    }
    const sorted = [...blocks.values()].sort((a, b) => workRank(a.rows[0] as RecordingDetail) - workRank(b.rows[0] as RecordingDetail) || b.rows.length - a.rows.length || (a.rows[0] as RecordingDetail).o - (b.rows[0] as RecordingDetail).o);
    for (const b of sorted) out.push({ group: { p, band: 'maamarim', block: { ...b, rows: speakerOrder(b.rows) } }, rows: speakerOrder(b.rows) });
    for (const band of ['sichos', 'ideas', 'more'] as const) if (by[band].length) out.push({ group: { p, band, block: null }, rows: speakerOrder(by[band]) });
  });
  return out;
}

export function bandCounts(ctx: SiteCtx, sid: Sid): Record<Band, number> & { blocks: number } {
  const c = { rebbe: 0, maamarim: 0, sichos: 0, ideas: 0, more: 0, blocks: 0 };
  const pcs = new Set<string>();
  for (const r of rowsOf(ctx, sid)) {
    const b = bandOf(r);
    c[b]++;
    if (b === 'maamarim') pcs.add(realPiece(r) ?? r.id);
  }
  c.blocks = pcs.size;
  return c;
}

// --- rows -------------------------------------------------------------------------

/** Length marks for the chips: s = under 20 minutes, h = about an hour (40–90 min), c = part of a class. */
export function lenMarks(r: RecordingDetail): string {
  const m: string[] = [];
  const d = r.duration_s ?? 0;
  if (d > 0 && d < 1200) m.push('s');
  if (d >= 2400 && d <= 5400) m.push('h');
  if (r.units.length) m.push('c');
  return m.join(' ');
}

/** A row with its length marks. */
export function plRow(ctx: SiteCtx, r: RecordingDetail, x?: [string, string] | null): string {
  const html = ctx.row(r, x);
  return html.replace(/^<li /, `<li data-len="${lenMarks(r)}" `);
}

export function plList(ctx: SiteCtx, rows: RecordingDetail[], x?: (r: RecordingDetail) => [string, string] | null): string {
  if (!rows.length) return '';
  return `<div class="ms-listwrap"><ul class="ms-list" data-ms-list>${rows.map((r) => plRow(ctx, r, x ? x(r) : null)).join('')}</ul></div>`;
}

export const yearX = (r: RecordingDetail): [string, string] | null => {
  const y = yearNum(r.year[0] ?? '');
  return y ? [String(y), hebYear(y)] : null;
};

/** The length chips: radio buttons that theme.css reads with :has() (no script). */
export function lengthChips(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const n = { s: 0, h: 0, c: 0 };
  for (const r of rows) for (const k of lenMarks(r).split(' ')) if (k === 's' || k === 'h' || k === 'c') n[k]++;
  const opts: [string, Bilingual, number][] = [
    ['s', { en: 'Under 20 minutes', he: 'עד 20 דקות' }, n.s],
    ['h', { en: 'About an hour', he: 'כשעה' }, n.h],
    ['c', { en: 'Part of a series', he: 'חלק מסדרה' }, n.c],
  ];
  const shown = opts.filter((o) => o[2] > 0);
  if (!shown.length) return '';
  const opt = (v: string, label: string, count: number | null, checked = false) =>
    `<label class="pl-len-o"><input type="radio" name="pl-len" value="${v}"${checked ? ' checked' : ''}><span>${label}${count !== null ? ` <span class="ms-n">${num(count)}</span>` : ''}</span></label>`;
  return `<fieldset class="pl-len"><legend class="ms-chips-k">${ctx.b({ en: 'Length', he: 'אורך' })}</legend>${opt('', ctx.t('all'), null, true)}${shown.map((o) => opt(o[0], ctx.b(o[1]), o[2])).join('')}</fieldset>`;
}

export function pieceLabel(ctx: SiteCtx, sid: string): { he: string; owner: string; year: number | null; slug: string | null } {
  const pc = ctx.model.pieces.get(sid);
  const s = ctx.subject(sid);
  const owner = pc?.owner ? ctx.subjectHtml(pc.owner) : '';
  return { he: pc?.label_he ?? s?.label_he ?? sid, owner, year: pc?.year ?? null, slug: s?.slug ?? null };
}
