/**
 * farbrengen `site:who`:
 *  - `/who/<speaker id>/`: one mashpia's farbrengens by year (farbrengen.md), newest first, each
 *    year's farbrengens as rows (over 12: a year grid and closed decade groups). `/who/none/` holds the speaker-less
 *    farbrengens: first those whose title names a speaker the archive does not have (`speaker_name`, method
 *    `title_speaker`), one group per name as the data spells it (`namedEvents`, anchors `#nm<i>`); then those with
 *    no name at all, by year (the 400-recording test and its decade pages count only these).
 *    A mashpia of more than 400 recordings (`LIST_MAX`) gets a decade grid linking
 *    `/who/<speaker id>/<decade>/`, each year there a closed group (owner decision 2); a decade itself over 250
 *    links `/who/<speaker id>/<decade>/<year>/`.
 *    A mashpia with a mini-site of his own links it (`params.own`, speaker id → site path).
 *  - `/who/` (no var): every mashpia, by number of recordings; those under 20 in two closed groups.
 * params (on `/who/:speaker/`):
 *   own?: {"58": "/reb-chaim-shalom/farbrengens/", …}   the speaker's own mini-site (or its farbrengens)
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, type Params } from '../../../framework/modules/util';
import { byDecade, datesNote, decadeDoors, decadeHtml, decadeText, decades, eventList, eventsBySpeaker, byYearDesc, groupIndex, heYear, langName, langsOf, nameHtml, namedEvents, NO_SPEAKER, NO_YEAR, NONE_TITLE, noneHtml, overDecade, overMax, pair, rowsOf, whoDecadeHref, whoEvents, whoHref, whoHtml, whoYearHref, yearDoors, yearGroups, yearHtml, recStats, recWord, type Ev } from './_lib';

/** Speakers by recordings, the speaker-less group last. */
export function mashpiim(ctx: SiteCtx): [number | null, Ev[]][] {
  return ctx.cache('fb:mashpiim', () => [...eventsBySpeaker(ctx).entries()].sort((a, b) => {
    if (a[0] === null) return 1;
    if (b[0] === null) return -1;
    return rowsOf(b[1]).length - rowsOf(a[1]).length || a[0] - b[0];
  }));
}

/** One mashpia as a place at the table: name, farbrengens, years. */
export function personItem(ctx: SiteCtx, sp: number | null, evs: Ev[]): string {
  const h = whoHref(ctx, sp);
  const ys = evs.map((e) => e.year).filter((y): y is number => y !== null);
  const span = ys.length ? `${yearHtml(Math.min(...ys))}${Math.max(...ys) !== Math.min(...ys) ? ` – ${yearHtml(Math.max(...ys))}` : ''}` : '';
  const n = rowsOf(evs).length;
  const ls = langsOf(rowsOf(evs));
  const lang = ls.length ? ` · <span class="fb-lang">${ls.map(langName).join(', ')}</span>` : '';
  const inner = `<span class="fb-p-n">${sp === null ? noneHtml() : whoHtml(ctx, sp)}</span><span class="fb-p-m">${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${num(n)} ${recWord(n)}${lang}</span>${span ? `<span class="fb-p-y">${span}</span>` : ''}`;
  return `<li>${h ? `<a href="${esc(h)}">${inner}</a>` : inner}</li>`;
}

