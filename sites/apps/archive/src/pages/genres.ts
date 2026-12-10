/**
 * `/genres/<slug>` (concept-static.md#topics-people-genres-years-languages). A2.
 * The genres are listed on `/topics` (topics.ts), which is also their breadcrumb parent.
 */
import type { SubjectIndex } from '@tlt/data/types';
import { definePage } from '../build/contract';
import { type Paged, renderSubject, speakerChips, canonical, section, subjectRoutes, subjectsWithPages } from './a2/list';

export default definePage<Paged<SubjectIndex>>({
  routes: (model) => subjectRoutes(model, subjectsWithPages(model, ['genre'])),
  render: (route, model, ctx) => {
    const s = model.subjects[route.data.item]!;
    return renderSubject(model, ctx, route, {
      top: section(ctx.ui('Speakers', 'מגידי שיעור'), speakerChips(ctx, model, canonical(model, model.bySubject(s.i)), undefined, s)),
    });
  },
});
