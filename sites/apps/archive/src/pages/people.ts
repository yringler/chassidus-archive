/**
 * `/people` and `/people/<slug>` (concept-static.md#topics-people-genres-years-languages). A2.
 * A person is someone a class is about (the Baal Shem Tov, Avraham Avinu …), not a speaker.
 */
import type { SubjectIndex } from '@tlt/data/types';
import { definePage, type Route } from '../build/contract';
import { S } from '../build/strings';
import { grid, type Paged, renderSubject, subjectRoutes, subjectsWithPages } from './a2/list';

type Data = Paged<SubjectIndex> | null;

export default definePage<Data>({
  routes: (model) => [{ path: '/people', data: null }, ...subjectRoutes(model, subjectsWithPages(model, ['person']))],
  render: (route, model, ctx) => {
    if (route.data) return renderSubject(model, ctx, route as Route<Paged<SubjectIndex>>);
    const people = subjectsWithPages(model, ['person']).sort((a, b) => b.canonical - a.canonical || a.i - b.i);
    const main =
      `<h1>${ctx.ui(...S.people)}</h1>` +
      `<p class="intro">${ctx.ui('People the shiurim are about. Speakers are under', 'אישים שהשיעורים עוסקים בהם. מגידי השיעור נמצאים ב')} <a href="/speakers">${ctx.ui(...S.speakers)}</a>.</p>` +
      grid(ctx, people, (s) => ctx.pick(s.label_he, s.label_en));
    return ctx.layout({
      title: 'People',
      path: route.path,
      main,
      crumbs: [{ label: ctx.ui(...S.people), name: S.people[0] }],
      description: 'Recorded shiurim in Chassidus by the people they are about.',
      explore: '/browse',
      bodyClass: 'page-people',
    });
  },
});
