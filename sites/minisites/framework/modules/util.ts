/** Helpers shared by the page modules (build time). */
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import { COMPACT_ROWS, esc, type Crumb, type Link, type SiteCtx } from '../../build/context';
import { orderIn } from '../../build/derive';
import { hebNum, num } from '../shared/format';
import { STRINGS } from '../shared/i18n';

export type Params = Record<string, unknown>;

export function str(p: Params, k: string): string | undefined {
  const v = p[k];
  return typeof v === 'string' ? v : undefined;
}
export function numParam(p: Params, k: string, d: number): number {
  const v = p[k];
  return typeof v === 'number' && Number.isFinite(v) ? v : d;
}
export function bool(p: Params, k: string, d: boolean): boolean {
  const v = p[k];
  return typeof v === 'boolean' ? v : d;
}
export function need(p: Params, k: string, module: string): string {
  const v = str(p, k);
  if (!v) throw new Error(`module ${module}: params.${k} is required`);
  return v;
}

/** Subject and every descendant sid. */
export function subtree(ctx: SiteCtx, sid: string): Set<string> {
  return ctx.cache(`subtree:${sid}`, () => {
    const out = new Set<string>([sid]);
    const root = ctx.subject(sid);
    if (!root) return out;
    const stack = [root.i];
    while (stack.length) {
      for (const c of ctx.model.children.get(stack.pop() as number) ?? []) {
        out.add(c.sid);
        stack.push(c.i);
      }
    }
    return out;
  });
}

/** Rows tagged with the sid or any subject under it (in any list column it belongs to). */
export function rowsUnder(ctx: SiteCtx, rows: RecordingDetail[], sid: string): RecordingDetail[] {
  const set = subtree(ctx, sid);
  const col = sid.startsWith('sec:') ? 'section' : sid.startsWith('work:') ? 'work' : null;
  return rows.filter((r) => {
    if (col === 'section') return r.section.some((s) => set.has(s));
    if (col === 'work') return r.work.some((s) => set.has(s)) || r.section.some((s) => set.has(s));
    return r.f.some((i) => set.has(ctx.model.subjects[i]?.sid ?? ''));
  });
}

/**
 * Class order: two rows of one class by their unit ord; otherwise by series, then the row's place in its
 * series (`series_pos`, unified `placements.series_pos`: section in book order, then class, then part), then
 * part_no, then ordinal. Without `series_pos`, the parts of different classes of one series interleave
 * (every chapter's part 1, then every part 2).
 */
export function sortInClass(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => {
    const ua = a.units[0]?.uid ?? null;
    const ub = b.units[0]?.uid ?? null;
    if (ua !== null && ua === ub) return orderIn(a, ua) - orderIn(b, ub);
    return (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o;
  });
}

/**
 * A series' title from its fields: otzer, its work and language; HM, its `name`; a teacher folder,
 * its own folder name (`teacher.series`: these pages already sit under the teacher), else `name`.
 */
export function seriesTitle(ctx: SiteCtx, s: Series): string {
  if (s.teacher) return `<span dir="auto">${esc(s.teacher.series || s.name || s.label)}</span>`;
  if (s.src === 'otzer') {
    const w = s.work ? ctx.subjectHtml(s.work) : '';
    const lang = s.lang ? ctx.t(s.lang) : '';
    return `${w}${w && lang ? ' · ' : ''}${lang}`;
  }
  return `<span dir="auto">${esc(s.name || s.label)}</span>`;
}

/** Groups rows by speaker (most rows first; no speaker last). */
/** Rows per speaker: the Rebbe first (never ranked among the teachers), then most recordings first, no speaker last. */
export function bySpeaker(rows: RecordingDetail[]): [number | null, RecordingDetail[]][] {
  const m = new Map<number | null, RecordingDetail[]>();
  for (const r of rows) {
    const l = m.get(r.speaker_id) ?? [];
    l.push(r);
    m.set(r.speaker_id, l);
  }
  const rank = ([id, rs]: [number | null, RecordingDetail[]]) => (id === null ? 2 : rs[0]?.rebbe_speaks ? 0 : 1);
  return [...m.entries()].sort((a, b) => rank(a) - rank(b) || b[1].length - a[1].length || (a[0] ?? 0) - (b[0] ?? 0));
}

/** `bySpeaker` in two: the Rebbe's own rows, and the teachers (no speaker last). For lists that rank or count teachers. */
export function apart(rows: RecordingDetail[]): { rebbe: [number, RecordingDetail[]][]; teachers: [number | null, RecordingDetail[]][] } {
  const all = bySpeaker(rows);
  const his = (x: [number | null, RecordingDetail[]]): x is [number, RecordingDetail[]] => x[0] !== null && !!x[1][0]?.rebbe_speaks;
  return { rebbe: all.filter(his), teachers: all.filter((x) => !his(x)) };
}

/** The Rebbe's own recordings, on a card of their own above a page's teachers, with no heading (his name is one); '' when there are none. */
export function rebbeBlock(ctx: SiteCtx, rebbe: [number, RecordingDetail[]][], href: (id: number) => string | null): string {
  if (!rebbe.length) return '';
  const li = rebbe.map(([id, rs]) => {
    const h = href(id);
    const inner = `<span class="ms-person-n">${ctx.speakerHtml(id)}</span> <span class="ms-person-meta">${ctx.statsHtml(rs)}</span>`;
    return `<li class="ms-person">${h ? `<a href="${esc(h)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
  });
  return `<ul class="ms-people ms-rebbe">${li.join('')}</ul>`;
}

/** Who else is on a maamar besides the page's teacher: the Rebbe himself, named, and the number of other teachers. */
export function others(ctx: SiteCtx, speakers: readonly number[]): { rebbe: boolean; n: number; text: Bilingual; short: Bilingual } {
  const rebbe = speakers.some((x) => ctx.isRebbe(x));
  const n = speakers.filter((x) => !ctx.isRebbe(x)).length - 1;
  const t: Bilingual = { en: `${n} other ${n === 1 ? 'teacher' : 'teachers'}`, he: n === 1 ? 'עוד מגיד שיעור אחד' : `עוד ${n} מגידי שיעור` };
  const more: Bilingual = { en: `+${n}`, he: `+${n}` };
  if (!rebbe) return { rebbe, n, text: t, short: more };
  if (n < 1) return { rebbe, n, text: { en: 'the Rebbe himself', he: 'הרבי עצמו' }, short: { en: 'The Rebbe', he: 'הרבי' } };
  return { rebbe, n, text: { en: `the Rebbe himself, and ${t.en}`, he: `הרבי עצמו, ו${t.he}` }, short: { en: `The Rebbe, +${n}`, he: `הרבי, +${n}` } };
}

