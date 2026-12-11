/**
 * Tanya Yomi portions in the data's terms (docs/data-layer.md "Tanya Yomi portions"): the labels a
 * page needs to say that a day's portion is a part of a chapter (start / middle / end / whole) and
 * that a chapter's classes are a superset of it. Build-time only.
 *
 * Fields only: a chapter is `TanyaChapter.sid` → its subject (and the subject's parent work) for
 * label, path and count; `unit` is shown as is, and only for the sid-less Approbation. The cycle is
 * always `portion.cycle`, never the leap status of a date's own year.
 */
import type { Bilingual, RecordingDetail, Subject, TanyaChapter, TanyaPart, TanyaYomiPortion } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../build/context';
import { STRINGS, type StringKey } from '../shared/i18n';

const PART: Record<TanyaPart, StringKey> = { whole: 'partWhole', start: 'partStart', middle: 'partMiddle', end: 'partEnd' };

/** The subject a chapter's work is (its parent), or undefined. */
export function workOf(ctx: SiteCtx, s: Subject): Subject | undefined {
  return s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
}

/** "Likkutei Amarim, Chapter 4" / "לקוטי אמרים פרק ד": the work's label and the chapter's, each from its subject. */
export function chapterName(ctx: SiteCtx, c: TanyaChapter): Bilingual {
  const s = c.sid ? ctx.subject(c.sid) : undefined;
  if (!s) return { en: c.unit, he: c.unit };
  const w = workOf(ctx, s);
  const he = s.label_he ?? s.label_en ?? s.sid;
  const en = s.label_en ?? he;
  const whe = w?.label_he ?? w?.label_en ?? null;
  const wen = w?.label_en ?? whe;
  return { en: wen ? `${wen}, ${en}` : en, he: whe ? `${whe} ${he}` : he };
}

/** The archive's page of a chapter subject (absolute URL), or null. */
export function archiveSubjectUrl(ctx: SiteCtx, sid: string | null): string | null {
  const s = sid ? ctx.subject(sid) : undefined;
  return s ? `https://${ctx.model.site.sites.archive.host}${s.path}` : null;
}

/** The headline count of a subject: the number its archive page shows (`total.recordings`, else `canonical`). */
export function subjectCount(s: Subject): number {
  return s.total?.recordings ?? s.canonical;
}

/**
 * "Middle of <chapter>" in both interface languages. `href` links the chapter's name; `name`
 * defaults to chapterName.
 */
export function partHtml(ctx: SiteCtx, c: TanyaChapter, href?: string | null, name?: Bilingual): string {
  const n = name ?? chapterName(ctx, c);
  const [en, he] = STRINGS[PART[c.part]];
  const fill = (tpl: string, label: string, lang: 'en' | 'he') => {
    const inner = href ? `<a href="${esc(href)}">${esc(label)}</a>` : esc(label);
    const [a, b] = tpl.split('{ch}') as [string, string];
    return `${esc(a)}<span dir="auto"${lang === 'he' ? ' lang="he"' : ''}>${inner}</span>${esc(b ?? '')}`;
  };
  return `<span class="ui-en">${fill(en, n.en, 'en')}</span><span class="ui-he" lang="he" dir="rtl">${fill(he, n.he, 'he')}</span>`;
}

/** "Middle of Likkutei Amarim, Chapter 4" as plain text [en, he] (a row's extra label). */
export function partText(ctx: SiteCtx, c: TanyaChapter): [string, string] {
  const n = chapterName(ctx, c);
  const [en, he] = STRINGS[PART[c.part]];
  return [en.replace('{ch}', n.en), he.replace('{ch}', n.he)];
}

/** A daily-Tanya row's chapters (`RecordingDetail.tanya_portion`) as a row label, or null. */
export function portionRowLabel(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  const cs = r.tanya_portion?.chapters ?? [];
  if (!cs.length) return null;
  const ps = cs.map((c) => partText(ctx, c));
  return [ps.map((p) => p[0]).join(' · '), ps.map((p) => p[1]).join(' · ')];
}

/** "Leap year" / "Regular year" (the same words as the archive and explore). */
export function cycleHtml(ctx: SiteCtx, cycle: 'regular' | 'leap'): string {
  return ctx.t(cycle === 'leap' ? 'leapCycle' : 'regularCycle');
}

/** The portions covering a chapter, regular cycle first, each cycle in `ord` order. */
export function portionsOf(ctx: SiteCtx, sid: string): TanyaYomiPortion[] {
  const ty = ctx.model.tanyaYomi;
  if (!ty) return [];
  const out = (ty.by_sid[sid] ?? []).map((t) => ctx.model.portionByTyid.get(t)).filter((p): p is TanyaYomiPortion => !!p);
  const c = (p: TanyaYomiPortion) => (p.cycle === 'regular' ? 0 : 1);
  return out.sort((a, b) => c(a) - c(b) || a.ord - b.ord || a.tyid - b.tyid);
}

/** The anchor of a portion on a chapter page (shared with the archive's section page). */
export function portionId(tyid: number): string {
  return `ty-${tyid}`;
}
