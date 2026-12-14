/**
 * course: an ordered course with progress (from the local "heard" set).
 * params:
 *   series?: "614"                       one fixed series
 *   by?: "series" | "speaker" | "event" | "unit"
 *        with the path var :series / :speaker / :event / :unit — one page per value
 *        (speaker: his series in the selection as courses, loose rows last;
 *         event: derived farbrengen events, see build/derive.ts)
 *   where?: expr                          narrows the rows first
 *   min?: 2                               leave out series/events/units with fewer rows
 *   coverage?: sid                        a work whose numbered sections become a tick bar
 *   complete?: ["717", …]                series ids marked "Complete cycle" in their heading
 *   my_teacher?: false                    by=speaker: a "Make him my teacher" button (section pages
 *                                          then open on his group)
 *   outline?: [levels]                    a course over 400 rows becomes an outline of narrower courses
 *                                          (framework/modules/outline.ts; default book, series, part,
 *                                          decade, year, month); up to 400 rows: 200 a page at
 *                                          /page/2/ (progress counts the whole course on every page).
 *   order?: "series" | "section"          "series" (default): the series' own member order.
 *                                          "section": a series whose rows mostly carry a numbered
 *                                          section of its work plays in section order (front matter
 *                                          first), keeping the series order within a section (HM
 *                                          part_no is the part within a chapter, so upload order can
 *                                          put chapter 10 before 6)
 *   progress?: "count" | "hours"          "hours": the bar weighs each class by its length
 *                                          ("12 / 117 hours heard")
 *   next_up?: false                       a "Next up: class 12 of 80" link to the first class not heard,
 *                                          across the course's pages (client hook data-ms-next)
 *   marks?: false                         a "mark heard" toggle on each row (client hook data-ms-marks)
 */
import type { Bilingual, RecordingDetail, Series } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../shared/format';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../outline';
import { bySeries, chunkGroups, group, partStrip, secId, TRIGGER_ROWS, dayHtml, hebYear, numParam, numericTail, pagePath, pagerHtml, PAGE_SIZE, pageTitle, partLabel, rowsUnder, seriesTitle, sortInClass, str, yearNum, type Chunk, type Paging, type Params } from '../util';

interface CourseData { title: string; parts: { title: string | null; rows: RecordingDetail[] }[]; all: RecordingDetail[] }
interface CoursePage { course: CourseData; chunks: Chunk<{ title: string | null; n: number }>[]; paging: Paging; pageIds?: string[][]; trail?: Crumb[]; unsplit?: boolean }

const VARS: Record<string, string> = { series: ':series', speaker: ':speaker', event: ':event', unit: ':unit' };

