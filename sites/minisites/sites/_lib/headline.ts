/**
 * Shared by the mini-sites (not a site: no site.json). Headline numbers, one rule for every site
 * (docs/data-layer.md#totals):
 * - a work or a speaker stated as such shows its archive-wide `total` (Subject.total, Speaker.total);
 * - a site's own selection is labelled as this collection's count.
 */
import type { Bilingual, RecordingDetail, Totals } from '@tlt/data/types';
import type { SiteCtx } from '../../build/context';
import { num } from '../../framework/shared/format';

const SEP = ' <span class="ms-sep" aria-hidden="true">·</span> ';
/** The framework's hours rounding (format.hours), applied to a total's one-decimal hours. */
const roundH = (h: number): number => (h >= 10 ? Math.round(h) : Math.round(h * 10) / 10);

/** "5,540 recordings · 3,281 hours · 31 teachers" from a Totals. */
export function totalsHtml(ctx: SiteCtx, t: Totals, withSpeakers = true): string {
  const parts = [`${num(t.recordings)} ${t.recordings === 1 ? ctx.t('recording') : ctx.t('recordings')}`];
  if (t.hours > 0) parts.push(`${num(roundH(t.hours))} ${ctx.t('hours')}`);
  if (withSpeakers && t.speakers > 0) parts.push(`${num(t.speakers)} ${ctx.t('speakers')}`);
  return `<span class="ms-stats">${parts.join(SEP)}</span>`;
}

export function subjectTotal(ctx: SiteCtx, sid: string): Totals | null {
  return ctx.subject(sid)?.total ?? null;
}

export function speakerTotal(ctx: SiteCtx, id: number): Totals | null {
  return ctx.model.speakers.get(id)?.total ?? null;
}

/** "In this collection: 12 recordings · 8.5 hours": a site's own selection, labelled as such. */
export function scopeHtml(ctx: SiteCtx, rows: RecordingDetail[], withSpeakers = true, why?: Bilingual): string {
  const lab = ctx.b({ en: 'In this collection:', he: 'באוסף זה:' });
  const note = why ? ` <span class="ms-scope-why">${ctx.b(why)}</span>` : '';
  return `<span class="ms-scope">${lab}</span> ${ctx.statsHtml(rows, withSpeakers)}${note}`;
}

/** "Tanya in the whole archive: 5,540 recordings · …" (name: html). Empty when the data has no total. */
export function archiveHtml(ctx: SiteCtx, name: string, t: Totals | null, withSpeakers = true): string {
  if (!t) return '';
  return `<span class="ms-scope">${name}${ctx.b({ en: ' in the whole archive:', he: ' בכל הארכיון:' })}</span> ${totalsHtml(ctx, t, withSpeakers)}`;
}

/**
 * A framework `home` hero states the site's selection unlabelled (`<p>` + statsHtml): swap that
 * line for `lines` (an archive line and/or a labelled scope line).
 */
export function swapHeroStats(ctx: SiteCtx, html: string, lines: string): string {
  const plain = `<p>${ctx.statsHtml(ctx.rows, true)}</p>`;
  return html.includes(plain) ? html.replace(plain, lines) : html;
}

/** The two hero lines: what the archive holds of the work or speaker, and this collection's share. */
export function heroLines(ctx: SiteCtx, archive: string, rows: RecordingDetail[], withSpeakers = true, why?: Bilingual): string {
  return `${archive ? `<p class="ms-headline">${archive}</p>` : ''}<p class="ms-headline-scope">${scopeHtml(ctx, rows, withSpeakers, why)}</p>`;
}

/** The bare label, for a hero that formats its own collection numbers. */
export function scopeLabel(ctx: SiteCtx): string {
  return `<span class="ms-scope">${ctx.b({ en: 'In this collection:', he: 'באוסף זה:' })}</span> `;
}
