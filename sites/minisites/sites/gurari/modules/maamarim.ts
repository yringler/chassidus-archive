/**
 * gurari `/maamarim/`: the maamarim he taught, by ד"ה and year (catalog `book` of the rows whose
 * `subject` is in `subjects`), each with its folders: language, עיון / גירסא, classes. Sefarim and
 * hemshechim (a `book` with no year) follow. A maamar taught in both tracks gets the switch.
 * params: subjects?: ["מאמרים", "הדרנים"]
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { collectionOf, collectionTitle, normName } from './collections';
import { dt, langOf, natCmp, oneTeacher, params, SEP, seriesName, seriesRows, seriesTrack, trackTag, withoutCopies } from './lib';
import { trackSwitch } from './series';

const LETTERS: Record<string, number> = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ל': 30, 'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'צ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };

/** `באתי לגני תשי"א` → { dibur: "באתי לגני", year: 5711, label: 'תשי"א' }. */
export function splitYear(book: string): { dibur: string; year: number | null; label: string | null } {
  const m = /^(.*?)\s+(ת[א-ת]{0,3}["״][א-ת])$/.exec(normName(book));
  if (!m) return { dibur: normName(book), year: null, label: null };
  const n = [...(m[2] as string)].reduce((a, c) => a + (LETTERS[c] ?? 0), 0);
  return { dibur: (m[1] as string).replace(/^ד"ה\s*/, ''), year: 5000 + n, label: m[2] as string };
}

interface Book { book: string; dibur: string; year: number | null; label: string | null; series: { id: string; rows: RecordingDetail[] }[]; n: number }

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'מאמרים', en: 'Maamarim' } }],
  render(_page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const subj = new Set(((params(route)['subjects'] as string[] | undefined) ?? ['מאמרים', 'הדרנים']).map(String));
    const books = new Map<string, Book>();
    for (const [id, rows] of seriesRows(ctx)) {
      const t = rows[0]?.teacher;
      if (!t?.book || !subj.has(t.subject ?? '')) continue;
      const k = normName(t.book);
      const y = splitYear(t.book);
      const b = books.get(k) ?? { book: t.book, ...y, series: [], n: 0 };
      b.series.push({ id, rows });
      b.n += rows.length;
      books.set(k, b);
    }
    const entry = (b: Book) => {
      const items = b.series
        .sort((x, y) => natCmp(langOf(x.rows) ?? '', langOf(y.rows) ?? '') || natCmp(seriesTrack(x.rows) ?? '', seriesTrack(y.rows) ?? ''))
        .map(({ id, rows }) => {
          const s = ctx.model.series.get(id);
          const href = ctx.href('site:series', () => true, { series: id });
          const l = langOf(rows);
          const col = rows[0] ? collectionOf(ctx, rows[0]) : undefined;
          const name = s ? seriesName(s) : id;
          const showName = normName(name).replace(/^ד"ה\s*/, '') !== normName(b.book);
          const label = [showName ? dt(name) : '', l ? ctx.t(l) : '', trackTag(ctx, seriesTrack(rows)), col && !seriesTrack(rows) ? collectionTitle(ctx, col) : ''].filter(Boolean).join(SEP);
          const inner = `${label} <span class="ms-n">${rows.length}</span>`;
          return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
        });
      const year = b.label ? ` <span class="g-year" dir="rtl" lang="he">${esc(b.label)}</span>` : '';
      return `<li class="g-m"><span class="g-m-t"><span dir="auto">${esc(b.dibur)}</span>${year}</span>${trackSwitch(ctx, b.book, null)}<ul class="g-m-s">${items.join('')}</ul></li>`;
    };
    const all = [...books.values()];
    const dated = all.filter((b) => b.year !== null).sort((a, b) => natCmp(a.dibur, b.dibur) || (a.year ?? 0) - (b.year ?? 0));
    const seforim = all.filter((b) => b.year === null).sort((a, b) => b.n - a.n || natCmp(a.dibur, b.dibur));
    const rows = all.flatMap((b) => b.series.flatMap((s) => s.rows));
    const sub = `${bi(`${dated.length} maamarim by opening words and year, and ${seforim.length} sefarim and hemshechim`, `${dated.length} מאמרים לפי ד"ה ושנה, ו־${seforim.length} ספרים והמשכים`)}${SEP}${oneTeacher(ctx, ctx.statsHtml(rows))}`;
    const legend = `<p class="ms-note">${bi('Iyun and Girsa are the two English classes for Anash: the same maamar in depth, or read straight through. Where he taught a maamar both ways, the switch moves between them.', 'עיון וגירסא הם שני השיעורים באנגלית לאנ"ש: אותו מאמר בעיון, או כסדרו. מאמר שנלמד בשתי הדרכים: המתג עובר ביניהן.')}</p>`;
    return `${pageHead(ctx, bi('Maamarim', 'מאמרים'), sub)}${legend}<h2>${bi('Maamarim, by their opening words', 'מאמרים, לפי ד"ה')}</h2><ul class="g-mlist">${dated.map(entry).join('')}</ul>${seforim.length ? `<h2>${bi('Sefarim and hemshechim', 'ספרים והמשכים')}</h2><ul class="g-mlist">${seforim.map(entry).join('')}</ul>` : ''}`;
  },
};
export default maamarim;