function plain(ctx: SiteCtx, html: string): Bilingual {
  void ctx;
  const t = html.replace(/<span class="ui-he"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const h = html.replace(/<span class="ui-en"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return { en: t.trim(), he: h.trim() };
}

/**
 * A series' member order (ordinals) by section: when at least half its rows carry a numbered
 * section of the series' work, rows sort by that section (named front-matter sections first, by
 * subject order), keeping the series order within a section; a row with no section keeps the rank
 * of the row before it. Otherwise the series order unchanged.
 */
export function sectionOrder(ctx: SiteCtx, s: Series): number[] {
  const rows = s.r.map((o) => ctx.model.rows[o]).filter((r): r is RecordingDetail => r !== undefined);
  const scope = s.work ? `sec:${s.work.slice(5)}:` : null;
  const rank = (r: RecordingDetail): number | null => {
    let best: number | null = null;
    for (const sid of r.section) {
      const sub = ctx.subject(sid);
      if (!sub || (scope && !sid.startsWith(scope))) continue;
      const n = numericTail(sid);
      const k = n !== null ? 100000 + n : sub.ord;
      if (best === null || k < best) best = k;
    }
    return best;
  };
  const numbered = rows.filter((r) => r.section.some((x) => numericTail(x) !== null && (!scope || x.startsWith(scope)))).length;
  if (!rows.length || numbered < rows.length / 2) return s.r;
  let last = -1;
  const keyed = rows.map((r, i) => {
    const k = rank(r) ?? last;
    last = k;
    return { o: r.o, k, i };
  });
  keyed.sort((a, b) => a.k - b.k || a.i - b.i);
  return keyed.map((x) => x.o);
}

function seriesPart(ctx: SiteCtx, id: string | null, rows: RecordingDetail[], by: 'series' | 'section' = 'series') {
  const s = id ? ctx.model.series.get(id) : undefined;
  const members = s ? (by === 'section' ? ctx.cache(`course:secorder:${s.id}`, () => sectionOrder(ctx, s)) : s.r) : null;
  const order = members ? new Map(members.map((o, i) => [o, i])) : null;
  const sorted = order ? [...rows].sort((a, b) => (order.get(a.o) ?? 1e9) - (order.get(b.o) ?? 1e9)) : sortInClass(rows);
  return { title: s ? seriesTitle(ctx, s) : null, rows: sorted };
}

function build(route: { path: string; params?: Params; title?: Bilingual }, ctx: SiteCtx): PageSpec[] {
  const p = (route.params ?? {}) as Params;
  const rows = ctx.filter(ctx.rows, p['where']);
  const min = numParam(p, 'min', 2);
  const by = str(p, 'by');
  const fixed = str(p, 'series');
  const ord = str(p, 'order') ?? 'series';
  if (ord !== 'series' && ord !== 'section') throw new Error('module course: params.order must be "series" or "section"');
  const sp = (ctx2: SiteCtx, id: string | null, rs: RecordingDetail[]) => seriesPart(ctx2, id, rs, ord);
  const mk = (path: string, vars: Record<string, string>, d: CourseData): PageSpec => ({ path, vars, title: route.title ?? plain(ctx, d.title), data: d });
  if (fixed) {
    const rs = rows.filter((r) => r.series_id === fixed);
    const part = sp(ctx, fixed, rs);
    return [mk(route.path, {}, { title: part.title ?? esc(fixed), parts: [{ title: null, rows: part.rows }], all: part.rows })];
  }
  if (!by || !VARS[by]) throw new Error('module course: params.series or params.by (series | speaker | event | unit) is required');
  if (!route.path.includes(VARS[by] as string)) throw new Error(`module course: by=${by} needs ${VARS[by]} in the path`);
  const v = by;
  const out: PageSpec[] = [];
  if (by === 'series') {
    for (const [id, rs] of bySeries(rows)) {
      if (!id || rs.length < min) continue;
      const part = sp(ctx, id, rs);
      out.push(mk(route.path.replace(':series', id), { [v]: id }, { title: part.title ?? esc(id), parts: [{ title: null, rows: part.rows }], all: part.rows }));
    }
  } else if (by === 'speaker') {
    const m = new Map<number, RecordingDetail[]>();
    for (const r of rows) if (r.speaker_id !== null) m.set(r.speaker_id, [...(m.get(r.speaker_id) ?? []), r]);
    for (const [id, rs] of m) {
      if (rs.length < 1) continue;
      const parts = bySeries(rs, ctx).map(([sid, xs]) => {
        const part = sp(ctx, sid, xs);
        return { ...part, title: part.title ?? ctx.t('other') };
      });
      out.push(mk(route.path.replace(':speaker', String(id)), { [v]: String(id) }, { title: ctx.speakerHtml(id), parts, all: rs }));
    }
  } else if (by === 'event') {
    for (const e of ctx.events(p['where'])) {
      if (e.rows.length < Math.min(min, 1)) continue;
      const y = e.year ? yearNum(e.year) : null;
      const label = e.label ? `<span dir="auto">${esc(e.label)}</span> · ` : '';
      const t = `${label}${e.cal ? dayHtml(ctx, e.cal) : ''}${y ? ` <span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>` : ''}`;
      out.push(mk(route.path.replace(':event', e.key), { [v]: e.key }, { title: t || ctx.t('other'), parts: [{ title: e.speaker !== null ? ctx.speakerHtml(e.speaker) : null, rows: e.rows }], all: e.rows }));
    }
  } else if (by === 'unit') {
    const m = new Map<number, RecordingDetail[]>();
    for (const r of rows) for (const u of r.units) m.set(u.uid, [...(m.get(u.uid) ?? []), r]);
    for (const [uid, rs] of m) {
      if (rs.length < min) continue;
      const u = ctx.model.units.get(uid);
      const sorted = [...rs].sort((a, b) => (a.units.find((x) => x.uid === uid)?.ord ?? 0) - (b.units.find((x) => x.uid === uid)?.ord ?? 0));
      out.push(mk(route.path.replace(':unit', String(uid)), { [v]: String(uid) }, { title: `<span dir="auto">${esc(u?.title ?? String(uid))}</span>`, parts: [{ title: null, rows: sorted }], all: sorted }));
    }
  }
  return out;
}

/** Kept here for the modules that import it from course. */
export { hebYear };

function coverageBar(ctx: SiteCtx, work: string, rows: RecordingDetail[]): string {
  const w = ctx.subject(work);
  if (!w) return '';
  const kids = (ctx.model.children.get(w.i) ?? []).filter((k) => numericTail(k.sid) !== null).sort((a, b) => (numericTail(a.sid) ?? 0) - (numericTail(b.sid) ?? 0));
  if (!kids.length) return '';
  let have = 0;
  const ticks = kids.map((k) => {
    const on = rowsUnder(ctx, rows, k.sid).length > 0;
    if (on) have++;
    const n = numericTail(k.sid) as number;
    return `<li class="${on ? 'on' : 'off'}" title="${n}"><span class="ms-vh">${n}${on ? '' : ' –'}</span></li>`;
  }).join('');
  return `<figure class="ms-coverage"><figcaption>${ctx.t('coverage')}: ${ctx.subjectHtml(work)} — ${have} / ${kids.length}</figcaption><ol class="ms-ticks chips" style="--n:${kids.length}">${ticks}</ol></figure>`;
}

/** The course narrowed to `rows` (an outline's child), parts and order kept. */
function narrow(d: CourseData, rows: RecordingDetail[], label: string | null): CourseData {
  if (rows.length === d.all.length) return d;
  const set = new Set(rows);
  return {
    title: label ? `${d.title} · ${label}` : d.title,
    parts: d.parts.map((x) => ({ title: x.title, rows: x.rows.filter((r) => set.has(r)) })).filter((x) => x.rows.length),
    all: d.all.filter((r) => set.has(r)),
  };
}

/** One course → its pages (page 1 at the course path, then /page/n/). */
function paginate(ctx: SiteCtx, spec: PageSpec, size: number, trail: Crumb[] = [], unsplit = false): PageSpec[] {
  const d = spec.data as CourseData;
  const pages = chunkGroups(ctx, d.parts.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), size);
  const multi = d.parts.filter((x) => x.rows.length).length > 1;
  const labels = pages.map((c) => (multi && c[0]?.group.title ? c[0].group.title : ''));
  const pageIds = pages.map((chunks) => chunks.flatMap((c) => c.rows.map((r) => r.id)));
  return pages.map((chunks, i) => ({
    path: pagePath(spec.path, i + 1),
    vars: spec.vars,
    title: pageTitle(spec.title, i + 1),
    data: { course: d, chunks, paging: { base: spec.path, page: i + 1, pages: pages.length, labels }, pageIds, trail, unsplit } satisfies CoursePage,
  }));
}

const course: ModuleDef = {
  name: 'course',
  pages(route, ctx) {
    const size = PAGE_SIZE;
    const levels = outlineLevels(ctx, (route.params ?? {}) as Params, ['book', 'series', 'part', 'decade', 'year', 'month']);
    return build(route, ctx).flatMap((s) => {
      const d = s.data as CourseData;
      return outlinePages(ctx, d.all, {
        path: s.path,
        title: s.title,
        vars: s.vars,
        levels,
        // A list over one page (200) becomes narrower pages when a level divides it (owner #13.3).
        max: PAGE_SIZE,
        stamp: { course: d },
        leaf: (rows, at) => paginate(ctx, { path: at.path, vars: at.vars, title: at.title, data: narrow(d, rows, at.label) }, size, at.trail, at.unsplit === true),
      });
    });
  },
  render(page, route, ctx) {
    if (isOutline(page.data)) return renderOutline(ctx, page);
    const { course: d, chunks, paging, pageIds, trail, unsplit } = page.data as CoursePage;
    const rp = (route.params ?? {}) as Params;
    const cov = str(rp, 'coverage');
    const slugOf = (pre: string) => `${pre}-${paging.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`;
    const byHours = str(rp, 'progress') === 'hours';
    const durs = () => d.all.map((r) => r.duration_s ?? 0);
    let progress: string;
    if (byHours) {
      // Hours: every class weighs its length; the shard carries the ids and their durations.
      const total = durs().reduce((a, b) => a + b, 0);
      const url = ctx.shard(slugOf('course-h'), { ids: d.all.map((r) => r.id), d: durs() });
      progress = `<div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(url)}"><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(total))} ${ctx.t('hoursHeard')}</span></div>`;
    } else {
      // Progress counts the whole course: on a paged course the ids come from a shard.
      const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(slugOf('course'), d.all.map((r) => r.id)))}"` : '';
      progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${d.all.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${d.all.length} ${ctx.t('heard')}</span></div>`;
    }
    const next = rp['next_up'] === true && pageIds
      ? `<p class="ms-nextup" data-ms-next="${esc(ctx.shard(slugOf('next'), { p: pageIds, d: durs() }))}" data-ms-base="${esc(ctx.base + paging.base)}" hidden></p>`
      : '';
    const marks = rp['marks'] === true ? ' data-ms-marks' : '';
    const multi = d.parts.filter((x) => x.rows.length).length > 1;
    const cp = (route.params ?? {})['complete'];
    const complete = new Set(Array.isArray(cp) ? cp.map(String) : []);
    const pageN = chunks.reduce((a, c) => a + c.rows.length, 0);
    const part = (c: Chunk<{ title: string | null; n: number }>, rs: RecordingDetail[], from: number) =>
      ctx.list(rs, { x: (_r, i) => partLabel(from + i + 1), toolbar: false, cls: 'ms-course' });
    let strip = '';
    let parts: string;
    if (!multi && pageN > TRIGGER_ROWS) {
      // C6: one ordered course, no natural headings: ranges of 20 parts as closed groups.
      const rows = chunks.flatMap((c) => c.rows.map((r, i) => ({ r, at: c.start + i, c })));
      const first = rows[0]?.at ?? 0;
      const ps = partStrip(ctx, rows.length, 20);
      strip = ps.strip.replace(/#p-(\d+)">(\d+)–(\d+)</g, (_m, a: string, _b: string, z: string) => {
        const f = first + Number(a);
        const t = first + Number(z);
        return `#p-${f}">${num(f)}–${num(t)}<`;
      });
      const ttl = (r: RecordingDetail) => `<span dir="auto">${esc((r.title.trim() || r.id).slice(0, 48))}</span>`;
      parts = ps.ranges.map((g) => {
        const rs = rows.slice(g.from - 1, g.to);
        const a = rs[0] as (typeof rows)[number];
        const z = rs[rs.length - 1] as (typeof rows)[number];
        const label = `<span class="ui-en">Parts ${num(a.at + 1)}–${num(z.at + 1)}</span><span class="ui-he" lang="he" dir="rtl">חלקים ${num(a.at + 1)}–${num(z.at + 1)}</span> <span class="ms-q">${ttl(a.r)}${rs.length > 1 ? ` … ${ttl(z.r)}` : ''}</span>`;
        return group(label, part(a.c, rs.map((x) => x.r), a.at), { id: `p-${a.at + 1}`, count: rs.length });
      }).join('');
    } else {
      parts = chunks
        .map((c) => {
          // A long part: its rows in closed ranges of 20 (nested groups), else one list.
          const list = c.rows.length > TRIGGER_ROWS
            ? Array.from({ length: Math.ceil(c.rows.length / 20) }, (_, k) => {
              const rs = c.rows.slice(k * 20, k * 20 + 20);
              const f = c.start + k * 20 + 1;
              const lab = `<span class="ui-en">Parts ${num(f)}–${num(f + rs.length - 1)}</span><span class="ui-he" lang="he" dir="rtl">חלקים ${num(f)}–${num(f + rs.length - 1)}</span>`;
              return group(lab, part(c, rs, f - 1), { id: `p-${c.group.n + 1}-${f}`, count: rs.length, open: false, level: 3 });
            }).join('')
            : part(c, c.rows, c.start);
          const sid = d.parts[c.group.n]?.rows[0]?.series_id ?? null;
          const badge = sid && complete.has(sid) ? ` <span class="ms-badge">${ctx.t('completeCycle')}</span>` : '';
          if (!(c.group.title && multi)) return list;
          // Natural headings (series, sections): groups the build closes when the page is long.
          const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
          return group(`${c.group.title}${badge}${cont}`, list, { count: c.rows.length, id: secId('g-', `${c.group.n + 1}${c.cont ? `-${c.start}` : ''}`), cls: 'ms-course-part' });
        })
        .join('');
    }
    const playAll = d.all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const pager = pagerHtml(ctx, paging);
    const sp = page.vars['speaker'];
    const mt = sp && str(route.params ?? {}, 'by') === 'speaker' && (route.params ?? {})['my_teacher'] === true
      ? `<p><button type="button" class="ms-btn ms-myteacher" data-ms-myteacher="${esc(sp)}" aria-pressed="false">${ctx.t('myTeacherSet')}</button></p>`
      : '';
    return `${pageHead(ctx, d.title, ctx.statsHtml(d.all))}${trailHtml(ctx, trail ?? [], unsplit === true)}${mt}${cov ? coverageBar(ctx, cov, d.all) : ''}${strip}<div data-ms-queue data-ms-course${marks}>${progress}${next}${playAll}${parts}</div>${pager}`;
  },
};
export default course;
