/**
 * jacobson's home: the lecture hall's door.
 * params:
 *   course: key                the Tanya course (its next-up link and progress, from site:course)
 *   start: {title, steps: [{stop} | {label, href}]}   the start-here path: `{stop: "intro"}` is one step
 *                              per taped lesson of that part of the course (`lesson.key`; the step's
 *                              label is its first side's title, linking to that row), or a step carries
 *                              its own label and href
 *   english: {title, doors: [{href, label, sub?, where}]}   the English courses; each count is its door's rows (no
 *                              total: no page holds all of them)
 *   rooms: [{title, href, entry?}]   the other rooms, in order: each a `site:room` hub (its doors shown here with their
 *                              counts, its total linking to it); `entry` is the text of its own way in beside the hero
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { archiveHtml, speakerTotal } from '../../_lib/headline';
import { bil, course, params, progressHtml, t2 } from './lib';
import { doorRows } from './room';

interface Step { stop?: string; label?: unknown; href?: string }
interface Door { href: string; label: unknown; sub?: unknown; where?: unknown }
interface Room { title: Bilingual; href: string; entry?: { lang: string; text: string } }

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
    // A Yiddish or Hebrew listener's own way in, beside the English start.
    const rooms = (p['rooms'] ?? []) as Room[];
    const entries = rooms.filter((r) => r.entry).map((r) => `<a href="${esc(ctx.base + r.href)}" lang="${esc(r.entry?.lang ?? 'he')}" dir="rtl">${esc(r.entry?.text ?? '')} <span aria-hidden="true">←</span></a>`).join(' ');
    const yiEntry = entries ? `<p class="jc-yi-entry">${entries}</p>` : '';
    out.push(`<header class="ms-hero jc-hero"><p class="jc-kicker">${t2('Classes by', 'שיעורים מאת')}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${archive ? `<p class="ms-headline">${archive}</p>` : ''}${yiEntry}</header>`);

    // Start here: the first steps of the Tanya course.
    const st = p['start'] as { title?: unknown; steps?: Step[] } | undefined;
    if (st?.steps?.length) {
      const c = typeof p['course'] === 'string' ? course(ctx, p['course']) : null;
      // `{stop}` steps: the stop's lessons, each at its first side.
      const flat: { lab: string; href: string }[] = st.steps.flatMap((s) => {
        if (!s.stop) return [{ lab: ctx.b(bil(s.label) as Bilingual), href: ctx.base + (s.href ?? '/') }];
        const stop = c?.stops.find((x) => x.key === s.stop);
        if (!stop) throw new Error(`jacobson home: start step stop ${s.stop} is not a part of the course`);
        const seen = new Set<string>();
        return stop.rows.filter((r) => {
          const k = r.lesson?.key ?? r.id;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }).map((r) => ({ lab: `<span dir="auto">${esc(r.title.trim())}</span>`, href: `${ctx.base}${stop.path}#r${encodeURIComponent(r.id)}` }));
      });
      const items = flat.map((s, i) => `<li><a href="${esc(s.href)}"><span class="jc-step-n" aria-hidden="true">${i + 1}</span><span class="jc-step-t">${s.lab}</span></a></li>`).join('');
      out.push(`<section class="jc-start"><h2>${ctx.b(bil(st.title) ?? { en: 'Start here', he: 'התחילו כאן' })}</h2><ol class="jc-steps">${items}</ol>${c ? progressHtml(ctx, c) : ''}</section>`);
    }
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    const en = p['english'] as { title?: unknown; where?: unknown; doors?: Door[] } | undefined;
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
    for (const room of rooms) {
      // A room: its pages as doors (the hub's own doors and counts), the room's count linking to the hub.
      const hub = ctx.routes.find((r) => r.path === room.href);
      if (!hub) throw new Error(`jacobson home: no route ${room.href}`);
      const rows = ctx.filter(ctx.rows, params(hub)['where']);
      const doors = ((params(hub)['doors'] ?? []) as Door[]).map((d) => {
        const sub = bil(d.sub);
        return `<li><a class="ms-door jc-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(bil(d.label) as Bilingual)}</span>${sub ? `<span class="ms-door-sub">${ctx.b(sub)}</span>` : ''}<span class="ms-door-n">${ctx.statsHtml(doorRows(ctx, d.href))}</span></a></li>`;
      }).join('');
      blocks.push(`<section class="jc-room"><h2><a href="${esc(ctx.base + room.href)}">${ctx.b(room.title)}</a> <a class="jc-room-n" href="${esc(ctx.base + room.href)}">${ctx.statsHtml(rows)}</a></h2>${doors ? `<nav class="ms-doors jc-doors"><ul>${doors}</ul></nav>` : ''}</section>`);
    }
    out.push(`<div class="jc-rooms">${blocks.join('')}</div>`);
    return out.join('');
  },
};
export default home;