const who: ModuleDef = {
  name: 'site:who',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { en: "The mashpi'im", he: 'המשפיעים' } }];
    const title = (sp: number | null): Bilingual => {
      const pr = ctx.speakerPair(sp);
      return pr ? { en: pr[1] ?? pr[0] ?? '', he: pr[0] ?? pr[1] ?? '' } : { en: NONE_TITLE[0], he: NONE_TITLE[1] };
    };
    if (route.path.includes(':year')) {
      // Only the decades over 250 recordings (`overDecade`) have year pages.
      return mashpiim(ctx).map(([sp]) => [sp, whoEvents(ctx, sp)] as const).filter(([, evs]) => overMax(evs)).flatMap(([sp, evs]) => byDecade(evs).filter(([, l]) => overDecade(l)).flatMap(([dec, l]) => byYearDesc(l).map(([y]) => {
        const key = sp === null ? NO_SPEAKER : String(sp);
        const t = title(sp);
        const yk = y === null ? NO_YEAR : String(y);
        return { path: route.path.replace(':speaker', key).replace(':decade', dec).replace(':year', yk), vars: { speaker: key, decade: dec, year: yk }, title: { en: `${t.en} · ${y ?? 'no year'}`, he: `${t.he} · ${y === null ? 'ללא שנה' : heYear(y)}` }, data: { key, dec, y } };
      })));
    }
    if (route.path.includes(':decade')) {
      return mashpiim(ctx).map(([sp]) => [sp, whoEvents(ctx, sp)] as const).filter(([, evs]) => overMax(evs)).flatMap(([sp, evs]) => byDecade(evs).map(([dec]) => {
        const key = sp === null ? NO_SPEAKER : String(sp);
        const t = title(sp);
        const [de, dh] = decadeText(dec);
        return { path: route.path.replace(':speaker', key).replace(':decade', dec), vars: { speaker: key, decade: dec }, title: { en: `${t.en} · ${de}`, he: `${t.he} · ${dh}` }, data: { key, dec } };
      }));
    }
    return mashpiim(ctx).map(([sp]) => {
      const key = sp === null ? NO_SPEAKER : String(sp);
      return { path: route.path.replace(':speaker', key), vars: { speaker: key }, title: title(sp), data: key };
    });
  },
  render(page, route, ctx) {
    if (typeof page.data === 'object' && page.data !== null) return decadePage(ctx, page.data as DecData);
    if (page.data === undefined) {
      const all = mashpiim(ctx);
      const named = all.filter(([s]) => s !== null);
      const sub = `${num(named.length)} ${pair('speakers', 'מתוועדים')} · ${recStats(ctx.rows)}`;
      // Speakers by size: 20+ recordings open, then closed groups of 5–19 and under 5 (C2).
      const n = (e: Ev[]) => rowsOf(e).length;
      const ul = (xs: typeof all) => `<ul class="fb-people fb-people-all">${xs.map(([s, e]) => personItem(ctx, s, e)).join('')}</ul>`;
      const big = all.filter(([s, e]) => s === null || n(e) >= 20);
      const mid = all.filter(([s, e]) => s !== null && n(e) >= 5 && n(e) < 20);
      const small = all.filter(([s, e]) => s !== null && n(e) < 5);
      const g = (xs: typeof all, en: string, he: string, id: string) => (xs.length ? group(pair(en, he), ul(xs), { id, count: xs.length, level: 2, open: false }) : '');
      return `${pageHead(ctx, ctx.b(page.title), sub)}${ul(big)}${g(mid, 'With 5 to 19 recordings', 'עם 5 עד 19 הקלטות', 'g-mid')}${g(small, 'With fewer than 5 recordings', 'עם פחות מ־5 הקלטות', 'g-small')}`;
    }
    const key = page.data as string;
    const sp = key === NO_SPEAKER ? null : Number(key);
    const all = eventsBySpeaker(ctx).get(sp) ?? [];
    const evs = whoEvents(ctx, sp);
    const ys = new Map<number | null, Ev[]>();
    for (const e of evs) ys.set(e.year, [...(ys.get(e.year) ?? []), e]);
    const years = [...ys.entries()].sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1));
    const sub = `${num(all.length)} ${all.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(all))}`;
    const intro = sp === null
      ? `<p class="fb-intro">${pair(
        'Recordings the sources file as a farbrengen without a speaker the archive knows. First the farbrengens whose title names the speaker, a name not (yet) in the archive\'s list, under that name as the title spells it. Then those with no name at all: on Heichal Menachem mostly the niggunim sung at chassidim\'s farbrengens (the Yud-Tes Kislev melave malka, Gimmel Tammuz), grouped by its category for the evening; on chasidut.net and the @chassidus channel each evening kept apart.',
        'הקלטות שהמקורות מתייקים כהתוועדות בלי מתוועד הידוע לארכיון. תחילה התוועדויות שבכותרתן שם המתוועד, שם שאינו (עדיין) ברשימת הארכיון, תחת השם כפי שהוא כתוב בכותרת. אחר כך אלה שאין בהן שם כלל: בהיכל מנחם בעיקר ניגונים שהושרו בהתוועדויות חסידים (מלוה מלכה של י״ט כסלו, ג׳ תמוז), לפי הקטגוריה שלו לאותו ערב; ב-chasidut.net ובערוץ @chassidus כל ערב לחוד.',
      )}</p>`
      : '';
    const named = sp === null ? namedHtml(ctx) : '';
    const unnamedHead = sp === null && named && evs.length ? `<h2 class="fb-unnamed">${pair('No name given', 'ללא שם')} <span class="ms-n">${num(rowsOf(evs).length)}</span></h2>` : '';
    const blk = (yrs: [number | null, Ev[]][], lv: number) => yrs.map(([y, list]) => `<section class="fb-yr-block" id="y${y ?? 'none'}"><h${lv} class="fb-yr-h">${yearHtml(y)}</h${lv}>${eventList(ctx, list, { who: false, when: true })}</section>`).join('');
    // Over 12 farbrengens: a year grid and closed decade groups; fewer stay as open year blocks.
    // Up to 12: one list with the year on each row (a heading per year would mostly hold one row).
    // Over 400 recordings: decade pages (owner decision 2).
    const blocks = overMax(evs)
      ? decadeDoors(ctx, evs, (dec) => whoDecadeHref(ctx, sp, dec), (y) => whoYearHref(ctx, sp, y))
      : evs.length > 12 ? `<div class="fb-earlier">${decades(ctx, years, blk)}</div>` : eventList(ctx, years.flatMap(([, l]) => l), { who: false, when: true, year: true });
    const own = sp === null ? undefined : (((route.params ?? {}) as Params)['own'] as Record<string, string> | undefined)?.[String(sp)];
    const jump = own ? `<p class="fb-own"><a class="ms-btn" href="${esc(own)}">${pair('On his own site', 'באתר שלו')} →</a></p>` : '';
    const back = ctx.href('site:who');
    return `${pageHead(ctx, sp === null ? noneHtml() : whoHtml(ctx, sp), sub)}${intro}${jump}${named}${unnamedHead}${blocks}${datesNote()}${back ? `<p class="fb-more"><a href="${esc(back)}">${pair("All the mashpi'im", 'כל המשפיעים')} →</a></p>` : ''}`;
  },
};
interface DecData { key: string; dec: string; y?: number | null }

