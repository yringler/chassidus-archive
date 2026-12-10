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
import { folds, type Sec, sectionIndex, secs } from './a2/secs';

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
    folds(
      ctx,
      [
        { head: ctx.ui('Genres', 'סוגים'), n: byCount(model, 'genre').length, body: grid(ctx, byCount(model, 'genre'), lbl(ctx)) },
        {
          head: ctx.ui('Languages', 'שפות'),
          n: 3,
          body: `<ul class="chips">${(['yi', 'he', 'en'] as const).map((l) => `<li><a class="chip" href="/languages/${l}">${ctx.ui(...LANG_NAMES[l]!)}</a></li>`).join('')}</ul>`,
        },
        { head: ctx.ui('Topics', 'נושאים'), n: byCount(model, 'topic').length, body: grid(ctx, byCount(model, 'topic'), lbl(ctx)) },
      ],
      { level: 2, budget: 30 },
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

/** The tags by first letter (C2 closed groups under a C1 of letters), most recordings first in each. */
function tagLetters(ctx: Ctx, model: Model): string {
  const by = new Map<string, ReturnType<typeof byCount>>();
  for (const t of byCount(model, 'tag')) {
    const l = (t.label_he ?? t.label_en ?? '').replace(/[^\u05d0-\u05eaA-Za-z]/g, '').charAt(0) || '#';
    const k = l.replace('ך', 'כ').replace('ם', 'מ').replace('ן', 'נ').replace('ף', 'פ').replace('ץ', 'צ');
    let a = by.get(k);
    if (!a) by.set(k, (a = []));
    a.push(t);
  }
  const keys = [...by.keys()].sort((a, b) => a.localeCompare(b, 'he'));
  const groups: Sec[] = keys.map((k, i) => ({ id: `g-l${i + 1}`, label: ctx.text(k), n: by.get(k)!.length, meta: ctx.ui(`${by.get(k)!.length} tags`, `${by.get(k)!.length} תגיות`), body: grid(ctx, by.get(k)!, lbl(ctx)) }));
  return sectionIndex(ctx, groups.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { head: ctx.ui('By letter', 'לפי אות'), all: true }) + `<div class="groups">${secs(ctx, groups, { closed: true, level: 2 })}</div>`;
}

function tags(model: Model, ctx: Ctx, path: string): string {
  const main =
    `<h1>${ctx.ui('Tags', 'תגיות')}</h1>` +
    `<p class="intro">${ctx.ui('Tags from Otzer HaChassidus, in Hebrew, most recordings first.', 'תגיות מאוצר החסידות, לפי מספר ההקלטות.')}</p>` +
    tagLetters(ctx, model);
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
