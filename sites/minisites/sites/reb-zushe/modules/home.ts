/**
 * reb-zushe's home: hero and "continue listening" (framework `home`), a line on what a course
 * is, the doors, "start here", and the courses under occasion headings.
 * params:
 *   what?:  {he,en}                 the line under the hero
 *   doors?: [{href, label, sub?, where?, courses?: "only" | "none", occasion?: true, kind?: "summary" | "other"}]
 *           counts: `where` over the selection; `courses` keeps only course rows / drops them;
 *           `occasion` keeps rows with an occasion; `kind` keeps the summaries / drops them (lib `byKind`)
 *   start?: {title, items: [{unit?: id, row?: id, note: {he,en}, then?: [unit ids]}]}   hand-picked, a draft for owner review;
 *           `then` names the courses to go on to, each linked to its page
 *   by_occasion?: {title}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { secId, sections, type Sec } from '../../../framework/modules/util';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { num } from '../../../framework/shared/format';
import { byKind, cardList, courseCard, courseHref, courseIds, courses, occasions, occasionsOf, occHref, oneTeacher, params, pieceName, SEP, type Params } from './lib';

interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown; courses?: 'only' | 'none'; occasion?: boolean; kind?: 'summary' | 'other' }
interface Start { title?: Bilingual; items?: { unit?: number; row?: string; note: Bilingual; then?: number[] }[] }

export function doorRows(ctx: SiteCtx, d: { where?: unknown; courses?: 'only' | 'none'; occasion?: boolean; kind?: 'summary' | 'other' }): RecordingDetail[] {
  const ids = courseIds(ctx);
  let rows = byKind(ctx.filter(ctx.rows, d.where), d.kind);
  if (d.courses === 'only') rows = rows.filter((r) => ids.has(r.id));
  if (d.courses === 'none') rows = rows.filter((r) => !ids.has(r.id));
  if (d.occasion) rows = rows.filter((r) => occasionsOf(ctx, r).length > 0);
  return rows;
}

function doorsHtml(ctx: SiteCtx, p: Params): string {
  const doors = (Array.isArray(p['doors']) ? p['doors'] : []) as Door[];
  if (!doors.length) return '';
  const cells = doors.map((d) => {
    const rows = doorRows(ctx, d);
    const sub = d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : '';
    return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${sub}<span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>`;
  });
  return `<nav class="ms-doors rz-doors"><ul>${cells.join('')}</ul></nav>`;
}

function startHtml(ctx: SiteCtx, s: Start | undefined): string {
  if (!s?.items?.length) return '';
  const cs = new Map(courses(ctx).map((c) => [c.uid, c]));
  const items = s.items.map((it, i) => {
    const n = `<span class="rz-step" aria-hidden="true">${i + 1}</span>`;
    if (it.unit !== undefined) {
      const c = cs.get(it.unit);
      if (!c) throw new Error(`reb-zushe home: start unit ${it.unit} is not a course`);
      const then = (it.then ?? []).map((u) => {
        const t = cs.get(u);
        const h = courseHref(ctx, u);
        if (!t || !h) throw new Error(`reb-zushe home: start "then" unit ${u} is not a course`);
        return `<a href="${esc(h)}">${pieceName(ctx, t.piece, t.unit?.title ?? String(u))}</a> <span class="ms-n">${num(t.rows.length)}</span>`;
      });
      const thenHtml = then.length ? `<p class="rz-start-then">${ctx.b({ en: 'Then: ', he: 'ואחר כך: ' })}${then.join(SEP)}</p>` : '';
      return `<li class="rz-start-i">${n}<div><p class="rz-start-note">${ctx.b(it.note)}</p><ol class="rz-cards">${courseCard(ctx, c)}</ol>${thenHtml}</div></li>`;
    }
    const r = it.row ? ctx.model.byId.get(it.row) : undefined;
    if (!r || !ctx.rows.includes(r)) throw new Error(`reb-zushe home: start row ${it.row} is not in the selection`);
    return `<li class="rz-start-i">${n}<div><p class="rz-start-note">${ctx.b(it.note)}</p>${ctx.list([r], { toolbar: false })}</div></li>`;
  });
  return `<section class="rz-start"><h2>${ctx.b(s.title ?? { en: 'Start here', he: 'להתחיל כאן' })}</h2><ol class="rz-start-l">${items.join('')}</ol></section>`;
}

function byOccasionHtml(ctx: SiteCtx, title: Bilingual | undefined): string {
  const cs = courses(ctx);
  // One closed group per occasion (all closed: the home stays within two screens): its courses, and a link to the occasion's
  // page, which also holds the single classes tagged to it (the count is all of them).
  const secs: Sec[] = [];
  for (const [sid, rows] of occasions(ctx)) {
    const mine = cs.filter((c) => c.occ === sid);
    if (!mine.length) continue;
    const href = occHref(ctx, sid);
    const link = href ? `<a href="${esc(href)}">${ctx.b({ en: 'Everything for ', he: 'הכל ל' })}${ctx.subjectHtml(sid)}: ${ctx.statsHtml(rows)} <span class="rz-arr" aria-hidden="true">→</span></a>` : '';
    secs.push({ id: secId('o-', ctx.subject(sid)?.slug ?? sid), label: ctx.subjectHtml(sid), count: mine.reduce((a, c) => a + c.rows.length, 0), hours: ctx.stats(mine.flatMap((c) => c.rows)).h, body: cardList(ctx, mine), links: link });
  }
  const all = ctx.href('site:courses');
  const more = all ? ` <a class="ms-more" href="${esc(all)}">${ctx.b({ en: 'By sefer', he: 'לפי ספר' })} <span class="rz-arr" aria-hidden="true">→</span></a>` : '';
  return `<section class="rz-home-courses"><h2>${ctx.b(title ?? { en: 'The courses, by occasion', he: 'הקורסים, לפי זמן' })}${more}</h2>${sections(ctx, secs, { closed: true, index: 'none' })}</section>`;
}

const rzHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const p = params(route);
    const sp = ctx.rows[0]?.speaker_id ?? null;
    // The archive-wide line only when it says more than this collection's (it does not when all his rows are here).
    const tot = sp !== null ? speakerTotal(ctx, sp) : null;
    const archive = sp !== null && tot && tot.recordings !== ctx.rows.length ? archiveHtml(ctx, ctx.speakerHtml(sp), tot, false) : '';
    const base = home.render(page, { ...route, params: { continue: true } }, ctx);
    let html = oneTeacher(ctx, swapHeroStats(ctx, base, heroLines(ctx, archive, ctx.rows, false)));
    const what = p['what'] ? `<p class="rz-what">${ctx.b(p['what'] as Bilingual)}</p>` : '';
    const at = html.indexOf('</header>');
    html = at < 0 ? what + html : html.slice(0, at + 9) + what + html.slice(at + 9);
    const bo = p['by_occasion'] as { title?: Bilingual } | undefined;
    return html + doorsHtml(ctx, p) + startHtml(ctx, p['start'] as Start | undefined) + byOccasionHtml(ctx, bo?.title);
  },
};
export default rzHome;
