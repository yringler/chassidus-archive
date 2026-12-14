/**
 * reb-fishel's home: the hero (his archive-wide total, this collection's count), then the page
 * split down the middle into his two languages, each with its courses as ledger lines (count and
 * hours from the build, each count opening exactly its rows) and where to start; "continue
 * listening" under both.
 *
 * params:
 *   courses: { tanya_series, dm_series, folder_unit, sichos_unit }   (read by lib.ts `conf`)
 *   sides: [{ key: "yi" | "en", title: {he,en}, sub?: {he,en}, dir: "rtl" | "ltr",
 *             doors: [{ course, href, label: {he,en}, sub?: {he,en} }],
 *             start?: [{ href, label: {he,en}, sub?: {he,en} }] }]
 * Every course with rows must have a door (the build fails otherwise), so the doors add up to the
 * site's total.
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { archiveHtml, heroLines, speakerTotal } from '../../_lib/headline';
import { ledgerLine, params, rowsOf, t2, type Course } from './lib';

interface Door { course: Course; href: string; label: Bilingual; sub?: Bilingual }
interface Start { href: string; label: Bilingual; sub?: Bilingual }
interface Side { key: string; title: Bilingual; sub?: Bilingual; dir: 'rtl' | 'ltr'; doors: Door[]; start?: Start[] }

const ALL: Course[] = ['weekly', 'folder', 'farbrengens', 'tanya', 'dm', 'more', 'maamarim', 'sichos'];

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    const sides = (params(route)['sides'] ?? []) as Side[];
    const doors = new Set(sides.flatMap((s) => s.doors.map((d) => d.course)));
    for (const c of ALL) if (rowsOf(ctx, c).length && !doors.has(c)) throw new Error(`reb-fishel: course "${c}" has ${rowsOf(ctx, c).length} rows and no door on the home page`);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const sides = (params(route)['sides'] ?? []) as Side[];
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const hero = `<header class="ms-hero rf-hero"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${heroLines(ctx, archive, ctx.rows, false)}</header>`;
    const cols = sides.map((s) => {
      const doors = s.doors.map((d) => ledgerLine(ctx, ctx.b(d.label), rowsOf(ctx, d.course), ctx.base + d.href, d.sub ? ctx.b(d.sub) : undefined)).join('');
      const start = (s.start ?? []).map((x) => `<li><a href="${esc(ctx.base + x.href)}"><span class="rf-start-t">${ctx.b(x.label)}</span>${x.sub ? `<span class="rf-l-sub">${ctx.b(x.sub)}</span>` : ''}</a></li>`).join('');
      const rows = s.doors.flatMap((d) => rowsOf(ctx, d.course));
      return `<section class="rf-side rf-side-${esc(s.key)}" dir="${s.dir}" aria-labelledby="side-${esc(s.key)}">
<h2 id="side-${esc(s.key)}">${ctx.b(s.title)}</h2>${s.sub ? `<p class="rf-side-sub">${ctx.b(s.sub)}</p>` : ''}<p class="rf-side-n">${ctx.statsHtml(rows)}</p>
<ol class="rf-ledger rf-doors">${doors}</ol>${start ? `<h3>${t2('Start here', 'להתחיל כאן')}</h3><ul class="rf-start">${start}</ul>` : ''}</section>`;
    }).join('');
    const cont = `<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    return `${hero}<div class="rf-split">${cols}</div>${cont}`;
  },
};
export default home;
