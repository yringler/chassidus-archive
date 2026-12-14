/**
 * Helpers shared by ofen's site modules (not a module: no route names it).
 *
 * The unit of this site is the maamar as a small course: one class of several parts. Every
 * grouping here reads fields only (docs/minisites/ofen.md "Data"):
 * - a class is a row of `units.json` (`RecordingDetail.units`, parts in `ord` order);
 * - a maamar is `piece_sid` (pieces.json);
 * - a sefer is `work`, a chapter / parsha / volume is `section`, an occasion is `cal` / `topics`.
 * Nothing reads a title or a label to find structure.
 */
import { createHash } from 'node:crypto';
import type { Bilingual, RecordingDetail, Unit } from '@tlt/data/types';
import { bi, esc, type SiteCtx } from '../../../build/context';
import type { Sec } from '../../../framework/modules/util';
import type { RouteConfig } from '../../../build/config';
import { calSortKey, orderIn } from '../../../build/derive';
import { hebNum, num } from '../../../framework/shared/format';

export type Params = Record<string, unknown>;

export function params(route: RouteConfig): Params {
  return (route.params ?? {}) as Params;
}

export function bil(v: unknown): Bilingual | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return typeof o['he'] === 'string' && typeof o['en'] === 'string' ? { he: o['he'], en: o['en'] } : null;
}

export const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** Data text in its own isolate. */
export function dt(s: string | null | undefined, lang?: string): string {
  return s ? `<span dir="auto"${lang ? ` lang="${lang}"` : ''}>${esc(s)}</span>` : '';
}

/** A one-teacher site: drop the framework's "· 1 teachers" from stats lines. */
export function oneTeacher(ctx: SiteCtx, html: string): string {
  return html
    .split(` <span class="ms-sep" aria-hidden="true">·</span> ${num(1)} ${ctx.t('speakers')}`).join('')
    .split(` <span class="ms-cell-sp">· ${num(1)} ${ctx.t('speakers')}</span>`).join('');
}

// --- classes (units.json) ------------------------------------------------------

export interface Classes {
  /** Each class with two or more of the site's rows: its rows in class order (`ord`). */
  byUid: Map<number, RecordingDetail[]>;
  /** Row id → its class. */
  of: Map<string, number>;
}

/**
 * The site's classes. A row can sit in two units (HM files a farbrengen under two category trees,
 * the same recordings in each): its class is the one of its units that holds the most of the
 * site's rows, then the smaller uid. A class needs two rows; a row in none stands alone.
 */
export function classes(ctx: SiteCtx): Classes {
  return ctx.cache('of:classes', () => {
    const n = new Map<number, number>();
    for (const r of ctx.rows) for (const u of r.units) n.set(u.uid, (n.get(u.uid) ?? 0) + 1);
    const pick = new Map<string, number>();
    for (const r of ctx.rows) {
      let best: number | null = null;
      for (const u of r.units) {
        const c = n.get(u.uid) ?? 0;
        if (c < 2) continue;
        if (best === null || c > (n.get(best) ?? 0) || (c === (n.get(best) ?? 0) && u.uid < best)) best = u.uid;
      }
      if (best !== null) pick.set(r.id, best);
    }
    const by = new Map<number, RecordingDetail[]>();
    for (const r of ctx.rows) {
      const u = pick.get(r.id);
      if (u !== undefined) by.set(u, [...(by.get(u) ?? []), r]);
    }
    const of = new Map<string, number>();
    const byUid = new Map<number, RecordingDetail[]>();
    for (const [u, rows] of by) {
      if (rows.length < 2) continue;
      byUid.set(u, inClassOrder(rows, u));
      for (const r of rows) of.set(r.id, u);
    }
    return { byUid, of };
  });
}

export function inClassOrder(rows: RecordingDetail[], uid: number | null): RecordingDetail[] {
  return [...rows].sort((a, b) => orderIn(a, uid) - orderIn(b, uid) || (a.part_no ?? 0) - (b.part_no ?? 0) || a.o - b.o);
}

export function unitOf(ctx: SiteCtx, uid: number): Unit | undefined {
  return ctx.model.units.get(uid);
}

/** The class page (`site:unit`), or null when the site has none for it. */
export function classHref(ctx: SiteCtx, uid: number): string | null {
  if (!classes(ctx).byUid.has(uid)) return null;
  return ctx.href('site:unit', () => true, { unit: String(uid) });
}

// --- maamar groups -------------------------------------------------------------

/** A maamar-course on a list page: a class, else the rows of one maamar, else one recording. */
export interface MGroup {
  /** Fragment id, the same on every page that lists the group: `m-<uid>`, `p-<hash>`, `r-<id>`. */
  id: string;
  kind: 'unit' | 'piece' | 'row';
  uid: number | null;
  piece: string | null;
  rows: RecordingDetail[];
}

export function pieceHash(sid: string): string {
  return createHash('sha256').update(sid).digest('hex').slice(0, 10);
}

/**
 * Rows grouped as courses, groups in order of their first row in `rows` (callers sort first).
 * A class (units.json) when two or more of its rows are here; else a maamar (`piece_sid`) with two
 * or more rows here; else the row alone.
 */
