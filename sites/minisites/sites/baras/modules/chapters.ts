/**
 * baras `/tanya/`: the chapters he taught as a strip of big numbered keys (count of classes and
 * the dates they were recorded), then the other parts of Tanya as doors.
 * params:
 *   book: "לקוטי אמרים"                       the strip (links to the `site:log` route with :n)
 *   more?: [{href, label:{he,en}, book}]      doors after the strip (count from the catalog `book`)
 *   intro?: {he,en}
 */
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { bil, fmtDate, oneTeacher, params, recDate, SEP, withoutCopies } from '../../gurari/modules/lib';
import { chapters } from './log';

const strip: ModuleDef = {
  name: 'site:chapters',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' } }],
  render(_page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const p = params(route);
    const book = String(p['book'] ?? '');
    const ch = chapters(ctx, book);
    const logRoute = ctx.routes.find((r) => r.module === 'site:log' && r.path.includes(':n'));
    const cells = [...ch.entries()].map(([n, rows]) => {
      const ds = rows.map(recDate).filter((d): d is NonNullable<typeof d> => d !== null).map((d) => d.iso).sort();
      const y = ds.length ? (ds[0]!.slice(0, 4) === ds[ds.length - 1]!.slice(0, 4) ? ds[0]!.slice(0, 4) : `${ds[0]!.slice(0, 4)}–${ds[ds.length - 1]!.slice(2, 4)}`) : '';
      const inner = `<span class="b-key-n"><span class="ui-en">${n}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(n)}</span></span><span class="b-key-c">${num(rows.length)} ${rows.length === 1 ? ctx.t('recording') : ctx.t('recordings')}</span>${y ? `<span class="b-key-y rec-date">${y}</span>` : ''}`;
      const href = logRoute ? `${ctx.base}${logRoute.path.replace(':n', String(n))}` : null;
      return `<li>${href ? `<a class="b-key" href="${esc(href)}" aria-label="${esc(`Chapter ${n}`)}">${inner}</a>` : `<span class="b-key">${inner}</span>`}</li>`;
    });
    const more = (Array.isArray(p['more']) ? p['more'] : []) as { href: string; label: Bilingual; book: string }[];
    const doors = more.map((m) => {
      const rows = ctx.rows.filter((r) => r.teacher?.book === m.book);
      if (!rows.length) return '';
      const ds = rows.map(recDate).filter((d): d is NonNullable<typeof d> => d !== null).sort((a, b) => a.iso.localeCompare(b.iso));
      const when = ds.length ? `${SEP}<span class="rec-date">${bi(fmtDate(ds[0]!, 'short')[0], fmtDate(ds[0]!, 'short')[1])}</span>` : '';
      return `<li><a class="ms-door" href="${esc(ctx.base + m.href)}"><span class="ms-door-t">${ctx.b(m.label)}</span><span class="ms-door-n">${ctx.statsHtml(rows)}${when}</span></a></li>`;
    }).filter(Boolean);
    const all = [...ch.values()].flat();
    const intro = bil(p['intro']);
    const sub = `${intro ? `${ctx.b(intro)}${SEP}` : ''}${oneTeacher(ctx, ctx.statsHtml(all))}`;
    return `${pageHead(ctx, ctx.b(route.title ?? { he: 'תניא', en: 'Tanya' }), sub)}<h2>${bi('Likkutei Amarim, by chapter', 'לקוטי אמרים, לפי פרק')}</h2><ol class="b-keys">${cells.join('')}</ol>${doors.length ? `<nav class="ms-doors"><ul>${doors.join('')}</ul></nav>` : ''}`;
  },
};
export default strip;
