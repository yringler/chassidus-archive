/**
 * One course (lib.ts `Course`): a chapter outline, each chapter → its classes → their parts,
 * played in that order.
 *
 * Order, from fields only:
 * - chapters: a row's sections of the course's work (`section`); a row on one section sits under
 *   it, a row on several under a heading naming all of them; rows on no section of the work sit
 *   under their maamar (`piece_sid`), else under "other". Chapters come in the order the course's
 *   rows first reach them (`Series.r` is in book order, `Series.order: "section"`);
 * - classes: `units[0].uid`, in the order the course first reaches them; a row with no class is a
 *   class of its own;
 * - parts: `units[0].ord`.
 * This keeps a class's parts together where `Series.r` interleaves two classes on one section
 * (reb-chaim-shalom.md "Data gaps" 1).
 *
 * params (on the route `/courses/:course/`):
 *   min_rows?: 5        series with fewer rows get no course (lib.ts `allCourses`)
 *   units?: [uid…]      classes with no series that are courses of their own
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, group, PAGE_SIZE, pagePath, pagerHtml, pageTitle, partLabel, secAllButton, sectionIndex, secId, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { allCourses, courseByKey, courseHref, courseTitle, coverageHtml, isComplete, langChip, rebbeLabel, type Course } from './lib';

/** Most chapters on a page shown as a group each; more are grouped in runs. */
const BLOCK = 8;
/** A page with more rows than this opens with its groups closed. */
const OPEN_MAX = 12;

interface Chapter { key: string; label: string; rows: RecordingDetail[] }
interface CoursePage { key: string; chunks: Chunk<{ key: string; label: string }>[]; paging: Paging }

function chapterOf(ctx: SiteCtx, c: Course, r: RecordingDetail): { key: string; label: string } {
  const scope = c.work ? `sec:${c.work.slice(5)}:` : null;
  const secs = r.section.filter((s) => !scope || s.startsWith(scope));
  const all = secs.length ? secs : r.section;
  if (all.length) {
    const sorted = [...all].sort((a, b) => (ctx.subject(a)?.ord ?? 0) - (ctx.subject(b)?.ord ?? 0));
    const label = sorted.map((s) => {
      const sub = ctx.subject(s);
      // A year section's short label drops its Rebbe, which a course across Rebbeim needs.
      return sub?.short && sub.short.method !== 'year_section' ? bi(sub.short.en ?? sub.label_en, sub.short.he ?? sub.label_he) || ctx.subjectHtml(s) : ctx.subjectHtml(s);
    }).join(' <span class="ms-sep" aria-hidden="true">·</span> ');
    return { key: sorted.join('+'), label };
  }
  if (r.piece_sid) {
    const pc = ctx.model.pieces.get(r.piece_sid);
    return { key: r.piece_sid, label: `<span dir="auto">${esc(pc?.label_he ?? ctx.subject(r.piece_sid)?.label_he ?? r.piece_sid)}</span>` };
  }
  return { key: '~', label: ctx.t('other') };
}

