/**
 * The hemshech as he taught it: his maamarim in the hemshech's order (the data's hemshechim.json
 * `maamarim[]`, placed by each row's `hemshech.maamar`), each with its number in the hemshech, and
 * the numbers he has no shiurim on stated, with a link to the Hemshechim collection for them.
 * params:
 *   hemshech: "samach-vav"     `Hemshech.key`
 *   where: expr                the door's rows
 *   door: true
 *   others?: "/hemshechim/samach-vav/"   the sister site's page for the hemshech
 *   intro?: {he,en}
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Bilingual, Hemshech, RecordingDetail } from '@tlt/data/types';
import { DATA_FILES } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { params, pieceHref, pieceRows, pieceTitleHtml, shiurim, t2, twoCopiesNote, SEP } from './lib';

function load(ctx: SiteCtx, key: string): Hemshech | null {
  return ctx.cache(`rm:hemshech:${key}`, () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    if (!existsSync(p)) return null;
    return (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]).find((h) => h.key === key) ?? null;
  });
}

/**
 * "2–6, 9, 10" from sorted numbers. Each range is isolated left-to-right (`<bdi dir="ltr">`) and
 * the list itself follows the page's direction, so a Hebrew reader meets 2–6 first.
 */
function ranges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length; ) {
    let j = i;
    while (j + 1 < ns.length && (ns[j + 1] as number) === (ns[j] as number) + 1) j++;
    if (j - i >= 2) out.push(`${ns[i]}–${ns[j]}`);
    else out.push(...ns.slice(i, j + 1).map(String));
    i = j + 1;
  }
  return out.map((x) => `<bdi dir="ltr">${x}</bdi>`).join(', ');
}

const hemshech: ModuleDef = {
  name: 'site:hemshech',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, route, ctx) {
    const p = params(route);
    const key = String(p['hemshech']);
    const h = load(ctx, key);
    const rows = ctx.filter(ctx.rows, p['where']);
    const order = h?.maamarim ?? [];
    const at = new Map(order.map((m, i) => [m.key, i]));
    // Rows by the hemshech maamar they are placed at, then by piece.
    const placed = new Map<number, Map<string, RecordingDetail[]>>();
    const unplaced: RecordingDetail[] = [];
    for (const r of rows) {
      const i = r.hemshech?.hemshech === key && r.hemshech.maamar ? at.get(r.hemshech.maamar) : undefined;
      if (i === undefined || !r.piece_sid) {
        unplaced.push(r);
        continue;
      }
      const m = placed.get(i) ?? new Map<string, RecordingDetail[]>();
      m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
      placed.set(i, m);
    }
    const ids = new Set(rows.map((r) => r.id));
    const items: string[] = [];
    for (const i of [...placed.keys()].sort((a, b) => a - b)) {
      const m = order[i];
      for (const [sid, rs] of placed.get(i) ?? []) {
        const all = pieceRows(ctx).get(sid) ?? [];
        if (all.length !== rs.length || !all.every((r) => ids.has(r.id))) throw new Error(`reb-meilich ${route.path}: maamar ${sid} is split across hemshech places or doors`);
        const href = pieceHref(ctx, sid);
        const when = m?.when ? `<span class="rm-when">${ctx.b(m.when)}${m.year ? ` <span class="ui-he" lang="he" dir="rtl">${hebYear(m.year)}</span><span class="ui-en">${m.year}</span>` : ''}</span>` : '';
        const t = `<span class="rm-pos" aria-label="${i + 1}">${num(i + 1)}</span><span class="rm-cat-main">${href ? `<a href="${esc(href)}">${pieceTitleHtml(ctx, sid)}</a>` : pieceTitleHtml(ctx, sid)}${m?.en ? ` <span class="rm-alt ui-en">${esc(m.en)}</span>` : ''} <span class="rm-cat-n">${shiurim(ctx, rs)}</span>${when}</span>`;
        items.push(`<li class="rm-hem-i">${t}</li>`);
      }
    }
    const have = [...placed.keys()].map((i) => i + 1);
    const missing = order.map((_, i) => i + 1).filter((n) => !have.includes(n));
    const others = typeof p['others'] === 'string' ? `<a href="${esc(p['others'] as string)}">${t2('The whole hemshech, with every teacher', 'כל ההמשך, עם כל מגידי השיעור')}</a>` : '';
    const gaps = order.length
      ? `<p class="rm-gaps">${t2(`He has shiurim on ${have.length} of the hemshech’s ${order.length} maamarim. Not here: nos.`, `יש לו שיעורים על ${have.length} מתוך ${order.length} מאמרי ההמשך. אינם כאן: מס'`)} ${ranges(missing)}. ${others}</p>`
      : '';
    const intro = p['intro'] ? `<p class="rm-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const sub = `${num(items.length)} ${t2('maamarim', 'מאמרים')}${SEP}${shiurim(ctx, rows)}`;
    const loose = unplaced.length ? `<div class="rm-loose"><p class="rm-loose-h">${t2('Not placed in the hemshech in the data', 'בנתונים אינם משויכים למקום בהמשך')} <span class="rm-cat-n">${shiurim(ctx, unplaced)}</span></p>${ctx.list(unplaced)}</div>` : '';
    return `${pageHead(ctx, ctx.b(page.title), sub)}${intro}${gaps}${twoCopiesNote(ctx)}<ol class="rm-cat rm-hem">${items.join('')}</ol>${loose}`;
  },
};
export default hemshech;
