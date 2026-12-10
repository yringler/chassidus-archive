/**
 * maamarim's week page, one per parsha of the luach (path var `:parsha`, the parsha's
 * section key): the maamarim tied to that week's parsha (both parshiyos in a double week) and
 * to the coming occasion (the first date ahead that a maamar here is tied to). site.json's `today` names this route, so the Worker's
 * /maamarim/today and the home page's "this week" box (the framework's `data-ms-today`
 * loader, which reads `[data-ms-today-content]`) land on the visitor's week.
 * A maamar belongs to a parsha or an occasion when any of its recordings carries it.
 */
import type { Sid } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import type { DayCopy } from '../../../build/derive';
import { dayHtml } from '../../../framework/modules/util';
import { entry, pieces, s, sortKey, type PieceInfo } from './lib';

/** Maamarim a date needs to count as "the coming occasion". */
const MIN_OCC = 3;

interface WeekData { parsha: Sid; parshiyos: Sid[]; day: DayCopy }

function weeks(ctx: SiteCtx): WeekData[] {
  return ctx.cache('maamarim:weeks', () => {
    const seen = new Map<Sid, WeekData>();
    for (const d of ctx.days) {
      const p = d.parsha[0];
      if (!p || seen.has(p)) continue;
      seen.set(p, { parsha: p, parshiyos: [...d.parsha], day: d });
    }
    return [...seen.values()];
  });
}

function list(ctx: SiteCtx, ps: PieceInfo[]): string {
  const sorted = ps.sort((a, b) => b.speakers.length - a.speakers.length || b.rows.length - a.rows.length || sortKey(a.label).localeCompare(sortKey(b.label), 'he'));
  return `<ul lang="he" dir="rtl" class="cat-list cat-cols">${sorted.map((p) => entry(ctx, p, { owner: true })).join('')}</ul>`;
}

/**
 * The first date from the week's first day on (within eight weeks) that at least MIN_OCC
 * maamarim here are tied to: a day or named day in any of its recordings' `cal` (said on it, or about it).
 * The luach's own `next_occ` counts every occasion in the archive, many with no maamar.
 */
function comingOccasion(ctx: SiteCtx, from: DayCopy): { d: string; sid: Sid } | null {
  const tied = ctx.cache('maamarim:cal-sids', () => {
    const n = new Map<Sid, number>();
    for (const p of pieces(ctx).values()) {
      const cs = new Set(p.rows.flatMap((r) => r.cal).filter((c) => !/^cal:\d\d$/.test(c)));
      for (const c of cs) n.set(c, (n.get(c) ?? 0) + 1);
    }
    return new Map([...n.entries()].filter(([, k]) => k >= MIN_OCC));
  });
  const i = ctx.days.findIndex((d) => d.d === from.d);
  for (let j = Math.max(0, i); j < Math.min(ctx.days.length, i + 56); j++) {
    const d = ctx.days[j] as DayCopy;
    const hit = [...d.named, d.cal].filter((x) => tied.has(x)).sort((a, b) => (tied.get(b) ?? 0) - (tied.get(a) ?? 0))[0];
    if (hit) return { d: d.d, sid: hit };
  }
  return null;
}

function occHtml(ctx: SiteCtx, sid: Sid): string {
  return /^cal:\d\d-\d\d$/.test(sid) ? dayHtml(ctx, sid) : ctx.subjectHtml(sid);
}

const week: ModuleDef = {
  name: 'site:week',
  pages(route, ctx) {
    return weeks(ctx).map((w) => {
      const s0 = ctx.subject(w.parsha);
      return { path: route.path.replace(':parsha', ctx.sectionKey(w.parsha)), vars: { parsha: ctx.sectionKey(w.parsha) }, title: { en: s0?.label_en ?? w.parsha, he: s0?.label_he ?? w.parsha }, data: w };
    });
  },
  render(page, _route, ctx) {
    const w = page.data as WeekData;
    const all = [...pieces(ctx).values()];
    const onParsha = all.filter((p) => p.parsha.some((x) => w.parshiyos.includes(x)));
    const title = w.parshiyos.map((x) => ctx.subjectHtml(x)).join(' – ');
    const out: string[] = [];
    out.push(`<section class="wk-part"><h3>${s('onParsha')}: ${title}</h3>${onParsha.length ? list(ctx, onParsha) : `<p class="ms-note">${s('noneWeek')}</p>`}</section>`);
    const occ = comingOccasion(ctx, w.day);
    if (occ) {
      const onOcc = all.filter((p) => p.rows.some((r) => r.cal.includes(occ.sid)));
      const when = ctx.days.find((d) => d.d === occ.d);
      out.push(`<section class="wk-part"><h3>${s('coming')}: ${occHtml(ctx, occ.sid)}${when ? ` <span class="ms-n">(${ctx.b(when.hd)})</span>` : ''}</h3>${onOcc.length ? list(ctx, onOcc) : `<p class="ms-note">${s('noneWeek')}</p>`}</section>`);
    }
    const home = `<p class="ms-note"><a href="${esc(ctx.base)}/"><span class="ms-arr" aria-hidden="true">←</span> ${ctx.b(ctx.site.name)}</a></p>`;
    return `${home}<div data-ms-today-content>${pageHead(ctx, title, s('thisWeek'))}${out.join('')}</div>`;
  },
};
export default week;