export function maamarGroups(ctx: SiteCtx, rows: RecordingDetail[]): MGroup[] {
  const cl = classes(ctx);
  const uCount = new Map<number, number>();
  for (const r of rows) {
    const u = cl.of.get(r.id);
    if (u !== undefined) uCount.set(u, (uCount.get(u) ?? 0) + 1);
  }
  const pCount = new Map<string, number>();
  const unitOfRow = (r: RecordingDetail) => {
    const u = cl.of.get(r.id);
    return u !== undefined && (uCount.get(u) ?? 0) >= 2 ? u : null;
  };
  for (const r of rows) if (unitOfRow(r) === null && r.piece_sid) pCount.set(r.piece_sid, (pCount.get(r.piece_sid) ?? 0) + 1);
  const out = new Map<string, MGroup>();
  for (const r of rows) {
    const u = unitOfRow(r);
    const p = u === null && r.piece_sid && (pCount.get(r.piece_sid) ?? 0) >= 2 ? r.piece_sid : null;
    const id = u !== null ? `m-${u}` : p ? `p-${pieceHash(p)}` : `r-${r.id}`;
    const g = out.get(id) ?? { id, kind: u !== null ? 'unit' : p ? 'piece' : 'row', uid: u, piece: p ?? r.piece_sid, rows: [] };
    g.rows.push(r);
    out.set(id, g);
  }
  for (const g of out.values()) g.rows = inClassOrder(g.rows, g.uid);
  return [...out.values()];
}

/** The maamar of a group: the piece most of its rows carry. */
export function groupPiece(g: MGroup): string | null {
  const n = new Map<string, number>();
  for (const r of g.rows) if (r.piece_sid) n.set(r.piece_sid, (n.get(r.piece_sid) ?? 0) + 1);
  let best: string | null = null;
  for (const [p, c] of n) if (best === null || c > (n.get(best) ?? 0)) best = p;
  return best;
}

/** Heading of a group: the class title (units.json), else the maamar's label (pieces.json), else the recording's title. */
export function groupTitle(ctx: SiteCtx, g: MGroup): string {
  if (g.uid !== null) {
    const u = unitOf(ctx, g.uid);
    if (u?.title) return dt(u.title.trim());
  }
  const p = g.piece ? ctx.model.pieces.get(g.piece) : undefined;
  if (g.kind === 'piece' && p?.label_he) return dt(p.label_he.trim(), 'he');
  const r = g.rows[0];
  return dt(r ? r.title.trim() || r.id : '');
}

/** Plain-text title (for <title>). */
export function groupPlain(ctx: SiteCtx, g: MGroup): string {
  if (g.uid !== null) {
    const u = unitOf(ctx, g.uid);
    if (u?.title) return u.title.trim();
  }
  const p = g.piece ? ctx.model.pieces.get(g.piece) : undefined;
  if (g.kind === 'piece' && p?.label_he) return p.label_he.trim();
  return g.rows[0]?.title.trim() ?? '';
}

/**
 * "5 courses in parts": the maamar-courses of two or more parts among the rows. A lone recording
 * is not counted as a course. Empty when there are none.
 */
export function coursesHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const n = maamarGroups(ctx, rows).filter((g) => g.kind !== 'row').length;
  return n ? bi(`${num(n)} ${n === 1 ? 'course' : 'courses'} in parts`, `${num(n)} ${n === 1 ? 'קורס' : 'קורסים'} בכמה חלקים`) : '';
}

/** "Part 3 / חלק ג" for the n-th row of a group. */
export function partX(n: number): [string, string] {
  return [`Part ${n}`, `חלק ${hebNum(n)}`];
}

/** "4 parts · 3.5 hours". */
export function partsHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const st = ctx.stats(rows);
  const n = rows.length;
  const parts = n === 1 ? bi('1 recording', 'הקלטה אחת') : bi(`${num(n)} parts`, `${num(n)} חלקים`);
  return `<span class="ms-stats">${parts}${st.h > 0 ? `${SEP}${num(st.h)} ${ctx.t('hours')}` : ''}</span>`;
}

/** The maamar's page on the sister site `maamarim`, when other teachers taught it too. */
export function othersLink(ctx: SiteCtx, piece: string | null): string {
  if (!piece) return '';
  const pc = ctx.model.pieces.get(piece);
  if (!pc || pc.kind !== 'maamar' || piece.startsWith('piece:none:') || pc.speakers.length < 2) return '';
  const n = pc.speakers.length - 1;
  return `<a class="of-others" href="/maamarim/m/${pieceHash(piece)}/">${bi(`${n} other ${n === 1 ? 'teacher' : 'teachers'} on this maamar`, `עוד ${num(n)} ${n === 1 ? 'מגיד שיעור' : 'מגידי שיעור'} על מאמר זה`)} <span aria-hidden="true">→</span></a>`;
}

