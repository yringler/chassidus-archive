/**
 * `/topics`, `/topics/<slug>`, `/topics/t` and `/topics/t/<slug>` (concept-static.md#topics-people-genres-years-languages). A2.
 *
 * - `/topics`: the topics with counts, then genres, and links to tags, people, years and
 *   languages (the breadcrumb parent of genres and tags is this page).
 * - `/topics/t`: the 515 tags (Hebrew only) as one list. Not in concept-static.md's table:
 *   it keeps them off `/topics`, which would otherwise be about 100 KB.
 * - A topic or tag: aliases, parent and children, recordings by speaker, 200 a page.
 */
import type { SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { LANG_NAMES, S } from '../build/strings';
import { grid, liveChildren, type Paged, renderSubject, section, subjectRoutes, subjectsWithPages } from './a2/list';

type Data = Paged<SubjectIndex> | 'topics' | 'tags';

const byCount = (model: Model, f: 'topic' | 'tag' | 'genre') => subjectsWithPages(model, [f]).sort((a, b) => b.canonical - a.canonical || a.i - b.i);
const lbl = (ctx: Ctx) => (s: { label_he: string | null; label_en: string | null }) => ctx.pick(s.label_he, s.label_en);

function index(model: Model, ctx: Ctx, path: string): string {
  const c = model.manifest.counts.by_facet;
  const main =
    `<h1>${ctx.ui(...S.topics)}</h1>` +
    `<ul class="chips">` +
    `<li><a class="chip" href="/topics/t">${ctx.ui('Tags', 'תגיות')} <span class="count">${ctx.count(c.tag)}</span></a></li>` +
    `<li><a class="chip" href="/people">${ctx.ui(...S.people)} <span class="count">${ctx.count(c.person)}</span></a></li>` +
    `<li><a class="chip" href="/years">${ctx.ui(...S.years)} <span class="count">${ctx.count(c.year)}</span></a></li>` +
    `<li><a class="chip" href="/parsha">${ctx.ui(...S.parsha)}</a></li>` +
    `</ul>` +
    section(ctx.ui('Topics', 'נושאים'), grid(ctx, byCount(model, 'topic'), lbl(ctx))) +
    section(ctx.ui('Genres', 'סוגים'), grid(ctx, byCount(model, 'genre'), lbl(ctx))) +
    section(
      ctx.ui('Languages', 'שפות'),
      `<ul class="chips">${(['yi', 'he', 'en'] as const).map((l) => `<li><a class="chip" href="/languages/${l}">${ctx.ui(...LANG_NAMES[l]!)}</a></li>`).join('')}</ul>`,
    );
  return ctx.layout({
    title: 'Topics',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.topics), name: S.topics[0] }],
    description: 'Recorded shiurim in Chassidus by topic, genre and tag.',
    explore: '/browse',
    bodyClass: 'page-topics',
  });
}

function tags(model: Model, ctx: Ctx, path: string): string {
  const main =
    `<h1>${ctx.ui('Tags', 'תגיות')}</h1>` +
    `<p class="intro">${ctx.ui('Tags from Otzer HaChassidus, in Hebrew, most recordings first.', 'תגיות מאוצר החסידות, לפי מספר ההקלטות.')}</p>` +
    grid(ctx, byCount(model, 'tag'), lbl(ctx));
  return ctx.layout({
    title: 'Tags',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.topics), href: '/topics', name: S.topics[0] }, { label: ctx.ui('Tags', 'תגיות'), name: 'Tags' }],
    description: 'Recorded shiurim in Chassidus by tag.',
    explore: '/browse',
    bodyClass: 'page-tags',
  });
}

export default definePage<Data>({
  routes: (model) => [
    { path: '/topics', data: 'topics' as const },
    { path: '/topics/t', data: 'tags' as const },
    ...subjectRoutes(model, subjectsWithPages(model, ['topic', 'tag'])),
  ],
  render: (route, model, ctx) => {
    if (route.data === 'topics') return index(model, ctx, route.path);
    if (route.data === 'tags') return tags(model, ctx, route.path);
    const r = route as Route<Paged<SubjectIndex>>;
    const s = model.subjects[r.data.item]!;
    const kids = liveChildren(model, s.i);
    return renderSubject(model, ctx, r, { top: section(ctx.ui('Narrower', 'תת־נושאים'), grid(ctx, kids, lbl(ctx))) });
  },
});
