/**
 * maamarim's Basi LeGani page (docs/transcript-features.md): the way in to the hemshech the Previous Rebbe gave for 10 Shevat
 * 5710 and to the maamar the Rebbe said on one of its chapters each year from 5711.
 * - the study guides and the teachers side by side that there are on them (framework/modules/aids.ts);
 * - the chapter whose turn it is at the coming 10 Shevat, with the maamarim said on it;
 * - two places to begin: the first maamar (5711), and the one with the most classes in English;
 * - the chapters as a table, one row a chapter and one column each time round; a cell links to the maamar's page, and the
 *   number in it is that page's recordings.
 * Which maamar is on which chapter is the data's (`basi-legani.json`, unified/data/vocab/basi_legani.json), the date the
 * luach's. Without that file (older builds, the fixture) there is no page.
 * params: none
 */
import type { BasiLegani, RecordingDetail } from '@tlt/data/types';
import { gematriya } from '@hebcal/core';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { chapterOf, coming } from '../../../framework/shared/cycle';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { aidRows, aidsOf } from '../../../framework/modules/aids';
import { pieceHref, pieces, REBBE, yearHtml, type PieceInfo } from './lib';

type Entry = BasiLegani['maamarim'][number];

const LANG = { en: ['English', 'אנגלית'], he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'יידיש'] } as const;
const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
const nRec = (n: number): string => bi(n === 1 ? '1 recording' : `${num(n)} recordings`, n === 1 ? 'הקלטה אחת' : `${num(n)} הקלטות`);

function langs(rows: RecordingDetail[]): [keyof typeof LANG, number][] {
  const c = new Map<keyof typeof LANG, number>();
  for (const r of rows) if (r.l && r.speaker_id !== REBBE) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]);
}

/** "73 recordings · 11 teachers · English 46 · Hebrew 14 · …" */
function facts(p: PieceInfo): string {
  const t = p.speakers.filter((x) => x !== REBBE).length;
  const l: [string, string, number][] = langs(p.rows).map(([k, n]) => [LANG[k][0], LANG[k][1], n]);
  // Every recording is in the line, so the numbers add up to the first.
  const his = p.rows.filter((r) => r.speaker_id === REBBE).length;
  const none = p.rows.filter((r) => r.speaker_id !== REBBE && !r.l).length;
  if (his) l.push(['the Rebbe’s own', 'של הרבי עצמו', his]);
  if (none) l.push(['language not listed', 'ללא ציון שפה', none]);
  return [
    nRec(p.rows.length),
    t ? bi(t === 1 ? '1 teacher' : `${t} teachers`, t === 1 ? 'מגיד שיעור אחד' : `${t} מגידי שיעור`) : '',
    ...l.map(([en, he, n]) => bi(`${en} ${n}`, `${he} ${n}`)),
  ].filter(Boolean).map((x) => `<span class="bl-f">${x}</span>`).join(sep);
}

const chapter = (n: number): string => bi(`Chapter ${n}`, `פרק ${gematriya(n)}`);

const nameOf = (e: Entry): [string, string] => [`Basi LeGani ${e.year}`, `באתי לגני ${hebYear(e.year)}`];

function card(ctx: SiteCtx, head: string, p: PieceInfo, e: Entry, why: string): string {
  return `<li><a class="bl-card" href="${esc(pieceHref(ctx, p))}"><span class="bl-k">${head}</span><span class="bl-t">${bi(...nameOf(e))}</span><span class="bl-n">${chapter(e.chapter)}${sep}${facts(p)}</span><span class="bl-n">${why}</span></a></li>`;
}

