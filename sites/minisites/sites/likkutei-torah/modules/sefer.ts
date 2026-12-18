/**
 * likkutei-torah: the hand-made order of the two sefarim (data/order.json, draft for owner
 * review) and what the site's modules derive from it: each maamar's (piece's) section, the
 * recordings of every maamar, the section rows not tied to a maamar, and the sefer order of
 * all rows (for a teacher's run). Not a route module; the site's modules import it.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { orderIn } from '../../../build/derive';
import { SITES_DIR } from '../../../build/paths';
import { bySeries, bySpeaker, hebYear, secId, sections, seriesTitle, type Sec } from '../../../framework/modules/util';

export interface SectionDef { key: string; sid: string | null; also?: string[]; name: Bilingual; parsha?: string; uncertain?: string; pieces: string[] }
export interface PartDef { name: Bilingual; chumash?: string; uncertain?: string; sections: SectionDef[] }
export interface SeferDef { key: string; work: string; name: Bilingual; parts: PartDef[] }
interface OrderFile { sefarim: SeferDef[] }

export interface PieceAt { sid: string; key: string; label: string; rows: RecordingDetail[] }
export interface SectionAt { def: SectionDef; part: number; pieces: PieceAt[]; loose: RecordingDetail[]; rows: RecordingDetail[] }
export interface SeferAt {
  def: SeferDef;
  sections: SectionAt[];
  /** Rows of the sefer with neither a placed maamar nor a section (listed on `/<sefer>/more/`). */
  other: RecordingDetail[];
  rows: RecordingDetail[];
  /** Pieces in the data that the order file does not list (placed by majority; printed by the build). */
  unlisted: string[];
}

export function order(ctx: SiteCtx): OrderFile {
  return ctx.cache('lt:order', () => JSON.parse(readFileSync(join(dirname(ctx.contentDir), 'data', 'order.json'), 'utf8')) as OrderFile);
}

