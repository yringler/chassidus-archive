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
 *   page_size?: 75                        rows per page; a longer course is split at /page/2/ …
 *                                          (progress counts the whole course)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum } from '../../shared/format';
import { bySeries, chunkGroups, dayHtml, numParam, numericTail, pagePath, pagerHtml, pageSize, pageTitle, partLabel, rowsUnder, seriesTitle, sortInClass, str, yearNum, type Chunk, type Paging, type Params } from '../util';

interface CourseData { title: string; parts: { title: string | null; rows: RecordingDetail[] }[]; all: RecordingDetail[] }
interface CoursePage { course: CourseData; chunks: Chunk<{ title: string | null; n: number }>[]; paging: Paging }

const VARS: Record<string, string> = { series: ':series', speaker: ':speaker', event: ':event', unit: ':unit' };

function plain(ctx: SiteCtx, html: string): Bilingual {
  void ctx;
  const t = html.replace(/<span class="ui-he"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const h = html.replace(/<span class="ui-en"[^>]*>.*?<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return { en: t.trim(), he: h.trim() };
}

function seriesPart(ctx: SiteCtx, id: string | null, rows: RecordingDetail[]) {
  const s = id ? ctx.model.series.get(id) : undefined;
  const order = s ? new Map(s.r.map((o, i) => [o, i])) : null;
  const sorted = order ? [...rows].sort((a, b) => (order.get(a.o) ?? 1e9) - (order.get(b.o) ?? 1e9)) : sortInClass(rows);
  return { title: s ? seriesTitle(ctx, s) : null, rows: sorted };
}

function build(route: { path: string; params?: Params; title?: Bilingual }, ctx: SiteCtx): PageSpec[] {
  const p = (route.params ?? {}) as Params;
  const rows = ctx.filter(ctx.rows, p['where']);
  const min = numParam(p, 'min', 2);
  const by = str(p, 'by');
  const fixed = str(p, 'series');
  const mk = (path: string, vars: Record<string, string>, d: CourseData): PageSpec => ({ path, vars, title: route.title ?? plain(ctx, d.title), data: d });
  if (fixed) {
    const rs = rows.filter((r) => r.series_id === fixed);
    const part = seriesPart(ctx, fixed, rs);
    return [mk(route.path, {}, { title: part.title ?? esc(fixed), parts: [{ title: null, rows: part.rows }], all: part.rows })];
  }
  if (!by || !VARS[by]) throw new Error('module course: params.series or params.by (series | speaker | event | unit) is required');
  if (!route.path.includes(VARS[by] as string)) throw new Error(`module course: by=${by} needs ${VARS[by]} in the path`);
  const v = by;
  const out: PageSpec[] = [];
  if (by === 'series') {
    for (const [id, rs] of bySeries(rows)) {
      if (!id || rs.length < min) continue;
      const part = seriesPart(ctx, id, rs);
      out.push(mk(route.path.replace(':series', id), { [v]: id }, { title: part.title ?? esc(id), parts: [{ title: null, rows: part.rows }], all: part.rows }));
    }
  } else if (by === 'speaker') {
    const m = new Map<number, RecordingDetail[]>();
    for (const r of rows) if (r.speaker_id !== null) m.set(r.speaker_id, [...(m.get(r.speaker_id) ?? []), r]);
    for (const [id, rs] of m) {
      if (rs.length < 1) continue;
      const parts = bySeries(rs).map(([sid, xs]) => {
        const part = seriesPart(ctx, sid, xs);
        return { ...part, title: part.title ?? ctx.t('other') };
      });
      out.push(mk(route.path.replace(':speaker', String(id)), { [v]: String(id) }, { title: ctx.speakerHtml(id), parts, all: rs }));
    }
  } else if (by === 'event') {
    for (const e of ctx.events(p['where'])) {
      if (e.rows.length < Math.min(min, 1)) continue;
      const y = e.year ? yearNum(e.year) : null;
      const label = e.label ? `<span dir="auto">${esc(e.label)}</span> · ` : '';
      const t = `${label}${dayHtml(ctx, e.cal)}${y ? ` <span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>` : ''}`;
      out.push(mk(route.path.replace(':event', e.key), { [v]: e.key }, { title: t, parts: [{ title: e.speaker !== null ? ctx.speakerHtml(e.speaker) : null, rows: e.rows }], all: e.rows }));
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

/** 5752 → תשנ"ב (thousands dropped). */
export function hebYear(y: number): string {
  const s = hebNum(y % 1000);
  return s.length > 1 ? `${s.slice(0, -1)}״${s.slice(-1)}` : `${s}׳`;
}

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
  return `<figure class="ms-coverage"><figcaption>${ctx.t('coverage')}: ${ctx.subjectHtml(work)} — ${have} / ${kids.length}</figcaption><ol class="ms-ticks" style="--n:${kids.length}">${ticks}</ol></figure>`;
}

/** One course → its pages (page 1 at the course path, then /page/n/). */
function paginate(ctx: SiteCtx, spec: PageSpec, size: number): PageSpec[] {
  const d = spec.data as CourseData;
  const pages = chunkGroups(ctx, d.parts.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), size);
  const multi = d.parts.filter((x) => x.rows.length).length > 1;
  const labels = pages.map((c) => (multi && c[0]?.group.title ? c[0].group.title : ''));
  return pages.map((chunks, i) => ({
    path: pagePath(spec.path, i + 1),
    vars: spec.vars,
    title: pageTitle(spec.title, i + 1),
    data: { course: d, chunks, paging: { base: spec.path, page: i + 1, pages: pages.length, labels } } satisfies CoursePage,
  }));
}

const course: ModuleDef = {
  name: 'course',
  pages(route, ctx) {
    const size = pageSize(route.params ?? {});
    return build(route, ctx).flatMap((s) => paginate(ctx, s, size));
  },
  render(page, route, ctx) {
    const { course: d, chunks, paging } = page.data as CoursePage;
    const cov = str(route.params ?? {}, 'coverage');
    // Progress counts the whole course: on a paged course the ids come from a shard.
    const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`course-${paging.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`, d.all.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${d.all.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${d.all.length} ${ctx.t('heard')}</span></div>`;
    const multi = d.parts.filter((x) => x.rows.length).length > 1;
    const cp = (route.params ?? {})['complete'];
    const complete = new Set(Array.isArray(cp) ? cp.map(String) : []);
    const parts = chunks
      .map((c) => {
        const list = ctx.list(c.rows, { x: (_r, i) => partLabel(c.start + i + 1), toolbar: false, cls: 'ms-course' });
        const sid = d.parts[c.group.n]?.rows[0]?.series_id ?? null;
        const badge = sid && complete.has(sid) ? ` <span class="ms-badge">${ctx.t('completeCycle')}</span>` : '';
        const h = c.group.title && multi ? `<h2>${c.group.title}${badge}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}</h2>` : '';
        return h ? `<section class="ms-course-part">${h}${list}</section>` : list;
      })
      .join('');
    const playAll = d.all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const pager = pagerHtml(ctx, paging);
    const sp = page.vars['speaker'];
    const mt = sp && str(route.params ?? {}, 'by') === 'speaker' && (route.params ?? {})['my_teacher'] === true
      ? `<p><button type="button" class="ms-btn ms-myteacher" data-ms-myteacher="${esc(sp)}" aria-pressed="false">${ctx.t('myTeacherSet')}</button></p>`
      : '';
    return `${pageHead(ctx, d.title, ctx.statsHtml(d.all))}${mt}${cov ? coverageBar(ctx, cov, d.all) : ''}<div data-ms-queue data-ms-course>${progress}${playAll}${parts}</div>${pager}`;
  },
};
export default course;