const basi: ModuleDef = {
  name: 'site:basi',
  pages(route, ctx) {
    if (!ctx.model.basiLegani) return [];
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Basi LeGani', he: 'באתי לגני' } }];
  },
  render(_page, _route, ctx) {
    const b = ctx.model.basiLegani as BasiLegani;
    const all = pieces(ctx);
    const have = b.maamarim.flatMap((e) => { const p = all.get(e.piece); return p ? [{ e, p }] : []; });
    const root = all.get(b.hemshech);
    const rows = [...(root?.rows ?? []), ...have.flatMap((x) => x.p.rows)];
    const out = [pageHead(ctx, bi('Basi LeGani', 'באתי לגני'), ctx.statsHtml(rows, true))];
    out.push(`<p class="bl-lead">${bi(
      `The Previous Rebbe gave this hemshech of ${b.chapters} chapters for 10 Shevat 5710, the day he passed away. Every year from ${b.first_year} the Rebbe said a maamar on the next chapter, and after chapter ${b.chapters} began again.`,
      `הרבי הריי"צ נתן המשך זה, בן ${b.chapters} פרקים, לי' שבט ה'תש"י, יום הסתלקותו. בכל שנה, החל מ${hebYear(b.first_year)}, אמר הרבי מאמר על הפרק הבא, ואחרי פרק ${gematriya(b.chapters)} התחיל שוב מפרק א'.`,
    )}</p>`);

    // The study guides and comparisons there are, each with its year.
    out.push(aidRows(ctx, have.flatMap(({ e }) => (aidsOf(ctx)?.subjects[e.piece] ?? []).map((aid) => ({ aid, of: nameOf(e) })))));

    const day = coming(ctx.model.luach.days, b.cal, new Date().toISOString().slice(0, 10));
    if (day) {
      const c = chapterOf(b, day.hy);
      const on = have.filter((x) => x.e.chapter === c);
      const links = on.map(({ e, p }) => `<li><a href="${esc(pieceHref(ctx, p))}">${bi(`Basi LeGani ${e.year}`, `באתי לגני ${hebYear(e.year)}`)}</a> <span class="bl-n">${facts(p)}</span></li>`).join('');
      out.push(`<section class="bl-now"><h2>${bi(`This year: chapter ${c}`, `השנה: פרק ${gematriya(c)}`)}</h2>`
        + `<p>${bi(`10 Shevat ${day.hy}`, `י' שבט ${hebYear(day.hy)}`)} <time data-ms-countdown datetime="${day.d}"></time></p>`
        + (links ? `<ul class="bl-links">${links}</ul>` : `<p class="ms-note">${bi('No maamar on this chapter is in the archive yet.', 'אין עדיין בארכיון מאמר על פרק זה.')}</p>`)
        + (root ? `<p><a href="${esc(pieceHref(ctx, root))}">${bi(`Chapter ${c} itself is in the hemshech of 5710`, `פרק ${gematriya(c)} עצמו נמצא בהמשך תש"י`)}</a></p>` : '')
        + `</section>`);
    }

    const first = have.find((x) => x.e.year === b.first_year);
    const en = (p: PieceInfo) => p.rows.filter((r) => r.l === 'en').length;
    const english = have.filter((x) => x !== first).sort((x, y) => en(y.p) - en(x.p))[0];
    const cards = [
      first ? card(ctx, bi('New to it? Begin here', 'מתחילים כאן'), first.p, first.e, bi('The first maamar of the Rebbe’s leadership', 'המאמר הראשון של נשיאות הרבי')) : '',
      english && en(english.p) ? card(ctx, bi('In English', 'באנגלית'), english.p, english.e, bi('The year with the most classes in English', 'השנה שבה הכי הרבה שיעורים באנגלית')) : '',
    ].join('');
    if (cards) out.push(`<section><h2>${bi('Where to begin', 'מאיפה מתחילים')}</h2><ul class="bl-cards">${cards}</ul></section>`);

    // One column each time round; the last round the archive has something for.
    const rounds = Math.max(...b.maamarim.map((e) => Math.floor((e.year - b.first_year) / b.chapters))) + 1;
    const cell = (year: number): string => {
      const xs = have.filter((x) => x.e.year === year);
      return `<td>${xs.length ? xs.map(({ p }, i) => `<a href="${esc(pieceHref(ctx, p))}">${yearHtml(year)}${i ? ` (${i + 1})` : ''} <span class="ms-n">${num(p.rows.length)}</span></a>`).join('') : `<span class="bl-none">${yearHtml(year)} –</span>`}</td>`;
    };
    const now = day ? chapterOf(b, day.hy) : null;
    const body = Array.from({ length: b.chapters }, (_, i) => `<tr${i + 1 === now ? ' class="bl-on"' : ''}><th scope="row">${chapter(i + 1)}</th>${Array.from({ length: rounds }, (_x, k) => cell(b.first_year + i + k * b.chapters)).join('')}</tr>`).join('');
    const heads = Array.from({ length: rounds }, (_, k) => {
      const [x, y] = [b.first_year + k * b.chapters, b.first_year + (k + 1) * b.chapters - 1];
      return `<th scope="col">${bi(`${x}–${y}`, `${hebYear(x)}–${hebYear(y)}`)}</th>`;
    }).join('');
    out.push(`<section><h2>${bi('The chapters, year by year', 'הפרקים, שנה אחר שנה')}</h2><p class="ms-note">${bi('The number beside a year is its recordings. A dash: none in the archive yet.', 'המספר ליד השנה הוא מספר ההקלטות. קו: אין עדיין בארכיון.')}</p><table class="bl-table"><thead><tr><th scope="col">${bi('Chapter', 'פרק')}</th>${heads}</tr></thead><tbody>${body}</tbody></table></section>`);

    if (root) {
      out.push(`<section id="hemshech"><h2>${bi('The hemshech itself, 5710', 'ההמשך עצמו, תש"י')}</h2><p><a href="${esc(pieceHref(ctx, root))}">${bi('Classes on the hemshech of 5710', 'שיעורים על המשך תש"י')}</a> <span class="bl-n">${facts(root)}</span></p></section>`);
    }
    return `<div class="bl">${out.join('')}</div>`;
  },
};
export default basi;
