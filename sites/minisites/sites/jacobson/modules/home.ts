/**
 * jacobson's home: the lecture hall's door.
 * params:
 *   course: key                the Tanya course (its next-up link and progress, from site:course)
 *   start: {title, steps: [{rid, href} | {label, href}]}   the start-here path: a step names a
 *                              recording (its title is the step's label) or carries its own label
 *   english: {title, doors: [{href, label, sub?, where}]}   the English courses; each count is its door's rows (no
 *                              total: no page holds all of them)
 *   yiddish: {title, href, where}                             the Yiddish door, its count from `where`
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { archiveHtml, speakerTotal } from '../../_lib/headline';
import { bil, course, params, progressHtml, t2 } from './lib';
import { doorRows } from './yiddish';

interface Step { rid?: string; label?: unknown; href: string }
interface Door { href: string; label: unknown; sub?: unknown; where?: unknown }

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const out: string[] = [];
    // A Yiddish listener's own way in, beside the English start (the room's title as the data's speakers say it).
    const yiP = p['yiddish'] as { title?: unknown; href?: string } | undefined;
    const yiT = bil(yiP?.title);
    const yiEntry = yiP?.href && yiT ? `<p class="jc-yi-entry"><a href="${esc(ctx.base + yiP.href)}" lang="yi" dir="rtl">${esc(yiT.he)} <span aria-hidden="true">←</span></a></p>` : '';
    out.push(`<header class="ms-hero jc-hero"><p class="jc-kicker">${t2('Classes by', 'שיעורים מאת')}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${archive ? `<p class="ms-headline">${archive}</p>` : ''}${yiEntry}</header>`);

    // Start here: the first steps of the Tanya course.
    const st = p['start'] as { title?: unknown; steps?: Step[] } | undefined;
    if (st?.steps?.length) {
      const items = st.steps.map((s, i) => {
        const r = s.rid ? ctx.model.byId.get(s.rid) : undefined;
        if (s.rid && !r) throw new Error(`jacobson home: start step rid ${s.rid} not in the data`);
        const lab = r ? `<span dir="auto">${esc(r.title.trim())}</span>` : ctx.b(bil(s.label) as Bilingual);
        const href = ctx.base + s.href + (r ? `#r${encodeURIComponent(r.id)}` : '');
        return `<li><a href="${esc(href)}"><span class="jc-step-n" aria-hidden="true">${i + 1}</span><span class="jc-step-t">${lab}</span></a></li>`;
      }).join('');
      const c = typeof p['course'] === 'string' ? course(ctx, p['course']) : null;
      out.push(`<section class="jc-start"><h2>${ctx.b(bil(st.title) ?? { en: 'Start here', he: 'התחילו כאן' })}</h2><ol class="jc-steps">${items}</ol>${c ? progressHtml(ctx, c) : ''}</section>`);
    }
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    const en = p['english'] as { title?: unknown; where?: unknown; doors?: Door[] } | undefined;
    const yi = p['yiddish'] as { title?: unknown; href: string; where?: unknown } | undefined;
    const blocks: string[] = [];
    if (en?.doors?.length) {
      // No total in the heading: no single page holds the English rows, and a count links to exactly what it counts.
      const doors = en.doors.map((d) => {
        const rows = ctx.filter(ctx.rows, d.where);
        const sub = bil(d.sub);
        return `<li><a class="ms-door jc-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(bil(d.label) as Bilingual)}</span>${sub ? `<span class="ms-door-sub">${ctx.b(sub)}</span>` : ''}<span class="ms-door-n">${ctx.statsHtml(rows)}</span></a></li>`;
      }).join('');
      blocks.push(`<section class="jc-room jc-room-en"><h2>${ctx.b(bil(en.title) as Bilingual)}</h2><nav class="ms-doors jc-doors"><ul>${doors}</ul></nav></section>`);
    }
    if (yi) {
      // The Yiddish room: its four pages as doors (the hub's own doors and counts), the room's count linking to the hub.
      const rows = ctx.filter(ctx.rows, yi.where);
      const hub = ctx.routes.find((r) => r.path === yi.href);
      const hd = (hub ? (params(hub)['doors'] ?? []) : []) as Door[];
      const doors = hd.map((d) => {
        const sub = bil(d.sub);
        return `<li><a class="ms-door jc-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(bil(d.label) as Bilingual)}</span>${sub ? `<span class="ms-door-sub">${ctx.b(sub)}</span>` : ''}<span class="ms-door-n">${ctx.statsHtml(doorRows(ctx, d.href))}</span></a></li>`;
      }).join('');
      const t = bil(yi.title) as Bilingual;
      blocks.push(`<section class="jc-room jc-room-yi"><h2><a href="${esc(ctx.base + yi.href)}"><span class="ui-en">${esc(t.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(t.he)}</span></a> <a class="jc-room-n" href="${esc(ctx.base + yi.href)}">${ctx.statsHtml(rows)}</a></h2>${doors ? `<nav class="ms-doors jc-doors"><ul>${doors}</ul></nav>` : ''}</section>`);
    }
    out.push(`<div class="jc-rooms">${blocks.join('')}</div>`);
    return out.join('');
  },
};
export default home;
