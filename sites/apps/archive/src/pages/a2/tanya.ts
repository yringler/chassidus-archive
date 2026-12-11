/**
 * Tanya Yomi portions on the archive's pages (pipeline d1-10, `calendar/tanya-yomi.json`,
 * `sites/docs/data-layer.md` "Tanya Yomi portions"). A portion is part of a chapter (or spans two):
 * the chapter's own classes are a superset of it, and its daily classes (`portion.r`, filed under
 * Today's Learning, `work:tanya/daily`) a subset of the chapter that is not in the chapter's `f` or
 * counts. Everything here reads `tyid`, `cycle`, `ord`, `cal`, `chapters` (sid and `part`) and `r`;
 * `from`, `until` and `unit` are never read as structure.
 *
 * - `portionsBlock`: on a chapter page, every portion inside the chapter, grouped by cycle
 *   (regular year, then leap year), each with `id="ty-<tyid>"` (the home page's today.js and the
 *   recording page link there).
 * - `partOf`: "Middle of <chapter>", the chapter linked.
 */
import type { Subject, TanyaChapter, TanyaYomiPortion } from '@tlt/data/types';
import type { Ctx, Model } from '../../build/contract';
import { TANYA_CYCLE, TANYA_PART } from '../../build/strings';
import { folds } from './secs';

/** The anchor of a portion on its chapter pages. */
export const portionId = (tyid: number): string => `ty-${tyid}`;

/** A chapter's name with its part of the book when it has one ("Likkutei Amarim · Chapter 4"): a chapter label alone ("Chapter 4") does not say which part. */
export function chapterName(ctx: Ctx, model: Model, s: Subject): string {
  const w = model.subject(s.parent);
  return (w && w.facet === 'work' && w.sid !== 'work:tanya' ? `${ctx.label(w)} · ` : '') + ctx.label(s);
}

/** "Middle of <chapter>" (`TanyaChapter.part`), the chapter linked when it has a page; `unit` as is for the Approbation (no subject). */
export function partOf(ctx: Ctx, model: Model, c: TanyaChapter, o: { full?: boolean; hash?: string } = {}): string {
  const s = model.subject(c.sid);
  const name = s ? (o.full ? chapterName(ctx, model, s) : ctx.label(s)) : ctx.text(c.unit);
  const href = s ? ctx.href(s) : null;
  return `${ctx.ui(...TANYA_PART[c.part])} ${href ? `<a href="${ctx.esc(href + (o.hash ?? ''))}">${name}</a>` : name}`;
}

/** One portion inside a chapter's block: its day(s), how much of this chapter it is, the other chapter it runs into, its classes. */
function portionEntry(ctx: Ctx, model: Model, s: Subject, p: TanyaYomiPortion): string {
  const days = p.cal.map((sid) => {
    const d = model.subject(sid);
    return d ? ctx.link(d) : ctx.esc(sid);
  });
  const here = p.chapters.find((c) => c.sid === s.sid);
  const other = p.chapters.filter((c) => c.sid !== s.sid);
  const head =
    days.join(ctx.ui(' and ', ' ו')) +
    (here ? ` · ${ctx.ui(...TANYA_PART[here.part])} ${ctx.ui('this chapter', 'הפרק')}` : '') +
    (other.length ? ` · ${ctx.ui('with', 'עם')} ${other.map((c) => partOf(ctx, model, c, { full: true })).join(', ')}` : '') +
    ` <span class="count">${p.r.length === 1 ? ctx.ui('1 class', 'שיעור אחד') : ctx.ui(`${ctx.count(p.r.length)} classes`, `${ctx.count(p.r.length)} שיעורים`)}</span>`;
  return (
    `<div class="ty" id="${portionId(p.tyid)}"><h4 class="grid-h">${head}</h4>` +
    (p.r.length ? `<ol class="recs">${p.r.map((o) => ctx.recordingRow(o)).join('')}</ol>` : '') +
    `</div>`
  );
}

/**
 * A chapter page's "Daily Tanya portions in this chapter": the portions of `by_sid[sid]`, one closed
 * fold per cycle (regular year, then leap year) with its counts, each portion
 * in cycle order (`ord`). Not counted in the chapter's total. `''` when the chapter has none (or no file).
 */
export function portionsBlock(ctx: Ctx, model: Model, s: Subject): string {
  const all = model.tanyaPortions(s.sid);
  if (!all.length) return '';
  const groups = (['regular', 'leap'] as const).map((cy) => {
    const ps = all.filter((p) => p.cycle === cy).sort((a, b) => a.ord - b.ord || a.tyid - b.tyid);
    const n = ps.reduce((t, p) => t + p.r.length, 0);
    return {
      id: `ty-${cy}`,
      head: ctx.ui(...TANYA_CYCLE[cy]),
      n,
      meta: ctx.ui(
        `${ps.length === 1 ? '1 portion' : `${ctx.count(ps.length)} portions`}, ${ctx.count(n)} classes`,
        `${ps.length === 1 ? 'קטע אחד' : `${ctx.count(ps.length)} קטעים`}, ${ctx.count(n)} שיעורים`,
      ),
      body: ps.map((p) => portionEntry(ctx, model, s, p)).join(''),
      // Closed: the chapter's own classes are what the page is for; a `#ty-` link opens its fold.
      closed: true,
    };
  });
  const rows = groups.reduce((t, g) => t + g.n, 0);
  return (
    `<section class="tanya-yomi" aria-labelledby="ty-h"><h2 id="ty-h">${ctx.ui('Daily Tanya portions in this chapter', 'התניא היומי בפרק זה')} <span class="count">${ctx.count(rows)}</span></h2>` +
    `<p class="note">${ctx.ui(
      'Each is a part of this chapter, learned on one day of the yearly Tanya Yomi cycle. Its classes are filed under Today’s Learning, not under this chapter, and are not counted in its total above.',
      'כל אחד מהם הוא חלק מהפרק, הנלמד ביום אחד במחזור השנתי של התניא היומי. השיעורים שלו מתויקים תחת הלימוד היומי, לא תחת הפרק, ואינם נכללים במספר ההקלטות שלמעלה.',
    )}</p>` +
    // Closed folds (C9), not `[data-sec]` groups: the page's index is the recordings'. `data-fold` has
    // boot.js load sections.js, which opens the fold a `#ty-<tyid>` link points into.
    `<div data-fold>${folds(ctx, groups, { level: 3, budget: 0 })}</div>` +
    `</section>`
  );
}