/** Plain-text name of a series (its id when the model has no such series). */
export function seriesName(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  if (!s) return id;
  return s.teacher?.series || s.name || s.label || id;
}

const NATURAL = new Intl.Collator(['he', 'en'], { numeric: true, sensitivity: 'base' });

/**
 * Series ids in natural order of their names ("Series # 2" before "Series # 10"), then by id:
 * a teacher's numbered series read in their own order, not by size.
 */
export function seriesOrder(ctx: SiteCtx): (a: string, b: string) => number {
  return (a, b) => NATURAL.compare(seriesName(ctx, a), seriesName(ctx, b)) || NATURAL.compare(a, b);
}

/**
 * Groups rows by series, no series last. With `ctx` the series are in natural order of their
 * names (seriesOrder); without it, most rows first.
 */
export function bySeries(rows: RecordingDetail[], ctx?: SiteCtx): [string | null, RecordingDetail[]][] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) {
    const l = m.get(r.series_id) ?? [];
    l.push(r);
    m.set(r.series_id, l);
  }
  const nat = ctx ? seriesOrder(ctx) : null;
  return [...m.entries()].sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0)
    || (nat && a[0] !== null && b[0] !== null ? nat(a[0], b[0]) : 0)
    || b[1].length - a[1].length);
}

/** "With AI notes 60": for a list where some classes have them and some do not, and enough do to be worth a choice. */
function notesChip(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const n = rows.filter((r) => ctx.model.notes.has(r.id)).length;
  return n < 10 || n === rows.length ? '' : `<button type="button" class="ms-chip" data-ms-with data-ai-part aria-pressed="false">${ctx.t('withNotes')} <span class="ms-n">${num(n)}</span></button>`;
}

/**
 * Language chips over the rows inside the page (`data-l`), only when there are two or more languages, and after them the
 * chip for those with AI notes, which goes together with any language (client/page.ts initFilters).
 */
export function langChips(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const c = new Map<string, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  const notes = notesChip(ctx, rows);
  if (c.size < 2) return notes && `<div class="ms-chips" role="group" data-ms-chips="l" data-ai-part>${notes}</div>`;
  const order = ['he', 'yi', 'en'] as const;
  const btns = order
    .filter((l) => c.has(l))
    .map((l) => `<button type="button" class="ms-chip" data-v="${l}" aria-pressed="false">${ctx.t(l)} <span class="ms-n">${num(c.get(l) ?? 0)}</span></button>`)
    .join('');
  return `<div class="ms-chips" role="group" data-ms-chips="l"><span class="ms-chips-k">${ctx.t('language')}</span><button type="button" class="ms-chip" data-v="" aria-pressed="true">${ctx.t('all')}</button>${btns}${notes}</div>`;
}

/** Speaker chips (`data-sp`) for a shelf, top `max` speakers. */
export function speakerChips(ctx: SiteCtx, rows: RecordingDetail[], max = 12): string {
  const groups = bySpeaker(rows).filter(([id]) => id !== null).slice(0, max);
  if (groups.length < 2) return '';
  const btns = groups.map(([id, rs]) => `<button type="button" class="ms-chip" data-v="${id}" aria-pressed="false">${ctx.speakerHtml(id)} <span class="ms-n">${num(rs.length)}</span></button>`).join('');
  return `<div class="ms-chips" role="group" data-ms-chips="sp"><span class="ms-chips-k">${ctx.t('teachers')}</span><button type="button" class="ms-chip" data-v="" aria-pressed="true">${ctx.t('all')}</button>${btns}</div>`;
}

/**
 * Duration chips (`data-ms-chips="d"`, client hook): buckets split at `mins` minutes (default
 * under 20 / 20–40 / 40–90 / over 90), only buckets that hold rows, only when two or more do.
 * Chip values are "lo-hi" in seconds; Play all skips the rows a chip hides.
 */
export function durChips(ctx: SiteCtx, rows: RecordingDetail[], mins: number[] = [20, 40, 90]): string {
  const cuts = [...mins].sort((a, b) => a - b);
  const edges = [0, ...cuts.map((m) => m * 60), Infinity];
  const buckets = edges.slice(0, -1).map((lo, i) => ({ lo, hi: edges[i + 1] as number, n: 0 }));
  for (const r of rows) {
    const d = r.duration_s ?? 0;
    if (d <= 0) continue;
    const b = buckets.find((x) => d >= x.lo && d < x.hi);
    if (b) b.n++;
  }
  const used = buckets.filter((b) => b.n > 0);
  if (used.length < 2) return '';
  const label = (b: { lo: number; hi: number }) => {
    const a = b.lo / 60;
    const z = b.hi / 60;
    const [k, va, vb] = b.lo === 0 ? (['durUnder', z, 0] as const) : b.hi === Infinity ? (['durOver', a, 0] as const) : (['durRange', a, z] as const);
    const f = (x: string) => x.replace('{a}', String(va)).replace('{b}', String(vb));
    return `<span class="ui-en">${f(STRINGS[k][0])}</span><span class="ui-he" lang="he" dir="rtl">${f(STRINGS[k][1])}</span>`;
  };
  const btns = used
    .map((b) => `<button type="button" class="ms-chip" data-v="${b.lo || ''}-${b.hi === Infinity ? '' : b.hi}" aria-pressed="false">${label(b)} <span class="ms-n">${num(b.n)}</span></button>`)
    .join('');
  return `<div class="ms-chips" role="group" data-ms-chips="d"><span class="ms-chips-k">${ctx.t('length')}</span><button type="button" class="ms-chip" data-v="" aria-pressed="true">${ctx.t('all')}</button>${btns}</div>`;
}

/**
 * The progress-file box (client hook `data-ms-io`): how many classes are marked heard in this
 * browser, a "save" button and a "load" file input. Any page may include it.
 */