/** `/who/<speaker>/<decade>/`: one decade of a mashpia over 400 recordings, each year a closed group (or a page, over 250: `d.y`). */
function decadePage(ctx: SiteCtx, d: DecData): string {
  const sp = d.key === NO_SPEAKER ? null : Number(d.key);
  const decs = byDecade(whoEvents(ctx, sp));
  const evs = decs.find(([k]) => k === d.dec)?.[1] ?? [];
  if (d.y !== undefined) return yearPage(ctx, sp, d.dec, evs, d.y);
  const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs))}`;
  const up = whoHref(ctx, sp);
  const i = decs.findIndex(([k]) => k === d.dec);
  const nb = (j: number) => {
    const k = decs[j]?.[0];
    if (k === undefined) return null;
    const h = whoDecadeHref(ctx, sp, k);
    return h ? { href: h, label: decadeHtml(k) } : null;
  };
  return `${pageHead(ctx, `${sp === null ? noneHtml() : whoHtml(ctx, sp)} · ${decadeHtml(d.dec)}`, sub)}${overDecade(evs) ? yearDoors(ctx, evs, (y) => whoYearHref(ctx, sp, y)) : yearGroups(ctx, evs, { who: false, when: true })}${up ? `<p class="fb-more"><a href="${esc(up)}">${pair('Every decade', 'כל העשורים')} →</a></p>` : ''}${datesNote()}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
}

/** `/who/<speaker>/<decade>/<year>/`: one year of a decade over 250 recordings (`all`, the decade's events). */
function yearPage(ctx: SiteCtx, sp: number | null, dec: string, all: Ev[], y: number | null): string {
  const ys = byYearDesc(all);
  const i = ys.findIndex(([k]) => k === y);
  const evs = ys[i]?.[1] ?? [];
  const sub = `${num(evs.length)} ${evs.length === 1 ? pair('farbrengen', 'התוועדות') : pair('farbrengens', 'התוועדויות')} · ${recStats(rowsOf(evs))}`;
  const up = whoDecadeHref(ctx, sp, dec);
  const nb = (j: number) => {
    const k = ys[j]?.[0];
    if (k === undefined) return null;
    const h = whoYearHref(ctx, sp, k);
    return h ? { href: h, label: yearHtml(k) } : null;
  };
  return `${pageHead(ctx, `${sp === null ? noneHtml() : whoHtml(ctx, sp)} · ${yearHtml(y)}`, sub)}${eventList(ctx, evs, { who: false, when: true })}${up ? `<p class="fb-more"><a href="${esc(up)}">${pair('Every year of this decade', 'כל השנים בעשור זה')} →</a></p>` : ''}${datesNote()}${prevNext(ctx, nb(i + 1), nb(i - 1))}`;
}

/**
 * `/who/none/`'s first part: the farbrengens whose title names a speaker the archive does not have
 * (`speaker_name`), one block per name as the data spells it (`#nm<i>`), in a closed group.
 */
function namedHtml(ctx: SiteCtx): string {
  const names = namedEvents(ctx);
  if (!names.length) return '';
  const body = names.map(([nm, evs], i) => `<section class="fb-yr-block fb-named" id="nm${i}"><h3 class="fb-yr-h">${nameHtml(nm)} <span class="ms-n">${num(rowsOf(evs).length)}</span></h3>${eventList(ctx, evs, { who: false, when: true, year: true })}</section>`).join('');
  const note = `<p class="fb-note">${pair(
    `${num(names.length)} names as the titles spell them; one person may appear under two spellings until the archive adds him to its speaker list.`,
    `${num(names.length)} שמות כפי שהם כתובים בכותרות; אותו אדם עשוי להופיע בשני כתיבים עד שיתווסף לרשימת המתוועדים של הארכיון.`,
  )}</p>`;
  const label = pair('Named in the title', 'שמם בכותרת');
  const count = rowsOf(names.flatMap(([, e]) => e)).length;
  return `${groupIndex(ctx, [{ id: 'named', label, count }])}${group(label, `${note}${body}`, { id: 'named', count, level: 2, open: false })}`;
}

export default who;
