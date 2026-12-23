/**
 * `/maamarim/:book/:piece/`: one maamar of a year that he taught in two or more classes: the
 * parts in class order (`units[].ord`) labelled by `part_no`, with hours; "read the maamar"
 * (`pieces.json` `ext_url`); "+N other teachers" (the `maamarim` collection's page for it);
 * prev / next among the year's maamarim of several parts, in the year page's order.
 * params: where, others? (as `site:book`)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { subjectAids } from '../../../framework/modules/aids';
import { othersLink } from '../../reb-yoel/modules/maamarim';
import { bookFullTitle, books, byPlace, maamarim, params, pieceKey, pieceOrd, placeTag, progress, SEP, type Book, type Maamar } from './lib';
import { resolved } from './doors';

interface Data { book: string; sid: string }

/** The book's maamarim of several parts, in the order the year page shows them. */
function multi(ctx: SiteCtx, b: Book): Maamar[] {
  return ctx.cache(`fk:multi:${b.key}`, () => {
    const { pieces } = maamarim(ctx, b.rows);
    const ordered = b.key === 'melukat'
      ? b.vols.flatMap((v) => pieces.filter((m) => m.rows.some((r) => r.section.includes(v)) && !b.vols.slice(0, b.vols.indexOf(v)).some((w) => m.rows.some((r) => r.section.includes(w))))).concat(pieces.filter((m) => !m.rows.some((r) => r.section.some((s) => b.vols.includes(s)))))
      : byPlace(ctx, pieces, (m) => m.rows, (m) => pieceOrd(ctx, m)).flatMap((g) => g.items);
    return ordered.filter((m) => m.rows.length > 1);
  });
}

const maamar: ModuleDef = {
  name: 'site:maamar',
  pages(route, ctx) {
    const out = [];
    for (const b of books(ctx, params(resolved(ctx, route))['where'])) {
      for (const m of multi(ctx, b)) {
        const key = pieceKey(ctx, m.sid);
        out.push({ path: route.path.replace(':book', b.key).replace(':piece', key), vars: { book: b.key, piece: key }, title: { he: m.label, en: m.label }, data: { book: b.key, sid: m.sid } as Data });
      }
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(resolved(ctx, route));
    const d = page.data as Data;
    const b = books(ctx, p['where']).find((x) => x.key === d.book) as Book;
    const list = multi(ctx, b);
    const i = list.findIndex((m) => m.sid === d.sid);
    const m = list[i] as Maamar;
    const pc = ctx.model.pieces.get(m.sid);
    const tag = placeTag(ctx, m.rows);
    const where = tag ? `${SEP}${ctx.b({ en: tag[0], he: tag[1] })}` : '';
    const sub = `${ctx.b(bookFullTitle(ctx, b))}${where}${SEP}${ctx.statsHtml(m.rows)}`;
    const links: string[] = [];
    if (pc?.ext_url) links.push(`<a class="fk-read" href="${esc(pc.ext_url)}" rel="noopener" target="_blank">${ctx.b({ en: 'Read the maamar', he: 'המאמר בפנים' })}</a>`);
    const oth = othersLink(ctx, p, m.sid);
    if (oth) links.push(oth);
    const line = links.length ? `<p class="fk-links">${links.join(' ')}</p>` : '';
    const elsewhere = pc && pc.r.length > m.rows.length ? `<p class="fk-note">${ctx.b({ en: 'Only his classes on it in this year\'s book are listed here.', he: 'כאן רק שיעוריו עליו בספר של שנה זו.' })}</p>` : '';
    const x = (r: RecordingDetail): [string, string] | null => (r.part_no !== null ? [`Part ${r.part_no}`, `חלק ${r.part_no}`] : null);
    const nav = (n: Maamar | undefined) => {
      if (!n) return null;
      const href = ctx.href('site:maamar', () => true, { book: b.key, piece: pieceKey(ctx, n.sid) });
      return href ? { href, label: `<span dir="auto">${esc(n.label)}</span>` } : null;
    };
    const title = `<span dir="rtl" lang="he"><span class="fk-dh-pre">ד"ה</span> ${esc(m.label)}</span>`;
    return `${pageHead(ctx, title, sub)}${subjectAids(ctx, m.sid)}${line}${progress(ctx, `m-${b.key}-${pieceKey(ctx, m.sid)}`, m.rows)}${ctx.list(m.rows, { x })}${elsewhere}${prevNext(ctx, nav(list[i - 1]), nav(list[i + 1]))}`;
  },
};
export default maamar;
