/** Helpers shared by the page modules (build time). */
import type { RecordingDetail, Series } from '@tlt/data/types';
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

export function bySeries(rows: RecordingDetail[]): [string | null, RecordingDetail[]][] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) {
    const l = m.get(r.series_id) ?? [];
    l.push(r);
    m.set(r.series_id, l);
  }
  return [...m.entries()].sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0) || b[1].length - a[1].length);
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

/** The large chapter mark: Hebrew letters under data-ui=he, digits otherwise. */
export function bigNumber(n: number | null, fallback: string): string {
  if (n === null) return `<span dir="auto">${esc(fallback)}</span>`;
  return `<span class="ui-en">${n}</span><span class="ui-he" lang="he">${hebNum(n)}</span>`;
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
  return `<span class="ui-en">${esc(s?.label_en ?? f[0])}</span><span class="ui-he" lang="he">${esc(s?.label_he ?? f[1])}</span>`;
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
  return `<span class="ui-en">${d} ${esc(f[0])}</span><span class="ui-he" lang="he">${hebNum(d)} ${esc(f[1])}</span>`;
}

export function yearNum(sid: string): number | null {
  const m = /^year:(\d+)$/.exec(sid);
  return m ? Number(m[1]) : null;
}

export function partLabel(i: number): [string, string] {
  return [`${STRINGS.part[0]} ${i}`, `${STRINGS.part[1]} ${i}`];
}

/** `<section class="ms-group">` with a heading; empty string when there is no body. */
export function group(title: string, body: string, opts: { open?: boolean; count?: number; cls?: string } = {}): string {
  if (!body) return '';
  const n = opts.count !== undefined ? ` <span class="ms-n">${num(opts.count)}</span>` : '';
  return `<details class="ms-group${opts.cls ? ` ${opts.cls}` : ''}"${opts.open === false ? '' : ' open'}><summary><span class="ms-group-t">${title}</span>${n}</summary>${body}</details>`;
}
