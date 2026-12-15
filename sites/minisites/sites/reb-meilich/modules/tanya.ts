/**
 * His Tanya courses. `/tanya/`: for each part of Tanya he taught (`works`), a table of its chapters
 * (the rows' `section`, in the section subject's `ord`) against his courses on it (`series_id`), a
 * cell giving the shiurim of that course on that chapter and linking to them on the course page.
 * `/tanya/:series/`: one course, chapter by chapter, with an hours-heard bar; within a chapter, each
 * class (lib.ts `runs`) in its own order.
 * params:
 *   where: expr        the door's rows
 *   door: true         (index route only)
 *   works: [sid…]      the parts of Tanya, in order
 *   intro?: {he,en}
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { sections } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';
import { params, parentSid, runs, seconds, shiurim, srcName, t2, twoCopiesNote, SEP } from './lib';

function strs(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

/** The row's chapter within `work`: its first section whose parent subject is the work (`Subject.parent`), by subject `ord`. */
function chapterOf(ctx: SiteCtx, r: RecordingDetail, work: string): string | null {
  const s = r.section.filter((x) => parentSid(ctx, x) === work).sort((a, b) => (ctx.subject(a)?.ord ?? 1e6) - (ctx.subject(b)?.ord ?? 1e6));
  return s[0] ?? null;
}

function workOf(r: RecordingDetail, works: string[]): string | null {
  return works.find((w) => r.work.includes(w)) ?? null;
}

/** "Heichal Menachem · Series 2" from `Series.src` and `Series.series_no`. */
export function courseName(ctx: SiteCtx, id: string): string {
  const s = ctx.model.series.get(id);
  if (!s) return esc(id);
  const n = s.series_no != null ? `${SEP}${t2(`Series ${s.series_no}`, `סדרה ${s.series_no}`)}` : '';
  return `${srcName(ctx, s.src)}${n}`;
}

function courses(ctx: SiteCtx, rows: RecordingDetail[]): Map<string, RecordingDetail[]> {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) if (r.series_id) m.set(r.series_id, [...(m.get(r.series_id) ?? []), r]);
  return m;
}

function chId(ctx: SiteCtx, sec: string | null): string {
  return `ch-${sec ? ctx.sectionKey(sec) : 'other'}`.replace(/[^A-Za-z0-9_-]+/g, '-');
}

function chLabel(ctx: SiteCtx, sec: string | null): string {
  if (!sec) return ctx.t('other');
  const s = ctx.subject(sec);
  // The chapter's own label (`Subject.label_he` / `label_en`).
  return ctx.subjectHtml(sec) || esc(s?.slug ?? sec);
}

const tanya: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx) {
    const p = params(route);
    if (!route.path.includes(':series')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' } }];
    const rows = ctx.filter(ctx.rows, p['where']);
    const idx = ctx.routes.find((r) => r.module === 'site:tanya' && !r.path.includes(':'));
    const out: PageSpec[] = [];
    for (const [id, rs] of courses(ctx, rows)) {
      const s = ctx.model.series.get(id);
      const w = workOf(rs[0] as RecordingDetail, strs(p['works']));
      const wl = w ? ctx.subject(w) : undefined;
      const n = s?.series_no != null ? ` ${s.series_no}` : '';
      const src = s?.src === 'otzer' ? { he: 'אוצר החסידות', en: 'Otzer HaChassidus' } : { he: `היכל מנחם, סדרה${n}`, en: `Heichal Menachem, series${n}` };
      out.push({
        path: route.path.replace(':series', id),
        vars: { series: id },
        title: { he: `${wl?.label_he ?? 'תניא'}: ${src.he}`, en: `${wl?.label_en ?? wl?.label_he ?? 'Tanya'}: ${src.en}` },
        data: { id },
        ...(idx ? { trail: [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: ctx.base + idx.path, label: ctx.b(idx.title ?? { he: 'תניא', en: 'Tanya' }) }] } : {}),
      });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const works = strs(p['works']);
    const rows = ctx.filter(ctx.rows, p['where']);
    if (route.path.includes(':series')) return renderCourse(ctx, page, rows, works);
    const course = ctx.routes.find((r) => r.module === 'site:tanya' && r.path.includes(':series'));
    const out: string[] = [];
    for (const w of works) {
      const wr = rows.filter((r) => workOf(r, works) === w);
      if (!wr.length) continue;
      const srcRank = (id: string) => (ctx.model.series.get(id)?.src === 'hm' ? 0 : 1);
      const cs = [...courses(ctx, wr)].sort((a, b) => srcRank(a[0]) - srcRank(b[0]) || Number(a[0]) - Number(b[0]));
      const chs = [...new Set(wr.map((r) => chapterOf(ctx, r, w)))].sort((a, b) => (a ? ctx.subject(a)?.ord ?? 1e6 : 2e6) - (b ? ctx.subject(b)?.ord ?? 1e6 : 2e6));
      const href = (id: string, frag = '') => (course ? `${ctx.base}${course.path.replace(':series', id)}${frag}` : null);
      const head = cs.map(([id, rs]) => {
        const h = href(id);
        const t = `${courseName(ctx, id)}<span class="rm-tcol-n">${shiurim(ctx, rs)}</span>`;
        return `<th scope="col">${h ? `<a href="${esc(h)}">${t}</a>` : t}</th>`;
      }).join('');
      const body = chs.map((ch) => {
        const cells = cs.map(([id, rs]) => {
          const here = rs.filter((r) => chapterOf(ctx, r, w) === ch);
          if (!here.length) return '<td class="rm-empty"><span aria-label="0">–</span></td>';
          const h = href(id, `#${chId(ctx, ch)}`);
          const t = `${num(here.length)} <span class="rm-cell-h">${num(hours(seconds(here)))} ${ctx.t('hours')}</span>`;
          return `<td>${h ? `<a href="${esc(h)}">${t}</a>` : t}</td>`;
        }).join('');
        return `<tr><th scope="row">${chLabel(ctx, ch)}</th>${cells}</tr>`;
      }).join('');
      out.push(`<section class="rm-tanya"><h2>${ctx.subjectHtml(w)} <span class="rm-run-st">${shiurim(ctx, wr)}</span></h2><div class="rm-table-w"><table class="rm-table"><thead><tr><th scope="col">${t2('Chapter', 'פרק')}</th>${head}</tr></thead><tbody>${body}</tbody></table></div></section>`);
    }
    const intro = p['intro'] ? `<p class="rm-intro">${ctx.b(p['intro'] as Bilingual)}</p>` : '';
    const srcs = new Set(rows.map((r) => r.src));
    return `${pageHead(ctx, ctx.b(page.title), shiurim(ctx, rows))}${intro}${srcs.size > 1 ? twoCopiesNote(ctx) : ''}${out.join('')}`;
  },
};

