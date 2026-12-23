/**
 * One maamar (`/m/:piece/`): every shiur he gave on it, run by run (lib.ts `runs`), each run in its
 * class order with an hours-heard bar. Links to the maamar's text online (`Piece.ext_url`), to
 * the same maamar in the `hemshechim` site (rows' `hemshech.maamar`) and in the `maamarim` site
 * when other teachers taught it (`Piece.speakers`).
 * Under the title, the study guide and teachers side by side on it (framework/modules/aids.ts).
 * params:
 *   others?: "/maamarim/m/:piece/"   the sister site's maamar page (key: sha256(piece_sid), 10 hex)
 *   hemshech?: "/hemshechim/:hemshech/m/:maamar/"
 */
import { createHash } from 'node:crypto';
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { subjectAids } from '../../../framework/modules/aids';
import { sections } from '../../../framework/modules/util';
import { hours } from '../../../framework/shared/format';
import { doorOf, params, pieceKey, pieceRows, pieceTitle, pieceTitleHtml, runBlock, runLabel, runs, shiurim, t2, twoCopiesNote, SEP } from './lib';

interface Data { sid: string }

const piece: ModuleDef = {
  name: 'site:piece',
  pages(route, ctx) {
    const out: PageSpec[] = [];
    for (const [sid, rows] of pieceRows(ctx)) {
      const key = pieceKey(ctx, sid);
      const door = doorOf(ctx, rows[0] as (typeof rows)[number]);
      const trail = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, ...(door ? [{ href: ctx.base + door.path, label: ctx.b(door.title ?? ctx.site.name) }] : [])];
      out.push({ path: route.path.replace(':piece', key), vars: { piece: key }, title: pieceTitle(ctx, sid), data: { sid } satisfies Data, trail });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const { sid } = page.data as Data;
    const rows = pieceRows(ctx).get(sid) ?? [];
    const pc = ctx.model.pieces.get(sid);
    const rs = runs(ctx, rows);
    const links: string[] = [];
    if (pc?.ext_url) links.push(`<a href="${esc(pc.ext_url)}" rel="noopener">${t2('The maamar’s text', 'לשון המאמר')}</a>`);
    const hm = rows.find((r) => r.hemshech?.maamar)?.hemshech;
    if (hm?.maamar && typeof p['hemshech'] === 'string') {
      links.push(`<a href="${esc((p['hemshech'] as string).replace(':hemshech', hm.hemshech).replace(':maamar', hm.maamar))}">${t2('This maamar in the Hemshechim collection, with other teachers', 'המאמר באוסף ההמשכים, עם מגידי שיעור נוספים')}</a>`);
    } else if (pc && pc.speakers.length >= 2 && typeof p['others'] === 'string') {
      const n = pc.speakers.length - 1;
      const k = createHash('sha256').update(sid).digest('hex').slice(0, 10);
      links.push(`<a href="${esc((p['others'] as string).replace(':piece', k))}">${t2(`${n} other ${n === 1 ? 'teacher' : 'teachers'} on this maamar`, `עוד ${n} מגידי שיעור על מאמר זה`)}</a>`);
    }
    const srcs = new Set(rs.map((x) => x.src));
    const sub = `${shiurim(ctx, rows)}${rs.length > 1 ? `${SEP}${rs.length} ${t2('runs', 'מהלכים')}` : ''}`;
    const out = [pageHead(ctx, pieceTitleHtml(ctx, sid), sub), subjectAids(ctx, sid)];
    if (links.length) out.push(`<p class="rm-links">${links.join(' ')}</p>`);
    if (srcs.size > 1) out.push(twoCopiesNote(ctx));
    if (rs.length === 1) out.push(runBlock(ctx, rs[0] as (typeof rs)[number]));
    else {
      out.push(sections(ctx, rs.map((x) => ({
        id: x.key,
        label: runLabel(ctx, x),
        count: x.rows.length,
        hours: hours(x.seconds),
        body: runBlock(ctx, x, { bare: true }),
      })), { index: 'none', closed: true, open: [(rs[0] as (typeof rs)[number]).key] }));
    }
    return out.join('');
  },
};
export default piece;
