/**
 * rambam's home: the language choice (remembered: it is the framework's language chip, saved
 * per site), today's chapters (the framework's today shell over this site's /day/:cal/ pages),
 * "continue listening", the fourteen book tiles with a ring of chapters heard each (and the total
 * over every chapter in the hero), the two complete cycles, the teachers and the shelves.
 * params: { shelves?: [{href, label:{he,en}, where?: expr}] }
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { apart, todayBoxHtml } from '../../../framework/modules/util';
import { bookHref, bookName, numeral, rambam, t, T, type Book, type Chap, type Rambam } from './lib';
import { archiveHtml, heroLines, subjectTotal } from '../../_lib/headline';
import { withStories } from '../../_lib/stories';

/** Chapters with at least one class in a language, and the teacher who covers most of them. */
export function cycleFor(ctx: SiteCtx, R: Rambam, l: 'en' | 'yi'): { n: number; best: number | null; bestN: number } {
  const per = new Map<number, number>();
  let n = 0;
  for (const c of R.chaps) {
    const rs = c.rows.filter((r) => r.l === l);
    if (rs.length) n++;
    for (const sp of new Set(rs.map((r) => r.speaker_id))) if (sp !== null) per.set(sp, (per.get(sp) ?? 0) + 1);
  }
  const top = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
  return { n, best: top?.[0] ?? null, bestN: top?.[1] ?? 0 };
}

/**
 * Chapters heard (client hook `data-ms-ids-groups`): a shard of the chapters' recording ids, one
 * group per chapter; a chapter counts once any class on it was heard. The ring reads `--p`.
 */
function progress(ctx: SiteCtx, name: string, chaps: Chap[], cls = ''): string {
  const url = ctx.shard(name, chaps.map((c) => c.rows.map((r) => r.id)));
  return `<div class="ms-progress rb-progress${cls}" data-ms-ids-groups="${esc(url)}"><span class="rb-ring" aria-hidden="true"></span><progress max="${chaps.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(chaps.length)} <span class="rb-ph">${t('chaptersHeard')}</span></span></div>`;
}

function tile(ctx: SiteCtx, b: Book): string {
  const nCh = b.hals.reduce((s, h) => s + h.chaps.length, 0);
  return `<li class="rb-tile" data-book="${b.n}"><a href="${esc(bookHref(ctx, b))}"><span class="rb-tile-n">${numeral(b.n)}</span><span class="rb-tile-t">${bookName(b)}</span>`
    + `<span class="rb-tile-m"><span><b>${num(b.hals.length)}</b> ${t('halachos')}</span><span><b>${num(nCh)}</b> ${t('chapters')}</span><span><b>${num(b.rows.length)}</b> ${t('classes')}</span></span></a>`
    + progress(ctx, `book-${b.key}`, b.hals.flatMap((h) => h.chaps)) + '</li>';
}