function renderCourse(ctx: SiteCtx, page: PageSpec, rows: RecordingDetail[], works: string[]): string {
  const id = (page.data as { id: string }).id;
  const rs = rows.filter((r) => r.series_id === id);
  const w = workOf(rs[0] as RecordingDetail, works);
  const byCh = new Map<string | null, RecordingDetail[]>();
  for (const r of rs) {
    const c = w ? chapterOf(ctx, r, w) : null;
    byCh.set(c, [...(byCh.get(c) ?? []), r]);
  }
  const chs = [...byCh.keys()].sort((a, b) => (a ? ctx.subject(a)?.ord ?? 1e6 : 2e6) - (b ? ctx.subject(b)?.ord ?? 1e6 : 2e6));
  const total = seconds(rs);
  const progress = `<div class="ms-progress rm-bar" data-ms-progress data-ms-hours><progress max="${total}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(total))} ${ctx.t('hoursHeard')}</span></div>`;
  const playall = `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>`;
  const secs = chs.map((ch) => {
    const ordered = runs(ctx, byCh.get(ch) ?? []).flatMap((x) => x.rows);
    return { id: chId(ctx, ch), label: chLabel(ctx, ch), count: ordered.length, hours: hours(seconds(ordered)), body: ctx.list(ordered, { toolbar: false, cls: 'rm-gloss' }) };
  });
  const body = sections(ctx, secs, { index: 'none', closed: true, open: secs.slice(0, 1).map((x) => x.id) });
  const sub = `${courseName(ctx, id)}${SEP}${shiurim(ctx, rs)}`;
  // His other courses on the same part of Tanya (siblings), each with what it holds.
  const route = ctx.routes.find((r) => r.module === 'site:tanya' && r.path.includes(':series'));
  const srcRank = (x: string) => (ctx.model.series.get(x)?.src === 'hm' ? 0 : 1);
  const sibs = [...courses(ctx, rows.filter((r) => w !== null && workOf(r, works) === w))].filter(([x]) => x !== id).sort((a, b) => srcRank(a[0]) - srcRank(b[0]) || Number(a[0]) - Number(b[0]));
  const sibHtml = route && sibs.length
    ? `<p class="rm-sibs">${t2('His other courses on this:', 'קורסים נוספים שלו על זה:')} ${sibs.map(([x, xr]) => `<a href="${esc(ctx.base + route.path.replace(':series', x))}">${courseName(ctx, x)}</a> <span class="rm-cat-n">${shiurim(ctx, xr)}</span>`).join(' <span class="rm-or">·</span> ')}</p>`
    : '';
  return `${pageHead(ctx, w ? ctx.subjectHtml(w) : ctx.b(page.title), sub)}${sibHtml}<div class="rm-run rm-course" data-ms-course data-ms-queue>${progress}${playall}${body}</div>`;
}

export default tanya;
