/**
 * `/parsha`, `/parsha/<chumash>`, `/parsha/<chumash>/<parsha>` (concept-static.md#calendar-and-parsha). A2.
 *
 * - `/parsha`: five columns, one per chumash, each a grid of its parshiyos with counts.
 * - A chumash: its parshiyos.
 * - A parsha: the previous and next parsha, the Torah Or / Likkutei Torah sections on it,
 *   then its recordings grouped by work (Torah Or and Likkutei Torah first), then speaker.
 */
import type { Ordinal, Subject, SubjectIndex } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S } from '../build/strings';
import { byFacet, classOrder, deepest, grid, liveChildren, type Paged, renderSubject, section, siblingNav, subjectRoutes, subjectsWithPages } from './a2/list';

type Data = Paged<SubjectIndex> | null;

/** Works listed first on a parsha page. */
const FIRST = ['work:torah_or', 'work:likkutei_torah'];

const chumashim = (model: Model): Subject[] => liveChildren(model, null, 'chumash');
const allParshiyos = (model: Model): Subject[] => chumashim(model).flatMap((c) => liveChildren(model, c.i, 'parsha'));

function index(model: Model, ctx: Ctx, path: string): string {
  const main =
    `<h1>${ctx.ui('Parsha', 'פרשת השבוע')}</h1>` +
    `<div class="cols">` +
    chumashim(model)
      .map((c) => `<section><h2>${ctx.link(c)}</h2>${grid(ctx, liveChildren(model, c.i, 'parsha'))}</section>`)
      .join('') +
    `</div>`;
  return ctx.layout({
    title: 'Parsha',
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.parsha), name: S.parsha[0] }],
    description: 'Recorded shiurim in Chassidus on the weekly parsha.',
    explore: '/browse',
    bodyClass: 'page-parsha-index',
  });
}

function parshaPage(model: Model, ctx: Ctx, route: Route<Paged<SubjectIndex>>): string {
  const s = model.subjects[route.data.item]!;
  const all = allParshiyos(model);
  const k = all.findIndex((x) => x.i === s.i);
  const key = s.sid.slice('parsha:'.length);
  const secs = FIRST.map((w) => model.subject(`sec:${w.slice(5)}:${key}`)).filter((x): x is Subject => !!x && x.recordings > 0);
  const workRank = (w: Subject | undefined, n: number) => {
    if (!w) return 1;
    const top = model.ancestors(w.i).find((a) => a.facet === 'work');
    const f = top ? FIRST.indexOf(top.sid) : -1;
    return f >= 0 ? -1e6 + f : -n;
  };
  const byWork = byFacet(ctx, model, 'work', ctx.ui('Other recordings', 'הקלטות נוספות'), workRank);
  // Group by work, then by speaker inside it.
  const sp = (o: Ordinal) => model.index.sp[o] ?? 1e9;
  const grouping = {
    ...byWork,
    key: (o: Ordinal) => {
      const w = deepest(model, o, 'work');
      const top = w ? model.ancestors(w.i).find((a) => a.facet === 'work') : undefined;
      return top ? String(top.i) : '';
    },
    within: (a: Ordinal, b: Ordinal) => sp(a) - sp(b) || classOrder(model, a, b),
  };
  return renderSubject(model, ctx, route, {
    nav: siblingNav(ctx, all[k - 1], all[k + 1]),
    top: section(ctx.ui('In Torah Or and Likkutei Torah', 'בתורה אור ובלקוטי תורה'), secs.length ? `<ul class="chips">${secs.map((x) => `<li>${ctx.link(model.subjects[x.parent!]!)} › ${ctx.link(x)}</li>`).join('')}</ul>` : ''),
    grouping,
  });
}

export default definePage<Data>({
  routes: (model) => [{ path: '/parsha', data: null }, ...subjectRoutes(model, subjectsWithPages(model, ['chumash', 'parsha']))],
  render: (route, model, ctx) => {
    if (!route.data) return index(model, ctx, route.path);
    const r = route as Route<Paged<SubjectIndex>>;
    const s = model.subjects[r.data.item]!;
    if (s.facet === 'chumash') return renderSubject(model, ctx, r, { top: section(ctx.ui('Parshiyos', 'פרשיות'), grid(ctx, liveChildren(model, s.i, 'parsha'))) });
    return parshaPage(model, ctx, r);
  },
});