/** Why this collection differs from the Rambam's total: it adds the hadranim on the Rambam. */
function hadranim(ctx: SiteCtx): Bilingual | undefined {
  const n = ctx.rows.filter((r) => r.work.includes('work:hadranim') && !r.work.some((w) => w === 'work:rambam' || w.startsWith('work:rambam/'))).length;
  return n ? { en: `(with ${num(n)} hadranim on the Rambam)`, he: `(כולל ${num(n)} הדרנים על הרמב״ם)` } : undefined;
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const R = rambam(ctx);
    const out: string[] = [];
    const total = R.chaps.length;
    out.push(`<div class="rb-top"><div class="rb-lead"><header class="ms-hero rb-hero"><p class="rb-kicker">${bi2('Mishneh Torah', 'משנה תורה')}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>`
      + `<dl class="rb-figs rb-figs-hero"><div><dt>${bi2('books', 'ספרים')}</dt><dd>${num(R.books.length)}</dd></div><div><dt>${t('halachos')}</dt><dd>${num(R.hals.filter((h) => h.chaps.length).length)}</dd></div><div><dt>${t('chapters')}</dt><dd>${num(total)}</dd></div></dl>${heroLines(ctx, archiveHtml(ctx, bi2('Rambam', 'רמב״ם'), subjectTotal(ctx, 'work:rambam')), ctx.rows, true, hadranim(ctx))}${progress(ctx, 'chapters', R.chaps, ' rb-progress-all')}</header>`);
    // Language first: the framework's language chip, remembered per site.
    const en = cycleFor(ctx, R, 'en');
    const yi = cycleFor(ctx, R, 'yi');
    const cyc = (l: 'en' | 'yi', c: ReturnType<typeof cycleFor>, label: keyof typeof T) => {
      const who = c.best !== null ? `<span class="rb-cyc-who">${ctx.speakerHtml(c.best)} · ${num(c.bestN)}</span>` : '';
      return `<button type="button" class="ms-chip rb-lang" data-v="${l}" aria-pressed="false"><span class="rb-lang-l">${ctx.t(l)}</span><span class="rb-cyc"><b>${num(c.n)}</b> ${t('chapters')}</span>${who}<span class="ms-vh"> ${t(label)}</span></button>`;
    };
    out.push(`<section class="rb-choose"><h2>${t('langChoice')}</h2><div class="ms-chips rb-langs" role="group" data-ms-chips="l">${cyc('en', en, 'englishCycle')}${cyc('yi', yi, 'yiddishCycle')}<button type="button" class="ms-chip rb-lang rb-lang-all" data-v="" aria-pressed="true">${ctx.t('all')}</button></div></section>`);
    // Today's two cycles as compact cards (the day route's card keys), not the whole day page.
    const today = `<section class="rb-today"><h2>${t('todayTitle')}</h2>${todayBoxHtml(ctx, { cards: ['rambam3', 'rambam1'] })}</section>`;
    // Teachers, with chapters covered.
    const per = new Map<number, Set<string>>();
    for (const c of R.chaps) for (const r of c.rows) if (r.speaker_id !== null) per.set(r.speaker_id, (per.get(r.speaker_id) ?? new Set()).add(c.sid));
    const top = apart(ctx.rows).teachers.filter(([id]) => id !== null && (per.get(id)?.size ?? 0) > 0);
    const tl = top.map(([id, rs]) => {
      const href = `${ctx.base}/teachers/${id}/`;
      const l = rs[0]?.l;
      return `<li><a href="${esc(href)}"><span class="ms-person-n">${ctx.speakerHtml(id)}</span> <span class="rb-tl">${l ? ctx.t(l) : ''}</span> <span class="rb-tn"><b>${num(per.get(id as number)?.size ?? 0)}</b> / ${num(total)}</span></a></li>`;
    });
    out.push(`<section class="rb-teachers"><h2>${t('teachers')} <a class="ms-more" href="${esc(`${ctx.base}/teachers/`)}">${ctx.t('all')} →</a></h2><ul class="rb-tlist">${tl.join('')}</ul></section>`);
    const shelves = (Array.isArray(route.params?.['shelves']) ? route.params['shelves'] : []) as { href: string; label: Bilingual; where?: unknown }[];
    if (shelves.length) {
      const li = shelves.map((s) => {
        const rows = ctx.filter(ctx.rows, s.where);
        return `<li><a class="ms-door" href="${esc(ctx.base + s.href)}"><span class="ms-door-t">${ctx.b(s.label)}</span>${s.where !== undefined ? `<span class="ms-door-n">${ctx.statsHtml(rows)}</span>` : ''}</a></li>`;
      });
      out.push(`<nav class="ms-doors rb-doors"><ul>${li.join('')}</ul></nav>`);
    }
    // Close the lead column (hero, language, teachers, shelves) and set today beside it.
    out.push(`</div>${today}</div>`);
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);
    out.push(`<section class="rb-booksec"><h2>${t('books')}</h2><ol class="rb-tiles">${R.books.map((b) => tile(ctx, b)).join('')}</ol></section>`);
    return out.join('');
  },
};

function bi2(en: string, he: string): string {
  return `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
}

export default withStories(home, () => 'work:rambam');