/** The PDF of the text a class is on (units.json `pdf`, otzer). */
export function pdfLink(ctx: SiteCtx, uid: number | null, big = false): string {
  const u = uid !== null ? unitOf(ctx, uid) : undefined;
  if (!u?.pdf) return '';
  const label = big ? bi('Learn inside: the text (PDF)', 'ללמוד מבפנים: הטקסט (PDF)') : bi('Text (PDF)', 'הטקסט (PDF)');
  return `<a class="of-pdf${big ? ' of-pdf-big' : ''}" href="${esc(u.pdf)}" rel="noopener" target="_blank">${label}</a>`;
}

/**
 * One maamar-course as a block: the ד"ה as the heading, "N parts · hours", the class page, the
 * PDF and the other teachers; then the parts as a numbered list. A lone recording is a row.
 */
export function groupBlock(ctx: SiteCtx, g: MGroup, o: { level?: 3 | 4; link?: boolean; tag?: 'occasion' | undefined } = {}): string {
  const lv = o.level ?? 3;
  const href = g.uid !== null && o.link !== false ? classHref(ctx, g.uid) : null;
  const t = groupTitle(ctx, g);
  const head = href ? `<a href="${esc(href)}">${t}</a>` : t;
  const occ = o.tag === 'occasion' && g.rows[0] ? occasion(g.rows[0]) : null;
  const tags = [occ ? `<span class="of-occ">${ctx.subjectHtml(occ)}</span>` : '', g.kind !== 'row' ? partsHtml(ctx, g.rows) : '', pdfLink(ctx, g.uid), othersLink(ctx, groupPiece(g))].filter(Boolean).join(' ');
  const list = ctx.list(g.rows, { x: (_r, i) => (g.kind === 'row' ? null : partX(i + 1)), cls: 'of-parts', toolbar: g.rows.length > 2 });
  return `<section class="of-m" id="${esc(g.id)}"><h${lv} class="of-m-t">${head}</h${lv}>${tags ? `<p class="of-m-tags">${tags}</p>` : ''}${list}</section>`;
}

/** A group as a closed section (sections()): heading, tags and parts; the id is the group's. */
export function groupSec(ctx: SiteCtx, g: MGroup): Sec {
  const href = g.uid !== null ? classHref(ctx, g.uid) : null;
  const tags = [href ? `<a href="${esc(href)}">${bi('Class page', 'דף השיעור')} <span aria-hidden="true">→</span></a>` : '', pdfLink(ctx, g.uid), othersLink(ctx, groupPiece(g))].filter(Boolean).join(' ');
  const list = ctx.list(g.rows, { x: (_r, i) => (g.kind === 'row' ? null : partX(i + 1)), cls: 'of-parts' });
  return { id: g.id, label: groupTitle(ctx, g), count: g.rows.length, hours: ctx.stats(g.rows).h, body: (tags ? `<p class="of-m-tags">${tags}</p>` : '') + list };
}

/** Groups as blocks; lone recordings next to each other are one list. */
export function groupsHtml(ctx: SiteCtx, groups: MGroup[], o: { level?: 3 | 4; tag?: 'occasion' | undefined } = {}): string {
  const out: string[] = [];
  let loose: RecordingDetail[] = [];
  const flush = () => {
    if (loose.length) out.push(`<div class="of-loose">${ctx.list(loose, { toolbar: loose.length > 2 })}</div>`);
    loose = [];
  };
  for (const g of groups) {
    if (g.kind === 'row') {
      loose.push(...g.rows);
      continue;
    }
    flush();
    out.push(groupBlock(ctx, g, o));
  }
  flush();
  return out.join('');
}

// --- subjects -----------------------------------------------------------------

/** Ords from the root down: sorts subjects in the data's own sibling order. */
export function subjPath(ctx: SiteCtx, sid: string): number[] {
  const out: number[] = [];
  let s = ctx.subject(sid);
  let guard = 0;
  while (s && guard++ < 20) {
    out.unshift(s.ord ?? 0);
    s = s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  }
  return out;
}

export function pathCmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) - (b[i] as number);
  return a.length - b.length;
}

/** Of several sids, the most specific: the one with the fewest canonical recordings in the archive. */
export function leaf(ctx: SiteCtx, sids: string[]): string | null {
  let best: string | null = null;
  let bestN = Infinity;
  for (const s of sids) {
    const n = ctx.subject(s)?.canonical ?? Infinity;
    if (n < bestN) {
      best = s;
      bestN = n;
    }
  }
  return best ?? sids[0] ?? null;
}

/** The occasion of a row with no sefer: its first dated `cal` sid (not a whole month), else a named period, else its first topic. */
export function occasion(r: RecordingDetail): string | null {
  const day = r.cal.find((c) => /^cal:\d\d-\d\d$/.test(c));
  if (day) return day;
  const named = r.cal.find((c) => !/^cal:\d\d$/.test(c));
  if (named) return named;
  return r.topics[0] ?? null;
}

export function occasionOrder(sid: string): number {
  return sid.startsWith('cal:') ? calSortKey(sid) : 1e9;
}

export function yearOfRow(r: RecordingDetail): number | null {
  const y = r.year[0];
  const m = y ? /^year:(\d+)$/.exec(y) : null;
  return m ? Number(m[1]) : null;
}
