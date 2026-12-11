/**
 * baras: a Tanya chapter as a dated log (baras.md "Dates as the spine"). The dictaphone classes in
 * the order they were recorded ("Thursday, 7 January 2010, 08:29"), undated classes after them;
 * the audio sync's warnings as a short "recorded on a dictaphone" note; a link to the same chapter
 * in the `tanya` collection; download and a podcast feed (`<page>/feed.xml`).
 * params:
 *   work: "work:tanya/likkutei_amarim"   the rows' `work` sid (the page's name is the work's label)
 *   with `:n` in the path      one page per chapter of that work: rows on exactly one of its sections
 *                              (lib.chaptersIn, `Subject.n`); else one page for the work
 *   tanya?: "/tanya/likkutei-amarim/"   the sibling site's page (`<n>/` is appended with :n)
 *   title?: {he,en}            heading of a page without :n
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { bil, chaptersIn, feedLine, fmtDate, natCmp, numberedList, oneTeacher, params, partX, recDate, SEP, warningNotes, writeFeed, withoutCopies } from '../../gurari/modules/lib';

interface LogPage { n: number | null; rows: RecordingDetail[]; title: string; plain: Bilingual }

/** Dated classes by date and time, then the undated ones by part number and title. */
export function logOrder(rows: RecordingDetail[]): RecordingDetail[] {
  const k = (r: RecordingDetail) => {
    const d = recDate(r);
    return d ? `${d.iso} ${d.time ?? ''}` : null;
  };
  return [...rows].sort((a, b) => {
    const x = k(a);
    const y = k(b);
    if (x && y) return x.localeCompare(y) || a.o - b.o;
    if (x || y) return x ? -1 : 1;
    return (a.teacher?.part_number ?? 1e6) - (b.teacher?.part_number ?? 1e6) || natCmp(a.title, b.title);
  });
}

/** The row's chapter of `work` when it is on exactly one (a class on a range of chapters has none). */
export function chapterOf(ctx: SiteCtx, r: RecordingDetail, work: string): number | null {
  if (!r.work.includes(work)) return null;
  const ns = chaptersIn(ctx, r, work);
  return ns.length === 1 ? (ns[0] as number) : null;
}

export function chapters(ctx: SiteCtx, work: string): Map<number, RecordingDetail[]> {
  return ctx.cache(`b:chapters:${work}`, () => {
    const m = new Map<number, RecordingDetail[]>();
    for (const r of ctx.rows) {
      const n = chapterOf(ctx, r, work);
      if (n !== null) m.set(n, [...(m.get(n) ?? []), r]);
    }
    return new Map([...m.entries()].sort((a, b) => a[0] - b[0]).map(([n, rs]) => [n, logOrder(rs)]));
  });
}

function x(r: RecordingDetail): [string, string] | null {
  const d = recDate(r);
  if (d) return fmtDate(d, 'long');
  const part = partX(r, { date: false });
  const folder = r.teacher?.collection && r.teacher.collection !== 'Tanya' ? r.teacher.collection : null;
  if (folder && part) return [`${folder} ${r.teacher?.part_number ?? ''} · ${part[0]}`, `${folder} ${r.teacher?.part_number ?? ''} · ${part[1]}`];
  return part;
}

