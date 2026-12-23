/**
 * `site:section` for tanya: the framework `section` (a chapter's classes, by teacher), plus the
 * daily Tanya Yomi portions that fall inside the chapter (tanya.md "Daily portions on a chapter page").
 *
 * The site's selection leaves out `work:tanya/daily`: those classes live on `yomi`, and are not
 * classes on a chapter but on a day's portion, which is a part of one (or the end of one and the
 * start of the next). So a chapter page lists them in a block of their own, under the chapter's
 * classes, labelled as parts of the chapter and kept out of the page's counts and the hero:
 * - from `tanyaYomi.by_sid[<chapter sid>]` (data-layer.md "Tanya Yomi portions"); a build without
 *   `calendar/tanya-yomi.json` shows no block;
 * - grouped by cycle (regular year, then leap year), each a closed group with its count;
 * - one entry per portion (`id="ty-<tyid>"`, the anchor the archive and home link to), in `ord`
 *   order, headed by its day(s) (`portion.cal`, linked to that day on yomi through
 *   `params.portions.day`, `:cal` ← the day key MM-DD as yomi's `today` module makes it), the
 *   part of this chapter it is, and the other chapter it spans; its classes are `portion.r`.
 * The block goes on the chapter's first page (and on an outline's top page), with a link to it
 * under the page head.
 * Params: those of `section`, and `portions?: { day?: "/yomi/d/:cal/" }`.
 */
import type { RecordingDetail, Subject, TanyaYomiPortion } from '@tlt/data/types';
import { afterPageHead, bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import section from '../../../framework/modules/section/index';
import { dayHtml, group } from '../../../framework/modules/util';
import { keyOf } from '../../../framework/modules/today/index';
import { partHtml, portionId, portionsOf, workOf } from '../../../framework/modules/tanya';
import { FOLLOW } from '../../../framework/shared/follow';
import { textHref } from './text';
import { num } from '../../../framework/shared/format';

interface Data { sid?: string; extra?: unknown }

/** This site's page for a chapter sid (its work's `site:section` route), or null. */
function chapterHref(ctx: SiteCtx, sid: string): string | null {
  const s: Subject | undefined = ctx.subject(sid);
  const w = s ? workOf(ctx, s) : undefined;
  if (!w) return null;
  const r = ctx.routes.find((x) => x.module === 'site:section' && x.params?.['work'] === w.sid);
  return r ? ctx.base + r.path.replace(':n', ctx.sectionKey(sid)) : null;
}

function portionEntry(ctx: SiteCtx, sid: string, p: TanyaYomiPortion, dayTpl: string | null): string {
  const days = p.cal.map((c) => {
    const label = dayHtml(ctx, c);
    return dayTpl ? `<a href="${esc(dayTpl.replace(':cal', keyOf(ctx, 'day', c)))}">${label}</a>` : label;
  }).join(' <span aria-hidden="true">+</span> ');
  const mine = p.chapters.find((c) => c.sid === sid);
  const others = p.chapters.filter((c) => c.sid !== sid);
  const here = mine ? partHtml(ctx, mine) : '';
  const also = others.map((c) => `${ctx.t('alsoSpans')} ${partHtml(ctx, c, c.sid ? chapterHref(ctx, c.sid) : null)}`).join(' ');
  const rows = p.r.map((o) => ctx.model.rows[o]).filter((r): r is RecordingDetail => !!r);
  const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
  return `<div class="ms-portion" id="${portionId(p.tyid)}"><h4 class="ms-portion-h">${days}${here ? sep + here : ''}${also ? sep + also : ''}</h4>${ctx.list(rows, { toolbar: false })}</div>`;
}

function portionsBlock(ctx: SiteCtx, sid: string, dayTpl: string | null): string {
  const ps = portionsOf(ctx, sid);
  if (!ps.length) return '';
  const body = (['regular', 'leap'] as const).map((cy) => {
    const mine = ps.filter((p) => p.cycle === cy);
    if (!mine.length) return '';
    const n = mine.reduce((a, p) => a + p.r.length, 0);
    return group(ctx.t(cy === 'leap' ? 'leapYear' : 'regularYear'), mine.map((p) => portionEntry(ctx, sid, p, dayTpl)).join(''), { open: false, count: n, id: `ty-${cy}`, level: 3 });
  }).join('');
  return `<section class="ms-portions" id="tanya-yomi" data-ms-queue><h2>${ctx.t('tanyaPortionsH')}</h2><p class="ms-note">${ctx.t('tanyaPortionsNote')}</p>${body}</section>`;
}

const tanyaSection: ModuleDef = {
  name: 'site:section',
  pages: (route, ctx) => section.pages(route, ctx),
  render(page, route, ctx) {
    let html = section.render(page, route, ctx);
    const d = (page.data ?? {}) as Data;
    const sid = typeof d.sid === 'string' ? d.sid : typeof d.extra === 'string' ? d.extra : null;
    if (!sid) return html;
    const text = textHref(ctx, sid);
    if (text) html = afterPageHead(html, `<p class="tn-opentext"><a class="ms-btn" href="${esc(text)}">${bi(FOLLOW.openText[0], FOLLOW.openText[1])}</a></p>`);
    // the chapter's first page (or an outline's top page) only
    if (page.path !== route.path.replace(':n', ctx.sectionKey(sid))) return html;
    const p = (route.params ?? {}) as { portions?: { day?: string } };
    const block = portionsBlock(ctx, sid, p.portions?.day ?? null);
    if (!block) return html;
    const n = portionsOf(ctx, sid).reduce((a, x) => a + x.r.length, 0);
    const link = `<p class="ms-note"><a href="#tanya-yomi">${ctx.t('tanyaPortionsH')}</a> <span class="ms-n">${num(n)}</span></p>`;
    const h = html.indexOf('</header>');
    let out = h < 0 ? html : html.slice(0, h + 9) + link + html.slice(h + 9);
    const at = out.lastIndexOf('<nav class="ms-sibs"');
    out = at < 0 ? out + block : out.slice(0, at) + block + out.slice(at);
    return out;
  },
};
export default tanyaSection;
