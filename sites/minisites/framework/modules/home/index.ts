/**
 * home: hero, "continue listening", doors, featured shelves, a teachers strip.
 * params:
 *   doors?:   [{ href: "/likkutei-amarim/", label: {he,en}, sub?: {he,en}, where?: expr, hide_empty?: true }]  (count from `where`; hide_empty: no door while it selects nothing)
 *   shelves?: [{ title: {he,en}, where?: expr, sort?: "ordinal"|"recent"|"duration", limit?: 8, href?: "/…/" }]
 *   people?:  number of teachers in the strip (0 = none; default 0)
 *   continue?: false to drop the "continue listening" block
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../shared/format';
import { bool, apart, numParam, type Params } from '../util';

interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown; hide_empty?: boolean }
interface ShelfP { title: Bilingual; where?: unknown; sort?: string; limit?: number; href?: string }

function sortRows(rows: RecordingDetail[], sort: string | undefined): RecordingDetail[] {
  const r = [...rows];
  if (sort === 'recent') r.sort((a, b) => (b.year[0] ?? '').localeCompare(a.year[0] ?? '') || b.o - a.o);
  else if (sort === 'duration') r.sort((a, b) => (b.duration_s ?? 0) - (a.duration_s ?? 0));
  return r;
}

const home: ModuleDef = {
  name: 'home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const out: string[] = [];
    out.push(`<header class="ms-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${ctx.statsHtml(ctx.rows, true)}</p></header>`);
    if (bool(p, 'continue', true)) {
      out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);
    }
    const doors = (Array.isArray(p['doors']) ? p['doors'] : []) as Door[];
    if (doors.length) {
      const cells = doors.map((d) => {
        const rows = ctx.filter(ctx.rows, d.where);
        if (d.hide_empty && !rows.length) return '';
        const stats = d.where !== undefined && rows.length ? `<span class="ms-door-n">${ctx.statsHtml(rows)}</span>` : '';
        const sub = d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : '';
        return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${sub}${stats}</a></li>`;
      });
      out.push(`<nav class="ms-doors"><ul>${cells.join('')}</ul></nav>`);
    }
    const shelves = (Array.isArray(p['shelves']) ? p['shelves'] : []) as ShelfP[];
    for (const s of shelves) {
      const rows = sortRows(ctx.filter(ctx.rows, s.where), s.sort).slice(0, s.limit ?? 8);
      if (!rows.length) continue;
      const more = s.href ? ` <a class="ms-more" href="${esc(ctx.base + s.href)}">${ctx.t('all')} →</a>` : '';
      out.push(`<section class="ms-shelf-mini"><h2>${ctx.b(s.title)}${more}</h2>${ctx.list(rows)}</section>`);
    }
    const nPeople = numParam(p, 'people', 0);
    if (nPeople > 0) {
      const top = apart(ctx.rows).teachers.filter(([id]) => id !== null).slice(0, nPeople);
      if (top.length) {
        const items = top.map(([id, rs]) => {
          const href = ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(id) });
          const inner = `<span class="ms-person-n">${ctx.speakerHtml(id)}</span> <span class="ms-n">${num(rs.length)}</span>`;
          return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
        });
        out.push(`<section class="ms-strip"><h2>${ctx.t('teachers')}</h2><ul>${items.join('')}</ul></section>`);
      }
    }
    return out.join('');
  },
};
export default home;