const log: ModuleDef = {
  name: 'site:log',
  pages(route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const p = params(route);
    const work = String(p['work'] ?? '');
    if (route.path.includes(':n')) {
      return [...chapters(ctx, work).entries()].map(([n, rows]): PageSpec => ({
        path: route.path.replace(':n', String(n)), vars: { n: String(n) },
        title: { en: `Chapter ${n}`, he: `פרק ${hebNum(n)}` },
        data: { n, rows, title: `<span class="b-bign" aria-hidden="true">${n}</span> ${bi(`Chapter ${n}`, `פרק ${hebNum(n)}`)}`, plain: { en: `Chapter ${n}`, he: `פרק ${hebNum(n)}` } } satisfies LogPage,
      }));
    }
    const rows = logOrder(ctx.rows.filter((r) => r.work.includes(work)));
    const w = ctx.subject(work);
    const t = bil(route.title) ?? { he: w?.label_he ?? work, en: w?.label_en ?? w?.label_he ?? work };
    return rows.length ? [{ path: route.path, vars: {}, title: t, data: { n: null, rows, title: ctx.b(t), plain: t } satisfies LogPage }] : [];
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const p = params(route);
    const d = page.data as LogPage;
    const work = String(p['work'] ?? '');
    const w = ctx.subject(work);
    const dated = d.rows.map(recDate).filter((y): y is NonNullable<typeof y> => y !== null).sort((a, b) => a.iso.localeCompare(b.iso));
    const span = dated.length
      ? `${SEP}<span class="rec-date">${bi(`${fmtDate(dated[0]!, 'short')[0]} – ${fmtDate(dated[dated.length - 1]!, 'short')[0]}`, `${fmtDate(dated[0]!, 'short')[1]} – ${fmtDate(dated[dated.length - 1]!, 'short')[1]}`)}</span>`
      : '';
    const sub = `<span dir="auto">${esc(w?.label_he ?? work)}</span>${SEP}${oneTeacher(ctx, ctx.statsHtml(d.rows))}${span}`;
    const notes = warningNotes(d.rows);
    const dict = dated.length
      ? `<p class="b-dict"><span class="b-rec" aria-hidden="true"></span> ${bi(`Live classes, recorded on a pocket dictaphone${notes.length ? `: ${notes.map((n) => n[0]).join('; ')}` : ''}.`, `שיעורים חיים, שהוקלטו ברשמקול כיס${notes.length ? `: ${notes.map((n) => n[1]).join('; ')}` : ''}.`)}</p>`
      : notes.length ? `<p class="b-dict">${bi(`Audio notes: ${notes.map((n) => n[0]).join('; ')}.`, `הערות שמע: ${notes.map((n) => n[1]).join('; ')}.`)}</p>` : '';
    const tanyaBase = typeof p['tanya'] === 'string' ? p['tanya'] : null;
    const tanya = tanyaBase ? `<a class="b-out" href="${esc(d.n !== null ? `${tanyaBase}${d.n}/` : tanyaBase)}">${bi(`Every class on ${d.plain.en} in the Tanya collection`, `כל השיעורים על ${d.plain.he} באוסף התניא`)} →</a>` : '';
    const feedPath = `${page.path}feed.xml`;
    const feed = ctx.cache(`b:feed:${page.path}`, () => writeFeed(ctx, {
      path: feedPath, page: page.path,
      title: `${ctx.site.name.en}: Tanya, ${d.n !== null ? (w?.label_en ?? d.plain.en) : d.plain.en}${d.n !== null ? `, chapter ${d.n}` : ''}`,
      description: `${ctx.site.name.en}'s classes on Tanya${d.n !== null ? `, ${w?.label_en ?? ''} chapter ${d.n}` : `, ${d.plain.en}`}, in the order they were recorded.`,
      rows: d.rows, serial: true, episode: (_r, i) => i + 1,
    }));
    const list = numberedList(ctx, d.rows, x, { n: () => null });
    let nav = '';
    if (d.n !== null) {
      const ns = [...chapters(ctx, work).keys()];
      const i = ns.indexOf(d.n);
      const link = (n: number | undefined) => (n === undefined ? null : { href: `${ctx.base}${route.path.replace(':n', String(n))}`, label: bi(`Chapter ${n}`, `פרק ${hebNum(n)}`) });
      nav = prevNext(ctx, link(ns[i - 1]), link(ns[i + 1]));
    }
    const count = `<p class="ms-note">${bi(`${num(dated.length)} dated, ${num(d.rows.length - dated.length)} without a date`, `${num(dated.length)} עם תאריך, ${num(d.rows.length - dated.length)} בלי תאריך`)}</p>`;
    return `${pageHead(ctx, d.title, sub)}${dict}${feedLine(ctx, feed, tanya)}${dated.length && dated.length < d.rows.length ? count : ''}<div data-ms-queue data-ms-course>${list}</div>${nav}`;
  },
};
export default log;
