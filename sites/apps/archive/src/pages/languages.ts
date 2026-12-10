/**
 * `/languages/<yi|he|en>` (concept-static.md#topics-people-genres-years-languages). A2.
 *
 * The language is the source site's label (`spoken_lang` where a decision set it), not a
 * check of the audio. Listing every recording would be about 180 pages of 200, so a language
 * page is a summary: counts, then every speaker (under count bands when there are more than 40),
 * rebbe, work and genre in that language, each linking on; the full filtered list is the
 * interactive site's Browse (`?language=`).
 */
import type { LangCode, Ordinal } from '@tlt/data/types';
import { definePage } from '../build/contract';
import { LANG_NAMES, S } from '../build/strings';
import { countChips, facetCounts, lede, nRecordings, speakerChips } from './a2/list';
import { folds } from './a2/secs';

const LANGS: LangCode[] = ['yi', 'he', 'en'];

export default definePage<LangCode>({
  routes: () => LANGS.map((l) => ({ path: `/languages/${l}`, data: l })),
  render: (route, model, ctx) => {
    const l = route.data;
    const name = LANG_NAMES[l]!;
    const list: Ordinal[] = [];
    let secs = 0;
    for (let o = 0; o < model.index.n; o++)
      if (model.index.l[o] === l && model.index.c[o] === null) {
        list.push(o);
        secs += model.index.d[o] ?? 0;
      }
    // Every rebbe, work and genre in the language (46 works at most), largest first.
    const chips = (f: 'work' | 'genre' | 'rebbe') =>
      countChips(
        ctx,
        facetCounts(model, list, f, f === 'work').map(([s, c]) => [ctx.link(s), c]),
      );
    const main =
      `<h1>${ctx.ui(...name)}</h1>` +
      lede(ctx, [ctx.ui('Language', 'שפה'), nRecordings(ctx, list.length), ctx.hours(Math.round(secs / 360) / 10)]) +
      `<p class="note">${ctx.ui('As the source sites label it, not a check of the audio.', 'לפי סימון אתרי המקור, ללא בדיקת ההקלטה.')} <a href="${ctx.esc(
        ctx.explore(`/browse?language=${l}`),
      )}">${ctx.ui('Every recording in this language, in the interactive site', 'כל ההקלטות בשפה זו, באתר האינטראקטיבי')}</a></p>` +
      folds(
        ctx,
        [
          { head: ctx.ui('Rebbes', 'רבותינו'), body: chips('rebbe') },
          { head: ctx.ui('Genres', 'סוגים'), body: chips('genre') },
          { head: ctx.ui('Works', 'ספרים'), body: chips('work') },
          { head: ctx.ui('Speakers', 'מגידי שיעור'), body: speakerChips(ctx, model, list) },
        ].map((b) => ({ ...b, n: (b.body.match(/<li\b/g) ?? []).length })),
        { level: 2, budget: 50 },
      );
    return ctx.layout({
      title: name[0],
      path: route.path,
      main,
      crumbs: [{ label: ctx.ui(...S.topics), href: '/topics', name: S.topics[0] }, { label: ctx.ui(...name), name: name[0] }],
      description: `Recorded shiurim in Chassidus in ${name[0]}: ${list.length} recordings`,
      explore: `/browse?language=${l}`,
      bodyClass: 'page-language',
    });
  },
});