/** URL key of a piece: its subject slug, made ASCII (as the framework's piece module does). */
export function pieceKey(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

/** The piece's label (`pieces.json`, else its subject); the sid itself when the data has neither (none today). */
export function pieceLabel(ctx: SiteCtx, sid: string): string {
  return ctx.model.pieces.get(sid)?.label_he ?? ctx.subject(sid)?.label_he ?? sid;
}

/** Class order inside a maamar: speaker, class (unit) and its order, part number (`part_no`), ordinal. */
export function classOrder(a: RecordingDetail, b: RecordingDetail): number {
  const ua = a.units[0]?.uid ?? null;
  const ub = b.units[0]?.uid ?? null;
  if (ua !== null && ua === ub) return orderIn(a, ua) - orderIn(b, ub);
  return (a.series_id ?? '').localeCompare(b.series_id ?? '') || (ua ?? 0) - (ub ?? 0) || (a.part_no ?? 1e6) - (b.part_no ?? 1e6) || a.o - b.o;
}

export function sefer(ctx: SiteCtx, key: string): SeferAt {
  return ctx.cache(`lt:sefer:${key}`, () => {
    const def = order(ctx).sefarim.find((s) => s.key === key);
    if (!def) throw new Error(`likkutei-torah: no sefer "${key}" in data/order.json`);
    const w = def.work.slice(5);
    const rows = ctx.rows.filter((r) => r.work.includes(def.work));
    const sections: SectionAt[] = [];
    const bySecSid = new Map<string, SectionAt>();
    const byPiece = new Map<string, [SectionAt, number]>();
    def.parts.forEach((part, pi) => {
      for (const s of part.sections) {
        const at: SectionAt = { def: s, part: pi, pieces: s.pieces.map((sid) => ({ sid, key: pieceKey(ctx, sid), label: pieceLabel(ctx, sid), rows: [] })), loose: [], rows: [] };
        sections.push(at);
        if (s.sid) bySecSid.set(s.sid, at);
        for (const a of s.also ?? []) bySecSid.set(a, at);
        at.pieces.forEach((p, i) => byPiece.set(p.sid, [at, i]));
      }
    });
    const leaf = (r: RecordingDetail): SectionAt | undefined => {
      for (const s of r.section) {
        const at = bySecSid.get(s);
        if (at) return at;
      }
      return undefined;
    };
    const other: RecordingDetail[] = [];
    const unlisted: string[] = [];
    // Two passes: a row with a maamar but no section (12 HM, a few chasidut.net) finds its maamar once
    // another row of that maamar has placed it, whatever the rows' order.
    const later: RecordingDetail[] = [];
    const place = (r: RecordingDetail, final: boolean): void => {
      const own = r.piece_sid !== null && r.piece_sid.startsWith(`piece:${w}:`);
      let hit = own ? byPiece.get(r.piece_sid as string) : undefined;
      if (!hit && own) {
        // A maamar the order file does not list yet: into its row's section, at the end.
        const at = leaf(r);
        if (at) {
          at.pieces.push({ sid: r.piece_sid as string, key: pieceKey(ctx, r.piece_sid as string), label: pieceLabel(ctx, r.piece_sid as string), rows: [] });
          hit = [at, at.pieces.length - 1];
          byPiece.set(r.piece_sid as string, hit);
          unlisted.push(r.piece_sid as string);
        }
      }
      if (hit) {
        (hit[0].pieces[hit[1]] as PieceAt).rows.push(r);
        hit[0].rows.push(r);
        return;
      }
      const at = leaf(r);
      if (at) {
        at.loose.push(r);
        at.rows.push(r);
      } else if (own && !final) later.push(r);
      else other.push(r);
    };
    for (const r of rows) place(r, false);
    for (const r of later) place(r, true);
    other.sort((a, b) => a.o - b.o);
    for (const s of sections) {
      for (const p of s.pieces) p.rows.sort(classOrder);
      s.loose.sort(classOrder);
    }
    if (unlisted.length) console.warn(`likkutei-torah: ${def.key}: ${unlisted.length} maamarim not in data/order.json, placed by their recordings' section: ${unlisted.join(', ')}`);
    return { def, sections, other, rows, unlisted };
  });
}

export function allSefarim(ctx: SiteCtx): SeferAt[] {
  return order(ctx).sefarim.map((s) => sefer(ctx, s.key));
}

/** Sefer order of a row across both sefarim: [sefer, section, maamar, class order]. */
export function seferPosition(ctx: SiteCtx): Map<string, { s: number; sec: number; p: number; at: SectionAt; piece: PieceAt | null }> {
  return ctx.cache('lt:pos', () => {
    const m = new Map<string, { s: number; sec: number; p: number; at: SectionAt; piece: PieceAt | null }>();
    allSefarim(ctx).forEach((sf, si) => {
      sf.sections.forEach((at, sec) => {
        at.pieces.forEach((pc, p) => {
          for (const r of pc.rows) if (!m.has(r.id)) m.set(r.id, { s: si, sec, p, at, piece: pc });
        });
        for (const r of at.loose) if (!m.has(r.id)) m.set(r.id, { s: si, sec, p: 1e5, at, piece: null });
      });
    });
    return m;
  });
}

/** Anchor id of part `pi` (a chumash) in a sefer's table of contents. */
export function partId(pi: number): string {
  return `part-${pi + 1}`;
}
export function sectionHref(ctx: SiteCtx, sf: string, sec: SectionDef): string {
  return `${ctx.base}/${sf}/${encodeURIComponent(sec.key)}/`;
}
export function pieceHref(ctx: SiteCtx, sf: string, sec: SectionDef, p: PieceAt): string {
  return `${ctx.base}/${sf}/${encodeURIComponent(sec.key)}/${encodeURIComponent(p.key)}/`;
}
/** The sefer's page of rows with no section and no placed maamar. */
export function moreHref(ctx: SiteCtx, sf: string): string {
  return `${ctx.base}/${sf}/more/`;
}
export function teacherHref(ctx: SiteCtx, speaker: number): string {
  return `${ctx.base}/teachers/${speaker}/`;
}
/** The sibling `parsha` site's page for a parsha sid. */
export function parshaSiteHref(ctx: SiteCtx, parsha: string): string {
  return `/parsha/${ctx.sectionKey(parsha)}/`;
}

/** Hebrew-first label of a section (data label), with the English name in English chrome. */
export function secName(sec: SectionDef): string {
  return `<span class="ui-en">${esc(sec.name.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(sec.name.he)}</span>`;
}
export function pieceName(p: PieceAt): string {
  return `<span lang="he" dir="rtl">${esc(p.label)}</span>`;
}

/** Distinct speakers of rows, most rows first. */
export function speakersOf(rows: RecordingDetail[]): [number, number][] {
  const m = new Map<number, number>();
  for (const r of rows) if (r.speaker_id !== null) m.set(r.speaker_id, (m.get(r.speaker_id) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

export function hrs(seconds: number): string {
  const h = seconds >= 36000 ? Math.round(seconds / 3600) : Math.round(seconds / 360) / 10;
  return h.toLocaleString('en-US');
}
export function secs(rows: RecordingDetail[]): number {
  return rows.reduce((s, r) => s + (r.duration_s ?? 0), 0);
}

/** A row's year (`class_date.taught_year`) as a row label, when the data has one. */
export function yearX(r: RecordingDetail): [string, string] | null {
  const y = r.class_date?.taught_year ?? null;
  return y === null ? null : [String(y), hebYear(y)];
}

/** Loose lists (a section's classes on no maamar, a sefer's `more/` page) longer than this become closed teacher groups. */
export const LOOSE_MAX = 24;

/**
 * Classes not tied to a maamar. Up to LOOSE_MAX rows: one plain list. Longer: a closed group per
 * teacher (`speaker_id`, most classes first), and inside a group a subheading per series
 * (`series_id`) when the teacher's rows there come from two or more series.
 */
export function looseHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const opts = { x: yearX };
  if (rows.length <= LOOSE_MAX) return ctx.list(rows, opts);
  const secs = bySpeaker(rows).sort((a, b) => b[1].length - a[1].length).map(([sp, rs]): Sec => {
    const ser = bySeries(rs);
    const body = ser.length > 1
      ? ser.map(([id, xs]) => {
        const se = id ? ctx.model.series.get(id) : undefined;
        return `<div class="ms-sub"><h3 class="ms-subhead">${se ? seriesTitle(ctx, se) : ctx.t('other')}</h3>${ctx.list(xs, { ...opts, toolbar: false })}</div>`;
      }).join('')
      : ctx.list(rs, { ...opts, toolbar: false });
    return { id: secId('t-', String(sp ?? 'none')), label: ctx.speakerHtml(sp), count: rs.length, body, ...(sp !== null ? { sp } : {}) };
  });
  return sections(ctx, secs, { index: 'auto', closed: true });
}

/**
 * The collection's own site of a teacher: another site of group `voices` whose `select` names
 * this speaker (`{"speaker": id}` at the top of its `select`, or in its `all`). Read from the
 * sites' site.json fields, not from names. Null when he has none.
 */
export function ownSite(ctx: SiteCtx, speaker: number): { slug: string } | null {
  const all = ctx.cache('lt:own', () => {
    const m = new Map<number, { slug: string }>();
    for (const d of readdirSync(SITES_DIR)) {
      const f = join(SITES_DIR, d, 'site.json');
      if (d.startsWith('_') || d === ctx.site.slug || !existsSync(f)) continue;
      const j = JSON.parse(readFileSync(f, 'utf8')) as { slug: string; group?: string; select?: { speaker?: unknown; all?: { speaker?: unknown }[] } };
      if (j.group !== 'voices' || !j.select) continue;
      const sp = [j.select.speaker, ...(j.select.all ?? []).map((e) => e.speaker)].filter((x): x is number => typeof x === 'number');
      if (sp.length === 1 && !m.has(sp[0] as number)) m.set(sp[0] as number, { slug: j.slug });
    }
    return m;
  });
  return all.get(speaker) ?? null;
}
