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
import { bySpeaker, rebbeKey, deepest, grid, type Grouping, liveChildren, type Paged, renderSubject, section, siblingNav, subjectPlan, subjectRoutes, subjectsWithPages } from './a2/list';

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
    if (!w) return 1e5;
    const top = model.ancestors(w.i).find((a) => a.facet === 'work');
    const f = top ? FIRST.indexOf(top.sid) : -1;
    return f >= 0 ? -1e6 + f : -n;
  };
  // Group by work (Torah Or and Likkutei Torah first, then by size, other works last), speakers inside it.
  const topOf = (o: Ordinal): string => {
    const w = deepest(model, o, 'work');
    const top = w ? model.ancestors(w.i).find((a) => a.facet === 'work') : undefined;
    return top ? String(top.i) : '';
  };
  const list = subjectPlan(model, s).list;
  const workSize = new Map<string, number>();
  for (const o of list) workSize.set(topOf(o), (workSize.get(topOf(o)) ?? 0) + 1);
  const sp = bySpeaker(ctx, model, s);
  const split = (k: string) => k.split('|') as [string, string];
  const workOrder = new Map(
    [...workSize]
      .sort((a, b) => workRank(a[0] ? model.subjects[Number(a[0])] : undefined, a[1]) - workRank(b[0] ? model.subjects[Number(b[0])] : undefined, b[1]) || (a[0] < b[0] ? -1 : 1))
      .map(([w], k) => [w, k]),
  );
  const spSize = new Map<string, number>();
  for (const o of list) {
    const k = `${topOf(o)}|${sp.key(o)}`;
    spSize.set(k, (spSize.get(k) ?? 0) + 1);
  }
  const grouping: Grouping = {
    ...sp,
    key: (o) => `${topOf(o)}|${sp.key(o)}`,
    head: (k) => sp.head(split(k)[1]),
    links: (k) => sp.links!(split(k)[1], 0),
    id: (k) => `t-${split(k)[1] || 'none'}-w${split(k)[0] || 'none'}`,
    rank: (k) => {
      const [w, x] = split(k);
      return workOrder.get(w)! * 1e5 + (x ? (rebbeKey(model, x) ? 0 : 5e4 - (spSize.get(k) ?? 0)) : 9e4);
    },
    outer: {
      key: (k) => split(k)[0],
      head: (w) => (w ? ctx.link(model.subjects[Number(w)]!) : ctx.ui('Other recordings', 'הקלטות נוספות')),
      id: (w) => `g-w${w || 'none'}`,
    },
  };
  return renderSubject(model, ctx, route, {
    nav: siblingNav(ctx, all[k - 1], all[k + 1], { label: 'Parshiyos', at: [k + 1, all.length] }),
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
