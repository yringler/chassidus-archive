/**
 * `/teachers/<gurari|baras|mgourarie>` and `/teachers/<name>/<k>` (concept-static.md#teacher-archives). A2.
 *
 * A teacher's page lists his collections and folders as he arranged them, with part ranges
 * and missing parts; a folder page is the series page (series.ts) with the folder's facts.
 */
import type { Series } from '@tlt/data/types';
import { definePage, type Ctx, type Model, type Route } from '../build/contract';
import { S, SRC_NAMES } from '../build/strings';
import { lede, nRecordings, type Paged, pagedRoutes, seriesRows } from './a2/list';
import { renderSeries, seriesPages } from './series';
import { expandAll, type Sec, sectionIndex, secs } from './a2/secs';

type Teacher = 'gurari' | 'baras' | 'mgourarie';
type Data = Paged<string> | Teacher;
/** `mgourarie` (pipeline d1-14): the channel's series that hold recordings gurari has not (the rest are in gurari's folders). */
const TEACHERS: Teacher[] = ['gurari', 'baras', 'mgourarie'];

const folders = (model: Model, t: Teacher): Series[] =>
  model.series
    .filter((s) => s.kind === 'teacher_folder' && s.src === t)
    .sort((a, b) => {
      const ka = `${a.teacher?.collection ?? ''}\u0000${a.teacher?.folder_path ?? a.label}`;
      const kb = `${b.teacher?.collection ?? ''}\u0000${b.teacher?.folder_path ?? b.label}`;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });

function parts(ctx: Ctx, s: Series): string {
  const t = s.teacher;
  if (!t) return '';
  const out: string[] = [];
  if (t.part_min !== null && t.part_max !== null) out.push(ctx.ui(`parts ${t.part_min}–${t.part_max}`, `חלקים ${t.part_min}–${t.part_max}`));
  if (t.missing_parts.length) {
    const m = t.missing_parts.slice(0, 12).join(', ') + (t.missing_parts.length > 12 ? ' …' : '');
    out.push(ctx.ui(`missing ${m}`, `חסרים ${m}`));
  }
  return out.join(' · ');
}

/** The teacher's collections as closed groups (C2), an index over 8. */
function collections(ctx: Ctx, model: Model, groups: [string, Series[]][]): string {
  const secsL: Sec[] = groups.map(([c, ss], k) => ({
    id: `g-c${k + 1}`,
    label: c ? ctx.text(c) : ctx.ui('Other folders', 'תיקיות נוספות'),
    n: ss.length,
    meta: ctx.ui(`${ss.length} folders`, `${ss.length} תיקיות`),
    body:
      `<ul>` +
      ss
        .map((s) => {
          const p = parts(ctx, s);
          return `<li>${ctx.link(s)} <span class="count">${ctx.count(seriesRows(model, s).length)}${p ? ` · ${p}` : ''}</span></li>`;
        })
        .join('') +
      `</ul>`,
  }));
  const closed = groups.reduce((n, [, ss]) => n + ss.length, 0) > 30;
  return (
    (secsL.length > 8 ? sectionIndex(ctx, secsL.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { all: closed }) : closed ? expandAll(ctx) : '') +
    `<div class="groups">${secs(ctx, secsL, { closed, level: 2 })}</div>`
  );
}

function teacherPage(model: Model, ctx: Ctx, path: string, t: Teacher): string {
  const list = folders(model, t);
  const groups = new Map<string, Series[]>();
  for (const s of list) {
    const c = s.teacher?.collection ?? '';
    let g = groups.get(c);
    if (!g) groups.set(c, (g = []));
    g.push(s);
  }
  const sp = model.speaker(list[0]?.speaker_id);
  const name = SRC_NAMES[t] ?? [t, t];
  const total = list.reduce((n, s) => n + seriesRows(model, s).length, 0);
  const main =
    `<h1>${ctx.ui(...name)}</h1>` +
    lede(ctx, [sp ? ctx.link(sp) : '', ctx.ui(`${list.length} folders`, `${list.length} תיקיות`), nRecordings(ctx, total)]) +
    `<p>${ctx.ui('The folders as the teacher arranged them. Each file is also an ordinary recording page, filed under its sefer and subjects.', 'התיקיות כפי שסידר אותן מגיד השיעור. כל קובץ הוא גם דף הקלטה רגיל, המתויק לפי ספר ונושא.')}</p>` +
    collections(ctx, model, [...groups]);
  return ctx.layout({
    title: name[0],
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.series), href: '/series', name: S.series[0] }, { label: ctx.ui(...name), name: name[0] }],
    description: `${name[0]}: ${list.length} folders, ${total} recordings`,
    explore: sp ? `/speakers/${sp.id}` : '/browse',
    bodyClass: 'page-teacher',
  });
}

export default definePage<Data>({
  routes: (model) => [
    ...TEACHERS.map((t) => ({ path: `/teachers/${t}`, data: t as Data })),
    ...TEACHERS.flatMap((t) => folders(model, t).flatMap((s) => pagedRoutes<string>(s.path, s.id, seriesPages(model, s)))),
  ],
  render: (route, model, ctx) => {
    if (typeof route.data === 'string') return teacherPage(model, ctx, route.path, route.data);
    const r = route as Route<Paged<string>>;
    const s = model.seriesById(r.data.item)!;
    const t = s.src as Teacher;
    const tf = s.teacher;
    const facts = tf
      ? [
          tf.collection ? `${ctx.ui('Collection', 'אוסף')}: ${ctx.text(tf.collection)}` : '',
          tf.book ? `${ctx.ui('Book', 'ספר')}: ${ctx.text(tf.book)}` : '',
          parts(ctx, s),
        ].filter(Boolean)
      : [];
    return renderSeries(
      model,
      ctx,
      r,
      [
        { label: ctx.ui(...S.series), href: '/series', name: S.series[0] },
        { label: ctx.ui(...(SRC_NAMES[t] ?? [t, t])), href: `/teachers/${t}`, name: (SRC_NAMES[t] ?? [t])[0] },
      ],
      facts.length ? `<p class="count">${facts.join(' · ')}</p>` : '',
    );
  },
});