export function progressIoHtml(ctx: SiteCtx): string {
  return `<section class="ms-io" data-ms-io><h2>${ctx.t('progressFile')}</h2><p>${ctx.t('progressFileText')}</p><p><span data-ms-io-n>0</span> ${ctx.t('heardHere')}</p><p class="ms-io-b"><button type="button" class="ms-btn" data-ms-export>${ctx.t('exportProgress')}</button> <label class="ms-btn ms-io-load">${ctx.t('importProgress')}<input type="file" accept="application/json,.json" data-ms-import class="ms-vh"></label></p><p class="ms-io-msg" data-ms-io-msg aria-live="polite"></p></section>`;
}

/** The large chapter mark: Hebrew letters under data-ui=he, digits otherwise. */
export function bigNumber(n: number | null, fallback: string): string {
  if (n === null) return `<span dir="auto">${esc(fallback)}</span>`;
  return `<span class="ui-en">${n}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(n)}</span>`;
}

/** Numeric tail of a sid (`sec:tanya/likkutei_amarim:27` → 27), else null. */
export function numericTail(sid: string): number | null {
  const t = sid.slice(sid.lastIndexOf(':') + 1);
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** Hebrew month order from Tishrei; Adar I (13) comes before Adar / Adar II (06). */
export const MONTH_ORDER = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12'];
const MONTH_FALLBACK: Record<string, [string, string]> = {
  '01': ['Tishrei', 'תשרי'], '02': ['Cheshvan', 'חשון'], '03': ['Kislev', 'כסלו'], '04': ['Teves', 'טבת'], '05': ['Shevat', 'שבט'],
  '13': ['Adar I', 'אדר א'], '06': ['Adar', 'אדר'], '07': ['Nissan', 'ניסן'], '08': ['Iyar', 'אייר'], '09': ['Sivan', 'סיון'],
  '10': ['Tamuz', 'תמוז'], '11': ['Av', 'אב'], '12': ['Elul', 'אלול'],
};
export function monthHtml(ctx: SiteCtx, mm: string): string {
  const s = ctx.subject(`cal:${mm}`);
  const f = MONTH_FALLBACK[mm] ?? [mm, mm];
  return `<span class="ui-en">${esc(s?.label_en ?? f[0])}</span><span class="ui-he" lang="he" dir="rtl">${esc(s?.label_he ?? f[1])}</span>`;
}
/** `cal:03-19` → sort key by Hebrew month order. */
export function calOrder(sid: string): number {
  const m = /^cal:(\d\d)-(\d\d)$/.exec(sid);
  if (!m) return 1e6;
  return MONTH_ORDER.indexOf(m[1] as string) * 100 + Number(m[2]);
}
/** Label of a day sid: the subject's, else built from the month names. */
export function dayHtml(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  if (s && (s.label_en || s.label_he)) return ctx.subjectHtml(sid);
  const m = /^cal:(\d\d)-(\d\d)$/.exec(sid);
  if (!m) return `<span dir="auto">${esc(sid)}</span>`;
  const f = MONTH_FALLBACK[m[1] as string] ?? ['', ''];
  const d = Number(m[2]);
  return `<span class="ui-en">${d} ${esc(f[0])}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(d)} ${esc(f[1])}</span>`;
}

/** 5752 → תשנ"ב (thousands dropped). */
export function hebYear(y: number): string {
  const s = hebNum(y % 1000);
  return s.length > 1 ? `${s.slice(0, -1)}״${s.slice(-1)}` : `${s}׳`;
}

/** A month's names (`03` → Kislev / כסלו): the subject's labels, else the built-in names. */
export function monthName(ctx: SiteCtx, mm: string): Bilingual {
  const s = ctx.subject(`cal:${mm}`);
  const f = MONTH_FALLBACK[mm] ?? [mm, mm];
  return { en: s?.label_en ?? f[0], he: s?.label_he ?? f[1] };
}

/** A day's names (`cal:03-19`): the subject's labels, else built from the month names. */
export function dayName(ctx: SiteCtx, sid: string): Bilingual {
  const s = ctx.subject(sid);
  const m = /^cal:(\d\d)-(\d\d)$/.exec(sid);
  const f = m ? (MONTH_FALLBACK[m[1] as string] ?? ['', '']) : ['', ''];
  const d = m ? Number(m[2]) : 0;
  const en = s?.label_en ?? (m ? `${d} ${f[0]}` : sid);
  const he = s?.label_he ?? (m ? `${hebNum(d)} ${f[1]}` : sid);
  return { en, he };
}

export function yearNum(sid: string): number | null {
  const m = /^year:(\d+)$/.exec(sid);
  return m ? Number(m[1]) : null;
}

export function partLabel(i: number): [string, string] {
  return [`${STRINGS.part[0]} ${i}`, `${STRINGS.part[1]} ${i}`];
}

// --- sections, indexes, grids, trails (DESIGN §2, C1–C9) ----------------------
//
// The markup contract the check and the client read: `[data-sec-index]` (+ `data-grid`),
// `details[data-sec][id]`, `[data-sec-all]`, `[data-sec-out]`, `nav[aria-label="Breadcrumb"]`,
// `rel="prev"` / `rel="next"`. Labels are HTML (bilingual spans); hrefs absolute (with ctx.base).

export type { Crumb, Link } from '../../build/context';

/** Compact rows visible before a page must collapse its groups (DESIGN thresholds). */
export const TRIGGER_ROWS = 20;
/** Groups with fewer rows close when rows and group chrome weigh more than this (px, about). */
export const TRIGGER_WEIGHT = 900;
/** The trigger's weight of `rows` rows in `groups` groups: compact rows (44 px) past COMPACT_ROWS, else 75 px; 100 px a group. */
export function rowsWeight(rows: number, groups: number, subheads = 0): number {
  return rows * (rows > COMPACT_ROWS ? 44 : 75) + groups * 100 + subheads * 40;
}
/** More groups than this get a section index (C1); up to 8 closed summaries are their own index. */
export const INDEX_MIN = 8;

/** A stable fragment id: `<prefix><key>` with the key folded to letters, digits and `-`. */
export function secId(prefix: string, key: string | number): string {
  const k = String(key).normalize('NFKC').toLowerCase().replace(/["'״׳.]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return `${prefix}${k || 'x'}`;
}

/** "12 · 4.5 h" for a summary or an index entry (count, then hours when given). */
function countHtml(ctx: SiteCtx, count?: number, hrs?: number): string {
  if (count === undefined) return '';
  const h = hrs !== undefined && hrs > 0 ? ` <span class="ms-sep" aria-hidden="true">·</span> ${num(hrs)} ${ctx.t('hours')}` : '';
  return ` <span class="ms-n" data-n="${count}">${num(count)}${h}</span>`;
}

export interface Sec {
  /** Fragment id (`g-…`, `t-<sp>`, `y-<year>`, `d-<mm>-<dd>`, `p-<from>`). */
  id: string;
  /** HTML label. */
  label: string;
  /** Rows the group holds (on this page) or, with href, on its own page. */
  count: number;
  hours?: number;
  /** The group has its own narrower page: the index links there and the body is not rendered. */
  href?: string;
  /** Inner HTML of the group (its list). */
  body?: string;
  /** HTML put first inside the group ("All 25 on their own page →" …). */
  links?: string;
  /** Heading level of the summary (default 2; 3 for nested groups). */
  level?: 2 | 3;
  /** Speaker of a teacher group: "my teacher" opens it (client). */
  sp?: number | null;
}

/** C1 alone: one entry per group, in order, with its count; out-links carry `data-sec-out`. */
export function sectionIndex(ctx: SiteCtx, secs: Sec[], o: { all?: boolean; id?: string } = {}): string {
  if (!secs.length) return '';
  const hid = o.id ?? 'secs-h';
  const items = secs
    .map((s) => s.href && !s.body
      ? `<li><a href="${esc(s.href)}" data-sec-out>${s.label}</a>${countHtml(ctx, s.count)}</li>`
      : `<li><a href="#${esc(s.id)}">${s.label}</a>${countHtml(ctx, s.count)}</li>`)
    .join('');
  const many = secs.length > 24 ? ' ms-secs-cols' : '';
  const all = o.all !== false && secs.some((s) => s.body) ? secAllButton(ctx) : '';
  return `<nav class="ms-secs${many}" data-sec-index aria-labelledby="${esc(hid)}"><h2 id="${esc(hid)}" class="ms-secs-h">${ctx.t('onThisPage')}</h2><ol>${items}</ol>${all}</nav>`;
}

/** The "Expand all" toggle (hidden until the client script runs). */
export function secAllButton(ctx: SiteCtx): string {
  return `<button type="button" class="ms-btn ms-sec-all" data-sec-all hidden><span class="ms-sec-all-o">${ctx.t('expandAll')}</span><span class="ms-sec-all-c">${ctx.t('collapseAll')}</span></button>`;
}

/**
 * C1 + C2: groups that start closed when the page triggers (more than TRIGGER_ROWS rows in 2+
 * groups), open otherwise; `o.open` ids start open; a single group is always open. The index
 * comes first when there are more than 8 groups (`index: 'list'` always, `'none'` never). A group
 * with `href` and no body is an index entry only (its own page holds it); without an index it is
 * a link line in the body.
 */
export function sections(ctx: SiteCtx, secs: Sec[], o: { index?: 'auto' | 'list' | 'none'; open?: string[]; closed?: boolean } = {}): string {
  const inBody = secs.filter((s) => s.body);
  const rows = inBody.reduce((a, s) => a + s.count, 0);
  // `closed: true` closes the groups below TRIGGER_ROWS too (a page whose other parts already fill it).
  // Fewer rows close too when their weight with group chrome passes the build's trigger (build/sections.ts).
  const closed = inBody.length >= 2 && (o.closed || rows > TRIGGER_ROWS || (rows > 4 && rowsWeight(rows, inBody.length) > TRIGGER_WEIGHT));
  const want = o.index ?? 'auto';
  const showIndex = want === 'list' || (want === 'auto' && secs.length > INDEX_MIN);
  const openSet = new Set(o.open ?? []);
  const body = secs
    .map((s) => {
      if (!s.body) {
        if (!s.href || showIndex) return '';
        return `<p class="ms-sec-out"><a href="${esc(s.href)}" data-sec-out>${s.label}</a>${countHtml(ctx, s.count, s.hours)}</p>`;
      }
      return group(s.label, (s.links ? `<p class="ms-sec-links">${s.links}</p>` : '') + s.body, {
        id: s.id, count: s.count, ...(s.hours !== undefined ? { hours: s.hours } : {}), level: s.level ?? 2,
        open: !closed || openSet.has(s.id) || inBody.length === 1, ...(s.sp !== undefined ? { sp: s.sp, cls: 'ms-group-sp' } : {}),
      });
    })
    .join('');
  const idx = showIndex ? sectionIndex(ctx, secs) : closed ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '';
  return idx + (closed && inBody.length >= 3 ? `<div class="ms-secs-grid">${body}</div>` : body);
}

/** Ordered lists longer than RUN_AT rows are shown in runs of RUN (closed groups with an index). */
export const RUN_AT = 24;
export const RUN = 20;
/**
 * An ordered list (a course, the parts of an evening) of more than RUN_AT items (`o.at`) as even
 * runs of at most RUN in closed groups (`p-<from>`, or `o.id` + from, labelled "from–to" by `label`,
 * default the place in the list), with the runs as an index when there are more than three;
 * `o.openFirst` opens the first run. `render` draws one run. Shorter lists: `render` of them all.
 * One Play all queue around it still plays every run in order.
 */
export function runSections<T>(ctx: SiteCtx, items: T[], render: (run: T[], from: number) => string, o: { label?: (x: T, i: number) => string; start?: number; id?: string; at?: number; openFirst?: boolean } = {}): string {
  if (items.length <= (o.at ?? RUN_AT)) return render(items, 0);
  const start = o.start ?? 0;
  const lab = o.label ?? ((_x: T, i: number) => String(start + i + 1));
  // Runs of at most RUN, evened out (22 items: 11 + 11, not 20 + 2).
  const size = Math.ceil(items.length / Math.max(2, Math.ceil(items.length / RUN)));
  const runs: Sec[] = [];
  for (let i = 0; i < items.length; i += size) {
    const rs = items.slice(i, i + size);
    runs.push({ id: `${o.id ?? 'p-'}${start + i + 1}`, label: `${lab(rs[0] as T, i)}–${lab(rs[rs.length - 1] as T, i + rs.length - 1)}`, count: rs.length, body: render(rs, i) });
  }
  // Two or three runs need no index of their own; more get one.
  return sections(ctx, runs, { index: runs.length > 3 ? 'list' : 'none', closed: true, ...(o.openFirst ? { open: [runs[0]?.id ?? ''] } : {}) });
}

/**
 * C2: `<details class="ms-group" data-sec>` with the heading inside the summary. `open`
 * unset leaves the choice to the build (closed when the page triggers, see build/sections.ts),
 * and so does `level` unset (h2 at the top, h3 nested); an id is derived from the title when absent.
 * Empty string when there is no body.
 */
export function group(title: string, body: string, opts: { open?: boolean; count?: number; hours?: number; id?: string; cls?: string; sp?: number | null; level?: 2 | 3 | 4 } = {}): string {
  if (!body) return '';
  const sp = opts.sp !== undefined && opts.sp !== null ? ` data-sp="${opts.sp}"` : '';
  const id = opts.id ? ` id="${esc(opts.id)}"` : '';
  const open = opts.open === undefined ? ' data-sec-auto open' : opts.open ? ' open' : '';
  const lv = opts.level ?? 2;
  const auto = opts.level === undefined ? ' data-lv' : '';
  return `<details class="ms-group${opts.cls ? ` ${opts.cls}` : ''}" data-sec${id}${sp}${open}><summary><h${lv} class="ms-group-t"${auto}>${title}</h${lv}>${countHtml(ctxless, opts.count, opts.hours)}</summary>${body}</details>`;
}
/** group() has no ctx: the hours word comes from the strings directly. */
const ctxless = { t: (k: keyof typeof STRINGS) => `<span class="ui-en">${STRINGS[k][0]}</span><span class="ui-he" lang="he" dir="rtl">${STRINGS[k][1]}</span>` } as unknown as SiteCtx;

/** C3: who teaches this. Sorted by classes; `singles` folds one-class teachers into one row linking there. */
export interface Teach { sp: number | null; langs: string[]; classes: number; series?: number; hours: number; href: string }
export function whoTable(ctx: SiteCtx, rows: Teach[], o: { singles?: string } = {}): string {
  if (!rows.length) return '';
  // The Rebbe's row is in a body of its own above the teachers, who are ranked without him.
  const his = rows.filter((r) => ctx.isRebbe(r.sp));
  let list = rows.filter((r) => !ctx.isRebbe(r.sp)).sort((a, b) => b.classes - a.classes || b.hours - a.hours);
  let single: Teach[] = [];
  if (o.singles) {
    single = list.filter((r) => r.classes === 1);
    if (single.length >= 2) list = list.filter((r) => r.classes > 1);
    else single = [];
  }
  const lang = (ls: string[]) => ls.map((l) => (l === 'he' || l === 'yi' || l === 'en' ? ctx.t(l) : esc(l))).join(', ');
  const line = (r: Teach): string => {
      const ser = r.series && r.series > 1 ? ` <span class="ms-q">${ctx.t('inSeries')} ${num(r.series)} ${ctx.t('seriesN')}</span>` : '';
      return `<tr${r.sp !== null ? ` data-sp="${r.sp}"` : ''}><th scope="row"><a href="${esc(r.href)}">${ctx.speakerHtml(r.sp)}</a></th><td class="ms-c-l">${lang(r.langs)}</td><td>${num(r.classes)}${ser}</td><td class="ms-c-h">${num(r.hours)}</td></tr>`;
  };
  const tr = list.map(line).join('');
  const top = his.length ? `<tbody class="ms-who-rebbe">${his.map(line).join('')}</tbody>` : '';
  const tail = single.length
    ? `<tr><th scope="row"><a href="${esc(o.singles as string)}">${ctx.t('oneEach')}</a> <span class="ms-q">(${num(single.length)})</span></th><td class="ms-c-l">${lang([...new Set(single.flatMap((r) => r.langs))])}</td><td>${num(single.length)}</td><td class="ms-c-h">${num(Math.round(single.reduce((a, r) => a + r.hours, 0) * 10) / 10)}</td></tr>`
    : '';
  return `<table class="ms-who" data-sec-index><caption>${ctx.t('whoTeaches')}</caption><thead><tr><th scope="col">${ctx.t('colTeacher')}</th><th scope="col" class="ms-c-l">${ctx.t('language')}</th><th scope="col">${ctx.t('colClasses')}</th><th scope="col" class="ms-c-h">${ctx.t('colHours')}</th></tr></thead>${top}${tr || tail ? `<tbody>${tr}${tail}</tbody>` : ''}</table>`;
}

/** C3 piece variant: maamarim with year, parts, hours and who taught each (with part counts). */
export interface PieceRow { label: string; href: string; year?: number; parts: number; hours: number; teachers: { sp: number | null; parts: number; href: string }[] }
export function pieceTable(ctx: SiteCtx, rows: PieceRow[]): string {
  if (!rows.length) return '';
  const tr = rows
    .map((r) => {
      const yr = r.year ? `<span class="ui-en">${r.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(r.year)}</span>` : '';
      const who = [...r.teachers].sort((a, b) => Number(ctx.isRebbe(b.sp)) - Number(ctx.isRebbe(a.sp)) || b.parts - a.parts)
        .map((t) => `<li${t.sp !== null ? ` data-sp="${t.sp}"` : ''}><a href="${esc(t.href)}">${ctx.speakerHtml(t.sp)}</a> <span class="ms-n">${num(t.parts)}</span></li>`).join('');
      return `<tr><th scope="row" dir="auto"><a href="${esc(r.href)}">${r.label}</a></th><td class="ms-c-y">${yr}</td><td>${num(r.parts)}</td><td class="ms-c-h">${num(r.hours)}</td><td><ul class="ms-who-t">${who}</ul></td></tr>`;
    })
    .join('');
  return `<table class="ms-who ms-pieces" data-sec-index><thead><tr><th scope="col">${ctx.t('colPiece')}</th><th scope="col" class="ms-c-y">${ctx.t('year')}</th><th scope="col">${ctx.t('colParts')}</th><th scope="col" class="ms-c-h">${ctx.t('colHours')}</th><th scope="col">${ctx.t('taughtBy')}</th></tr></thead><tbody>${tr}</tbody></table>`;
}

function dayNum(d: number): string {
  return `<span class="ui-en">${d}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(d)}</span>`;
}
function rec(n: number): [string, string] {
  return n === 1 ? ['1 recording', 'שיעור 1'] : [`${n} recordings`, `${n} שיעורים`];
}
function cells(ctx: SiteCtx, mm: string, get: (d: number) => { n: number; href: string } | undefined): string {
  const mn = monthName(ctx, mm);
  let out = '';
  for (let d = 1; d <= 30; d++) {
    const c = get(d);
    const dd = String(d).padStart(2, '0');
    if (c && c.n > 0) {
      const [e, h] = rec(c.n);
      out += `<li data-d="${mm}-${dd}"><a href="${esc(c.href)}" aria-label="${esc(`${d} ${mn.en}, ${e}`)}" data-he-label="${esc(`${hebNum(d)} ${mn.he}, ${h}`)}">${dayNum(d)}<span class="ms-n">${num(c.n)}</span></a></li>`;
    } else out += `<li data-d="${mm}-${dd}" class="ms-g0"><span>${dayNum(d)}</span></li>`;
  }
  return `<ol class="ms-grid-days">${out}</ol>`;
}

/** C4: one month as 30 cells in rows of 10; days with recordings link (to `#d-MM-DD` or their page). */
export function monthGrid(ctx: SiteCtx, mm: string, days: Map<number, { n: number; href: string }>): string {
  const mn = monthName(ctx, mm);
  return `<nav class="ms-grid" data-sec-index data-grid="month" aria-label="${esc(`${mn.en}, by day`)}" data-he-label="${esc(`${mn.he}, ${STRINGS.byDay[1]}`)}">${cells(ctx, mm, (d) => days.get(d))}</nav>`;
}

/** C4 year mode: every month (Tishrei first) with its 30 cells; keys "MM-DD"; month names link when `monthHref`. */
export function yearCalGrid(ctx: SiteCtx, days: Map<string, { n: number; href: string }>, monthHref?: (mm: string) => string): string {
  const months = MONTH_ORDER.filter((mm) => mm !== '13' || [...days.keys()].some((k) => k.startsWith('13-')));
  const lis = months
    .map((mm) => {
      const name = monthHtml(ctx, mm);
      const has = [...days.keys()].some((k) => k.startsWith(`${mm}-`));
      const head = monthHref && has ? `<a href="${esc(monthHref(mm))}">${name}</a>` : name;
      return `<li><span class="ms-grid-m">${head}</span>${cells(ctx, mm, (d) => days.get(`${mm}-${String(d).padStart(2, '0')}`))}</li>`;
    })
    .join('');
  return `<nav class="ms-grid ms-grid-y" data-sec-index data-grid="year" aria-label="By day" data-he-label="${STRINGS.byDay[1]}"><ol class="ms-grid-months">${lis}</ol></nav>`;
}

/** C5: decades with content as rows of 10 year cells (5739 / תשל"ט); `decadeHref` links the decade label. */
export function yearGrid(ctx: SiteCtx, years: Map<number, { n: number; href: string }>, decadeHref?: (d: number) => string): string {
  if (!years.size) return '';
  const decades = [...new Set([...years.keys()].map((y) => Math.floor(y / 10) * 10))].sort((a, b) => a - b);
  const yl = (y: number) => `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;
  const lis = decades
    .map((d) => {
      const label = `<span class="ui-en">${d}s</span><span class="ui-he" lang="he" dir="rtl">${hebYear(d)}</span>`;
      const head = decadeHref ? `<a href="${esc(decadeHref(d))}">${label}</a>` : label;
      let cs = '';
      for (let u = 0; u < 10; u++) {
        const y = d + u;
        const c = years.get(y);
        if (c && c.n > 0) {
          const [e, h] = rec(c.n);
          cs += `<li><a href="${esc(c.href)}" aria-label="${esc(`${y}, ${e}`)}" data-he-label="${esc(`${hebYear(y)}, ${h}`)}">${yl(y)}<span class="ms-n">${num(c.n)}</span></a></li>`;
        } else cs += `<li class="ms-g0"><span>${yl(y)}</span></li>`;
      }
      return `<li><span class="ms-grid-m">${head}</span><ol class="ms-grid-days">${cs}</ol></li>`;
    })
    .join('');
  return `<nav class="ms-grid ms-grid-ys" data-sec-index data-grid="years" aria-label="Years" data-he-label="${STRINGS.byYear[1]}"><ol class="ms-grid-months">${lis}</ol></nav>`;
}

/** C6: ranges of at most `size` parts, evened out, with their strip (an index) when there are 2 or more. */
export function partStrip(ctx: SiteCtx, n: number, size = 20): { strip: string; ranges: { id: string; from: number; to: number }[] } {
  const ranges: { id: string; from: number; to: number }[] = [];
  // Even ranges of at most `size` (21 parts: 11 + 10, not 20 + 1), as runSections.
  if (n > size) size = Math.ceil(n / Math.ceil(n / size));
  for (let f = 1; f <= n; f += size) ranges.push({ id: `p-${f}`, from: f, to: Math.min(n, f + size - 1) });
  if (ranges.length < 2) return { strip: '', ranges };
  const lis = ranges.map((r) => `<li><a href="#${r.id}">${num(r.from)}–${num(r.to)}</a></li>`).join('');
  return { strip: `<nav class="ms-strip" data-sec-index data-grid="parts" aria-label="${STRINGS.partsNav[0]}" data-he-label="${STRINGS.partsNav[1]}"><ol>${lis}</ol></nav>`, ranges };
}

/** C7: the breadcrumb. `trail` is every page above (site home first); `current` the HTML label of this one. */
export function crumbs(ctx: SiteCtx, trail: Crumb[], current: string): string {
  const lis = trail.map((c) => `<li><a href="${esc(c.href)}">${c.label}</a></li>`).join('');
  return `<nav class="ms-crumbs" aria-label="${STRINGS.breadcrumb[0]}" data-he-label="${STRINGS.breadcrumb[1]}"><ol>${lis}<li aria-current="page">${current}</li></ol></nav>`;
}

/**
 * C8: prev / next among siblings, written out; `at` = [position, of]; `strip` numbered squares
 * (up to 60, `current` marked); `all` a closed list of every sibling. `label` is plain text
 * (the nav's accessible name, e.g. "Chapters").
 */
export function siblings(ctx: SiteCtx, o: { label: string; prev?: Link | null; next?: Link | null; at?: [number, number]; strip?: (Link & { n: number; current?: boolean })[]; all?: Link[] }): string {
  const prev = o.prev ? `<a class="ms-sib-prev" rel="prev" href="${esc(o.prev.href)}"><span class="ms-pn-k">${ctx.t('prevItem')}</span> <span class="ms-pn-l">${o.prev.label}</span></a>` : '<span aria-hidden="true"></span>';
  const next = o.next ? `<a class="ms-sib-next" rel="next" href="${esc(o.next.href)}"><span class="ms-pn-k">${ctx.t('nextItem')}</span> <span class="ms-pn-l">${o.next.label}</span></a>` : '<span aria-hidden="true"></span>';
  const at = o.at ? `<span class="ms-sib-at">${num(o.at[0])} ${ctx.t('of')} ${num(o.at[1])}</span>` : '<span></span>';
  const strip = o.strip && o.strip.length > 1 && o.strip.length <= 60
    ? `<ol class="ms-sib-strip chips">${o.strip.map((s) => s.current ? `<li><a href="${esc(s.href)}" aria-current="page" title="${esc(stripTags(s.label))}">${num(s.n)}</a></li>` : `<li><a href="${esc(s.href)}" title="${esc(stripTags(s.label))}">${num(s.n)}</a></li>`).join('')}</ol>`
    : '';
  const all = o.all && o.all.length > 1 && !strip
    ? `<details class="ms-sib-all"><summary>${ctx.t('allOf')} ${num(o.all.length)}</summary><ul class="ms-index">${o.all.map((l) => `<li><a href="${esc(l.href)}">${l.label}</a></li>`).join('')}</ul></details>`
    : '';
  if (!o.prev && !o.next && !strip && !all) return '';
  return `<nav class="ms-sibs" aria-label="${esc(o.label)}"><div class="ms-sibs-pn">${prev}${at}${next}</div>${strip}${all}</nav>`;
}

/** C8 "Elsewhere": the same subject on other collections and the archive. Links only. */
export function related(ctx: SiteCtx, links: Link[]): string {
  if (!links.length) return '';
  return `<nav class="ms-related" aria-labelledby="rel-h"><h2 id="rel-h">${ctx.t('elsewhere')}</h2><ul>${links.map((l) => `<li><a href="${esc(l.href)}">${l.label}</a></li>`).join('')}</ul></nav>`;
}

function stripTags(h: string): string {
  // The English span only, for title attributes.
  const en = /<span class="ui-en">([^<]*)<\/span>/.exec(h);
  return (en ? en[1] as string : h.replace(/<[^>]+>/g, '')).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// --- paging ------------------------------------------------------------------
//
// Long lists are split into static pages, as in the archive: page 1 at the route's path,
// page n at `<path>page/<n>/` (no query strings). Every page carries prev / next links and a
// jump list of all pages. The owner's rule (AGENTS.md "Pagination and counts"): 200 rows a page
// and no list past 2 pages. A list of up to LIST_MAX (400) rows is shown in full on one or two
// pages; a longer one becomes an outline of narrower pages (./outline.ts).

/** Rows per page, every list (the owner's rule). */
export const PAGE_SIZE = 200;
/** The longest list shown in full (two pages); a longer one is outlined (./outline.ts). */
export const LIST_MAX = 2 * PAGE_SIZE;

export function pagePath(base: string, n: number): string {
  return n <= 1 ? base : `${base}page/${n}/`;
}

/** Title of page n (n ≥ 2 gets "· Page n"). */
export function pageTitle(t: Bilingual, n: number): Bilingual {
  return n <= 1 ? t : { en: `${t.en} · ${STRINGS.page[0]} ${n}`, he: `${t.he} · ${STRINGS.page[1]} ${n}` };
}

export interface Paging {
  /** Path of page 1 (site-relative). */
  base: string;
  page: number;
  pages: number;
  /** Optional HTML label per page for the jump list (e.g. the first group on it). */
  labels?: string[];
}

/** One group of rows, possibly split over pages (`cont` = continued from the previous page). */
export interface Chunk<G> { group: G; rows: RecordingDetail[]; cont: boolean; /** index of rows[0] in the group */ start: number }

/**
 * HTML bytes of the rows on one page at most (chrome, chips and pager come on top; the build
 * fails a page over 450 KB). 200 rows of about 1–2 KB fit, so the byte cap only splits pages of
 * unusually large rows.
 */
export const PAGE_BYTES = 420 * 1024;
/** Allowance for a group's heading and list wrapper. */
const GROUP_BYTES = 600;

/** A row's rendered size in bytes (memoised per site). */
export function rowBytes(ctx: SiteCtx): (r: RecordingDetail) => number {
  const m = ctx.cache('rowBytes', () => new Map<string, number>());
  return (r) => {
    let n = m.get(r.id);
    if (n === undefined) {
      n = Buffer.byteLength(ctx.row(r)) + 150; // + part / year label
      m.set(r.id, n);
    }
    return n;
  };
}

/**
 * Split groups of rows into pages of at most `size` rows and PAGE_BYTES of row HTML, in as few
 * pages as a greedy fill needs (so a list of at most 2 × size rows of ordinary size gets at most
 * two pages). A group longer than the room left is split (`cont`). A group that would start in
 * the last quarter of a page moves to the next page, but only when that costs no extra page. A paged list
 * with more than `PAGE_GROUPS` groups on a page spreads them evenly over its pages when that costs no extra
 * page (d1-13). `w` overrides the byte measure (tests).
 */
export function chunkGroups<G>(ctx: SiteCtx | null, groups: { group: G; rows: RecordingDetail[] }[], size: number, w: (r: RecordingDetail) => number = ctx ? rowBytes(ctx) : () => 0): Chunk<G>[][] {
  const gs = groups.filter((g) => g.rows.length);
  const fill = (budget: number | null, gcap: number | null = null): Chunk<G>[][] => {
    const pages: Chunk<G>[][] = [];
    let cur: Chunk<G>[] = [];
    let n = 0;
    let bytes = 0;
    let leftRows = gs.reduce((a, g) => a + g.rows.length, 0);
    const flush = () => {
      if (cur.length) pages.push(cur);
      cur = [];
      n = 0;
      bytes = 0;
    };
    for (const g of gs) {
      // Move the group to a fresh page when it would start in the page's last quarter and the
      // rest still fits in the pages the budget allows.
      if (budget !== null && n > 0 && n + g.rows.length > size && size - n < size / 4 && leftRows <= (budget - pages.length - 1) * size) flush();
      // At most `gcap` groups on a page (when asked): many small groups are a page of summaries.
      if (gcap !== null && cur.length >= gcap) flush();
      let i = 0;
      while (i < g.rows.length) {
        const start = i;
        bytes += GROUP_BYTES;
        while (i < g.rows.length && n < size && (n === 0 || bytes + w(g.rows[i] as RecordingDetail) <= PAGE_BYTES)) {
          bytes += w(g.rows[i] as RecordingDetail);
          n++;
          i++;
        }
        if (i > start) cur.push({ group: g.group, rows: g.rows.slice(start, i), cont: start > 0, start });
        if (i < g.rows.length) flush();
      }
      leftRows -= g.rows.length;
    }
    flush();
    return pages;
  };
  const tight = fill(null);
  if (!tight.length) return [[]];
  const moved = fill(tight.length);
  const best = moved.length <= tight.length ? moved : tight;
  // d1-13: a page with more than PAGE_GROUPS groups shares them with the other pages the list needs anyway,
  // as evenly as costs no extra page (Reb Yoel's Melukat volumes once their maamarim had pieces: 30 groups
  // and 197 rows on page 1, 5 groups and 19 rows on page 2).
  const most = Math.max(...best.map((pg) => pg.length));
  if (best.length > 1 && most > PAGE_GROUPS) {
    for (let cap = Math.ceil(gs.length / best.length); cap < most; cap++) {
      const capped = fill(best.length, cap);
      if (capped.length <= best.length) return capped;
    }
  }
  return best;
}

/** More groups than this on one page of a paged list and chunkGroups spreads them over its pages. */
export const PAGE_GROUPS = 24;

/** Prev / next and a jump list; '' for a single page. */
export function pagerHtml(ctx: SiteCtx, pg: Paging): string {
  if (pg.pages <= 1) return '';
  const href = (n: number) => esc(ctx.base + pagePath(pg.base, n));
  const prev = pg.page > 1 ? `<a class="ms-pg-prev" rel="prev" href="${href(pg.page - 1)}">${ctx.t('newer')}</a>` : '<span aria-hidden="true"></span>';
  const next = pg.page < pg.pages ? `<a class="ms-pg-next" rel="next" href="${href(pg.page + 1)}">${ctx.t('older')}</a>` : '<span aria-hidden="true"></span>';
  const items: string[] = [];
  for (let n = 1; n <= pg.pages; n++) {
    const l = pg.labels?.[n - 1];
    const label = l && l !== pg.labels?.[n - 2] ? ` <span class="ms-jump-l">${l}</span>` : '';
    items.push(n === pg.page ? `<li><span aria-current="page">${n}</span>${label}</li>` : `<li><a href="${href(n)}">${n}</a>${label}</li>`);
  }
  const at = `<span class="ms-pg-at">${ctx.t('page')} ${num(pg.page)} ${ctx.t('of')} ${num(pg.pages)}</span>`;
  return `<nav class="ms-pager" data-ms-pager aria-label="pages">${prev}${at}${next}<details class="ms-jump"><summary>${ctx.t('allPages')}</summary><ol class="ms-jump-list">${items.join('')}</ol></details></nav>`;
}

/** Index lists (pieces, values, albums): entries per page (an index entry is a short link). */
export const INDEX_SIZE = PAGE_SIZE;

export function chunkList<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out.length ? out : [[]];
}

/**
 * The today box: a shell the client fills from the day the visitor is on (client/page.ts
 * initToday, via `/_/data/today.json`). Without `cards` it imports the day page's whole content
 * (the `today` module's own page). With `cards` (card keys of the site's day route, e.g.
 * `["rambam3", "rambam1"]`) it imports just those cards (`#card-<key>`), each with its own Play
 * all, the day's date line and Yesterday · The whole day · Tomorrow; with `title` it is a hero
 * section under that heading. Without script the box is its fallback link (`fallback`, default
 * "Open today's page") to `/today`, at the first card's anchor; the "Finding today…" line is
 * `hidden` until the client starts looking.
 */
export function todayBoxHtml(ctx: SiteCtx, o: { cards?: string[]; title?: string; fallback?: string; color?: string } = {}): string {
  const cards = (o.cards ?? []).filter((k) => /^[a-z0-9_-]+$/i.test(k));
  const href = `${ctx.base}/today${cards.length ? `#card-${cards[0]}` : ''}`;
  const attrs = cards.length ? ` data-ms-today-card="${esc(cards.join(' '))}"` : '';
  const box = `<div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"${attrs}><p class="ms-today-wait" hidden>${ctx.t('loadingToday')}</p><p class="ms-today-open"><a class="ms-btn" href="${esc(href)}">${o.fallback ?? ctx.t('openToday')}</a></p></div>`;
  if (!o.title) return box;
  const color = o.color && /^#[0-9a-f]{6}$/i.test(o.color) ? ` style="--cycle-color:${o.color}"` : '';
  const id = `today-h${cards.length ? `-${cards[0]}` : ''}`;
  return `<section class="ms-today-hero" aria-labelledby="${esc(id)}"${color}><h2 id="${esc(id)}">${o.title}</h2>${box}</section>`;
}

/**
 * Whether the `maamarim` site has a page (`/maamarim/m/<key>/`) for this piece: its pieces.json `kind` is
 * `maamar` (or not given) and it is not a `piece:none:` folder name. The maamarim site's own rule
 * (`sites/maamarim/modules/lib.ts` `pieces`); a Likkutei Sichos sicha (`kind` `sicha`, d1-13) has none.
 */
export function onMaamarimSite(ctx: SiteCtx, sid: string | null | undefined): boolean {
  if (!sid || sid.startsWith('piece:none:')) return false;
  const k = ctx.model.pieces.get(sid)?.kind;
  return !k || k === 'maamar';
}
