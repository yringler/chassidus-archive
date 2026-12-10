/**
 * `/genres/<slug>` (concept-static.md#topics-people-genres-years-languages). A2.
 * The genres are listed on `/topics` (topics.ts), which is also their breadcrumb parent.
 * The speakers section comes from `renderSubject`.
 */
import type { SubjectIndex } from '@tlt/data/types';
import { definePage } from '../build/contract';
import { type Paged, renderSubject, subjectRoutes, subjectsWithPages } from './a2/list';

export default definePage<Paged<SubjectIndex>>({
  routes: (model) => subjectRoutes(model, subjectsWithPages(model, ['genre'])),
  render: (route, model, ctx) => renderSubject(model, ctx, route),
});