/** The course's rows as chapters → classes → parts (see the header). */
export function chapters(ctx: SiteCtx, c: Course): Chapter[] {
  return ctx.cache(`rc:chapters:${c.key}`, () => {
    const chs = new Map<string, Chapter>();
    const classAt = new Map<string, number>();
    c.rows.forEach((r, i) => {
      const ch = chapterOf(ctx, c, r);
      const cur = chs.get(ch.key) ?? { ...ch, rows: [] };
      cur.rows.push(r);
      chs.set(ch.key, cur);
      const ck = `${ch.key}|${classKey(c, r)}`;
      if (!classAt.has(ck)) classAt.set(ck, i);
    });
    for (const ch of chs.values()) {
      const pos = new Map(c.rows.map((r, i) => [r.id, i]));
      ch.rows.sort((a, b) =>
        (classAt.get(`${ch.key}|${classKey(c, a)}`) ?? 0) - (classAt.get(`${ch.key}|${classKey(c, b)}`) ?? 0)
        || partOrd(c, a) - partOrd(c, b)
        || (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
    }
    return [...chs.values()];
  });
}

function classKey(c: Course, r: RecordingDetail): string {
  const u = c.uid !== null ? r.units.find((x) => x.uid === c.uid) : r.units[0];
  return u ? `u${u.uid}` : `r${r.id}`;
}

function partOrd(c: Course, r: RecordingDetail): number {
  const u = c.uid !== null ? r.units.find((x) => x.uid === c.uid) : r.units[0];
  return u?.ord ?? r.part_no ?? 0;
}

/** One chapter's rows on a page: a heading per class when the chapter holds several. */
function chapterBody(ctx: SiteCtx, c: Course, rows: RecordingDetail[], hl: 3 | 4 = 3): string {
  const classes: { key: string; rows: RecordingDetail[] }[] = [];
  for (const r of rows) {
    const k = classKey(c, r);
    const last = classes[classes.length - 1];
    if (last && last.key === k) last.rows.push(r);
    else classes.push({ key: k, rows: [r] });
  }
  const x = (cls: { key: string; rows: RecordingDetail[] }) => (r: RecordingDetail): [string, string] | null => {
    if (!cls.key.startsWith('u')) return null;
    const uid = Number(cls.key.slice(1));
    const u = ctx.model.units.get(uid);
    return u && u.r.length > 1 ? partLabel(partOrd(c, r)) : null;
  };
  if (classes.length === 1) return ctx.list(rows, { x: x(classes[0] as { key: string; rows: RecordingDetail[] }), toolbar: false, cls: 'ms-course' });
  return classes.map((cls) => {
    const u = cls.key.startsWith('u') ? ctx.model.units.get(Number(cls.key.slice(1))) : undefined;
    const head = u && cls.rows.length > 1
      ? `<h${hl} class="rc-class"><span dir="auto">${esc(u.title)}</span> <span class="ms-n">${ctx.statsHtml(cls.rows)}</span></h${hl}>`
      : '';
    return `<div class="rc-classwrap">${head}${ctx.list(cls.rows, { x: x(cls), toolbar: false, cls: 'ms-course' })}</div>`;
  }).join('');
}

const rcCourse: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    if (!route.path.includes(':course')) throw new Error('site:course: the path needs :course');
    const out: PageSpec[] = [];
    for (const c of allCourses(ctx)) {
      const base = route.path.replace(':course', c.key);
      const groups = chapters(ctx, c).map((ch) => ({ group: { key: ch.key, label: ch.label }, rows: ch.rows }));
      const pages = chunkGroups(ctx, groups, PAGE_SIZE);
      const t = courseTitle(ctx, c);
      pages.forEach((chunks, i) => {
        out.push({ path: pagePath(base, i + 1), vars: { course: c.key }, title: pageTitle(t.plain, i + 1), data: { key: c.key, chunks, paging: { base, page: i + 1, pages: pages.length } } satisfies CoursePage });
      });
    }
    return out;
  },
  render(page, _route, ctx) {
    const d = page.data as CoursePage;
    const c = courseByKey(ctx, d.key) as Course;
    const t = courseTitle(ctx, c);
    const all = c.rows;
    const tags: string[] = [langChip(ctx, c.lang)];
    if (isComplete(ctx, c)) tags.push(`<span class="ms-badge">${ctx.b({ en: 'Whole sefer', he: 'כל הספר' })}</span>`);
    tags.push(`<span class="rc-rebbe">${rebbeLabel(ctx, c.rebbe)}</span>`);
    // The same sefer in the other language (pairs by `work`, fields only).
    const pair = allCourses(ctx).filter((o) => o.key !== c.key && o.work && o.work === c.work && o.lang !== c.lang);
    for (const o of pair) {
      const h = courseHref(ctx, o);
      if (h) tags.push(`<a class="rc-pair" href="${esc(h)}">${ctx.b({ en: 'Also in', he: 'גם ב' })}${ctx.t(o.lang ?? 'he')}${pair.length > 1 ? `: ${courseTitle(ctx, o).html}` : ''}</a>`);
    }
    const back = ctx.href('site:courses', (q) => !q['lang']);
    if (back) tags.push(`<a class="ry-back" href="${esc(back)}">${ctx.b({ en: 'All courses', he: 'כל הקורסים' })}</a>`);
    const units = new Set(all.map((r) => r.units[0]?.uid ?? `r${r.id}`)).size;
    const sub = `${ctx.b({ en: `${num(units)} classes`, he: `${num(units)} שיעורים` })} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.statsHtml(all)}`;
    const ids = ctx.shard(`ids-${c.key}`, all.map((r) => r.id));
    const progress = `<div class="ms-progress" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${all.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(all.length)} ${ctx.t('heard')}</span></div>`;
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    // Up to BLOCK chapters on a page: a group each. More: groups of consecutive chapters
    // ("chapter 1 – chapter 8"), each chapter a subheading inside, so the page opens on a short index.
    const chapterHtml = (ch: (typeof d.chunks)[number], lv: 2 | 3) => {
      const label = `${ch.group.label}${ch.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      return { label, body: chapterBody(ctx, c, ch.rows, lv === 3 ? 4 : 3), id: secId('ch-', `${ch.group.key}${ch.cont ? `-${ch.start}` : ''}`) };
    };
    let secs: Sec[];
    if (d.chunks.length <= BLOCK) {
      secs = d.chunks.map((ch) => {
        const x = chapterHtml(ch, 2);
        return { id: x.id, label: x.label, count: ch.rows.length, body: x.body };
      });
    } else {
      const nb = Math.ceil(d.chunks.length / BLOCK);
      const per = Math.ceil(d.chunks.length / nb);
      secs = [];
      for (let i = 0; i < d.chunks.length; i += per) {
        const part = d.chunks.slice(i, i + per);
        const first = part[0] as (typeof d.chunks)[number];
        const last = part[part.length - 1] as (typeof d.chunks)[number];
        const body = part.map((ch) => {
          const x = chapterHtml(ch, 3);
          return `<section class="rc-ch" id="${esc(x.id)}"><h3 class="rc-ch-t">${x.label} <span class="ms-n">${num(ch.rows.length)}</span></h3>${x.body}</section>`;
        }).join('');
        const label = part.length > 1 ? `${first.group.label} <span class="rc-dash" aria-hidden="true">–</span> ${last.group.label}` : first.group.label;
        secs.push({ id: secId('chs-', `${first.group.key}-${first.start}`), label, count: part.reduce((a, ch) => a + ch.rows.length, 0), body });
      }
    }
    // Groups start closed once the page holds more than a screenful of rows (COMPACT), with an
    // index of the groups (whose counts are the rows each holds) and the expand-all toggle.
    const total = secs.reduce((a, x) => a + x.count, 0);
    const closed = secs.length > 1 && total > OPEN_MAX;
    const groups = secs.map((x) => group(x.label, x.body ?? '', { id: x.id, count: x.count, level: 2, open: !closed })).join('');
    const body = secs.length <= 1
      ? (secs[0]?.body ?? '')
      : `${secs.length > 3 ? sectionIndex(ctx, secs) : closed ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : ''}${closed && secs.length >= 4 ? `<div class="ms-secs-grid">${groups}</div>` : groups}`;
    const why = d.paging.pages > 1 && d.paging.page === 1
      ? `<p class="ms-note" data-paged-why>${ctx.b({ en: `${num(all.length)} recordings in book order, 200 a page; the chapters run on across pages.`, he: `${num(all.length)} הקלטות לפי סדר הספר, 200 בעמוד; הפרקים ממשיכים מעמוד לעמוד.` })}</p>`
      : '';
    const cov = coverageHtml(ctx, c);
    return `${pageHead(ctx, t.html, sub)}<p class="ry-course-tags">${tags.filter(Boolean).join(' ')}</p>${cov ? `<div class="rc-cov-wrap">${cov}</div>` : ''}${why}<div data-ms-queue data-ms-course>${progress}${playAll}${body}</div>${pagerHtml(ctx, d.paging)}`;
  },
};
export default rcCourse;
