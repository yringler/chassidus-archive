/** Helpers shared by the page modules (build time). */
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../build/context';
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

/** Class order: unit ord of the first class, then part_no, then ordinal. */
export function sortInClass(rows: RecordingDetail[]): RecordingDetail[] {
  return [...rows].sort((a, b) => {
    const ua = a.units[0]?.uid ?? null;
    const ub = b.units[0]?.uid ?? null;
    if (ua !== null && ua === ub) return orderIn(a, ua) - orderIn(b, ub);
    return (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.part_no ?? 1e9) - (b.part_no ?? 1e9) || a.o - b.o;
  });
}

export function seriesTitle(ctx: SiteCtx, s: Series): string {
  if (s.teacher) return `<span dir="auto">${esc(s.teacher.series ?? s.label_parts[s.label_parts.length - 1] ?? s.label)}</span>`;
  if (s.src === 'otzer') {
    const w = s.work ? ctx.subjectHtml(s.work) : '';
    const lang = s.label_parts[1] ?? '';
    return `${w}${w && lang ? ' · ' : ''}<span dir="auto">${esc(lang)}</span>`;
  }
  const parts = s.label_parts.slice(-2).filter(Boolean);
  return `<span dir="auto">${esc(parts.join(' · ') || s.label)}</span>`;
}

/** Groups rows by speaker (most rows first; no speaker last). */
export function bySpeaker(rows: RecordingDetail[]): [number | null, RecordingDetail[]][] {
  const m = new Map<number | null, RecordingDetail[]>();
  for (const r of rows) {
    const l = m.get(r.speaker_id) ?? [];
    l.push(r);
    m.set(r.speaker_id, l);
  }
  return [...m.entries()].sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0) || b[1].length - a[1].length || (a[0] ?? 0) - (b[0] ?? 0));
}

/** Plain-text name of a series (its id when the model has no such series). */
export function seriesName(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  if (!s) return id;
  return (s.teacher?.series ?? s.label_parts.slice(-2).filter(Boolean).join(' · ')) || s.label || id;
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

/** Language chips over the rows inside the page (`data-l`), only when there are two or more languages. */
export function langChips(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const c = new Map<string, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  if (c.size < 2) return '';
  const order = ['he', 'yi', 'en'] as const;
  const btns = order
    .filter((l) => c.has(l))
    .map((l) => `<button type="button" class="ms-chip" data-v="${l}" aria-pressed="false">${ctx.t(l)} <span class="ms-n">${num(c.get(l) ?? 0)}</span></button>`)
    .join('');
  return `<div class="ms-chips" role="group" data-ms-chips="l"><span class="ms-chips-k">${ctx.t('language')}</span><button type="button" class="ms-chip" data-v="" aria-pressed="true">${ctx.t('all')}</button>${btns}</div>`;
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

/** `<section class="ms-group">` with a heading; empty string when there is no body. */
export function group(title: string, body: string, opts: { open?: boolean; count?: number; cls?: string; sp?: number | null } = {}): string {
  if (!body) return '';
  const n = opts.count !== undefined ? ` <span class="ms-n">${num(opts.count)}</span>` : '';
  const sp = opts.sp !== undefined && opts.sp !== null ? ` data-sp="${opts.sp}"` : '';
  return `<details class="ms-group${opts.cls ? ` ${opts.cls}` : ''}"${sp}${opts.open === false ? '' : ' open'}><summary><span class="ms-group-t">${title}</span>${n}</summary>${body}</details>`;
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
 * the last quarter of a page moves to the next page, but only when that costs no extra page.
 * `w` overrides the byte measure (tests).
 */
export function chunkGroups<G>(ctx: SiteCtx | null, groups: { group: G; rows: RecordingDetail[] }[], size: number, w: (r: RecordingDetail) => number = ctx ? rowBytes(ctx) : () => 0): Chunk<G>[][] {
  const gs = groups.filter((g) => g.rows.length);
  const fill = (budget: number | null): Chunk<G>[][] => {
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
  return moved.length <= tight.length ? moved : tight;
}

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
