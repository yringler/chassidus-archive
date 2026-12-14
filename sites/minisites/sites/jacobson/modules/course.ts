/**
 * jacobson's course reader: one English course (a series) as a sefer, read in order.
 * params:
 *   course: key            every route of one course shares it; the `grid` route holds the definition
 *   kind: "grid" | "before" | "after" | "chapter"
 *   (grid only)
 *   series: id             the course's series (`series_id`)
 *   work: sid              the part of the sefer; a row's chapter is its `section` under it
 *   chapters?: number      chapters the sefer has: the rest show as "not recorded" cells
 *   before?, after?: {key, path, title, short}   the parts around the chapters: the rows with no chapter
 *                          (no numbered section in the data), summaries (`class_kind`) after, the rest
 *                          (and the front matter's rows, `Subject.level` front_matter) before
 *   intro?: {he,en}        a paragraph under the heading
 *   others?: path          another mini-site's page of the same chapter (`/tanya/likkutei-amarim/:n/`)
 *   also?: {title, where}  this teacher's other classes on the chapter (by `section`), under the list
 *
 * The grid page: progress and next-up over the whole course, the parts in order, the chapter grid
 * (each cell its class count, hours and a bar that fills as the visitor listens). A stop page: its
 * classes in `units[].ord` order with mark-heard toggles, the next stop's link after the last one,
 * the chapter strip, and links out. Each row is labelled with its taped lesson and side (`lesson`),
 * so the two sides of one lesson read as one class.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import { siblings } from '../../../framework/modules/util';
import { bil, course, lessonCount, lessonX, othersHref, params, progressHtml, stopShard, t2, type Course, type Stop } from './lib';

function head(ctx: Parameters<ModuleDef['render']>[2], title: string, sub: string): string {
  return `<header class="ms-pagehead"><h1>${title}</h1><p class="ms-sub">${sub}</p></header>`;
}

function cell(ctx: Parameters<ModuleDef['render']>[2], c: Course, s: Stop): string {
  const h = hours(s.rows.reduce((a, r) => a + (r.duration_s ?? 0), 0));
  const label = s.n !== null
    ? `<span class="jc-cell-n">${num(s.n)}</span>`
    : `<span class="jc-cell-w">${ctx.b(s.short)}</span>`;
  const aria = s.n !== null ? `${s.title.en}: ${s.rows.length} recordings, ${h} hours` : `${s.short.en}: ${s.rows.length} recordings, ${h} hours`;
  return `<li class="jc-cell${s.n === null ? ' jc-cell-part' : ''}"><a href="${esc(ctx.base + s.path)}" data-ms-ids-groups="${esc(stopShard(ctx, c, s))}" aria-label="${esc(aria)}">${label}<span class="jc-cell-c"><span data-ms-heard hidden>0</span>${num(s.rows.length)} <span class="jc-cell-h">· ${num(h)} h</span></span><span class="jc-cell-bar" aria-hidden="true"></span></a></li>`;
}

function grid(ctx: Parameters<ModuleDef['render']>[2], c: Course): string {
  const chapters = c.stops.filter((s) => s.n !== null);
  const parts = c.stops.filter((s) => s.n === null);
  const max = c.chapters ?? Math.max(0, ...chapters.map((s) => s.n as number));
  const byN = new Map(chapters.map((s) => [s.n as number, s]));
  let cells = '';
  for (let n = 1; n <= max; n++) {
    const s = byN.get(n);
    cells += s ? cell(ctx, c, s) : `<li class="jc-cell jc-cell-none"><span><span class="jc-cell-n">${num(n)}</span><span class="jc-cell-c">${t2('not recorded', 'לא הוקלט')}</span></span></li>`;
  }
  const before = parts.filter((s) => c.stops.indexOf(s) === 0);
  const after = parts.filter((s) => c.stops.indexOf(s) > 0);
  const partList = (ps: Stop[]) => ps.length ? `<ol class="jc-parts">${ps.map((s) => cell(ctx, c, s)).join('')}</ol>` : '';
  const legend = `<p class="jc-grid-legend">${t2('Each square is a chapter: its recordings and hours. It fills in as you listen.', 'כל ריבוע הוא פרק: מספר ההקלטות והשעות. הוא מתמלא כשאתם מאזינים.')}</p>`;
  return `${partList(before)}<nav class="jc-grid-wrap" data-sec-index aria-label="Chapters" data-he-label="פרקים">${legend}<ol class="jc-grid">${cells}</ol></nav>${partList(after)}`;
}

/** The classes of a stop, playable in order, with mark-heard toggles and this stop's progress. */
function stopList(ctx: Parameters<ModuleDef['render']>[2], s: Stop): string {
  const n = s.rows.length;
  const prog = `<div class="ms-progress" data-ms-progress><progress max="${n}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${n} ${ctx.t('heard')}</span></div>`;
  const x = s.rows.some((r) => r.lesson) ? (r: RecordingDetail) => lessonX(r) ?? null : undefined;
  return `<div class="jc-stop" data-ms-queue data-ms-course data-ms-marks>${prog}${ctx.list(s.rows, { cls: 'jc-classes', ...(x ? { x } : {}) })}</div>`;
}

const courseModule: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = params(route);
    const c = course(ctx, String(p['course']));
    const kind = p['kind'];
    if (kind === 'grid') return [{ path: route.path, vars: {}, title: c.title, data: { key: null } }];
    if (kind === 'before' || kind === 'after') {
      const s = kind === 'before' ? c.stops[0] : c.stops[c.stops.length - 1];
      if (!s || s.n !== null) throw new Error(`jacobson course ${c.key}: no ${kind} part`);
      if (s.path !== route.path) throw new Error(`jacobson course ${c.key}: ${kind} path ${s.path} is not the route's ${route.path}`);
      return [{ path: route.path, vars: {}, title: s.title, crumb: ctx.b(s.short), data: { key: s.key } }];
    }
    if (kind === 'chapter') {
      const out: PageSpec[] = [];
      for (const s of c.stops) {
        if (s.n === null) continue;
        const path = route.path.replace(':n', String(s.n));
        if (path !== s.path) throw new Error(`jacobson course ${c.key}: chapter path ${path} is not ${s.path}`);
        out.push({ path, vars: { n: String(s.n) }, title: { en: `${s.title.en} · ${c.title.en}`, he: `${s.title.he} · ${c.title.he}` }, crumb: ctx.b(s.short), data: { key: s.key } });
      }
      return out;
    }
    throw new Error(`jacobson site:course: unknown kind ${String(kind)}`);
  },
  render(page, route, ctx) {
    const p = params(route);
    const c = course(ctx, String(p['course']));
    const key = (page.data as { key: string | null }).key;
    const gp = params(c.route);
    if (key === null) {
      const intro = bil(gp['intro']);
      const lessons = c.all.every((r) => r.lesson) ? ` <span class="ms-sep" aria-hidden="true">·</span> ${num(lessonCount(c.all))} ${t2('taped lessons', 'שיעורים מוקלטים')}` : '';
      return `${head(ctx, ctx.b(c.title), ctx.statsHtml(c.all) + lessons)}${intro ? `<p class="jc-intro">${ctx.b(intro)}</p>` : ''}${progressHtml(ctx, c)}${grid(ctx, c)}`;
    }
    const i = c.stops.findIndex((s) => s.key === key);
    const s = c.stops[i] as Stop;
    const prev = c.stops[i - 1] ?? null;
    const next = c.stops[i + 1] ?? null;
    const link = (x: Stop | null) => (x ? { href: ctx.base + x.path, label: ctx.b(x.short) } : null);
    // After the last class: the next stop, written out (acceptance: "next class" from chapter N opens N+1).
    const onward = next
      ? `<p class="jc-onward"><a class="jc-onward-a" href="${esc(ctx.base + next.path)}">${t2('Next:', 'הבא:')} ${ctx.b(next.title)} <span class="jc-onward-n">${ctx.statsHtml(next.rows)}</span> <span aria-hidden="true">→</span></a></p>`
      : `<p class="jc-onward jc-onward-end">${t2('This is the end of the course.', 'כאן מסתיים הקורס.')} <a href="${esc(ctx.base + c.route.path)}">${ctx.b(c.title)}</a></p>`;
    const strip = c.stops.filter((x) => x.n !== null).map((x) => ({ href: ctx.base + x.path, label: ctx.b(x.title), n: x.n as number, current: x.key === key }));
    const sibs = siblings(ctx, { label: 'Chapters', prev: link(prev), next: link(next), strip });
    const out: string[] = [];
    if (s.n !== null) {
      const o = othersHref(c, s.n);
      if (o) out.push(`<li><a href="${esc(o)}">${t2(`Other teachers on ${c.title.en}, ${s.title.en} (Tanya collection)`, `מגידי שיעור אחרים על ${c.title.he}, ${s.title.he} (אוסף התניא)`)}</a></li>`);
    }
    out.push(`<li><a href="${esc(ctx.base + c.route.path)}">${t2('Every chapter of the course', 'כל פרקי הקורס')}</a></li>`);
    let also = '';
    const a = gp['also'] as { title?: unknown; where?: unknown } | undefined;
    if (a && s.sid) {
      const rows: RecordingDetail[] = ctx.filter(ctx.rows, a.where).filter((r) => r.section.includes(s.sid as string));
      const ttl = bil(a.title);
      if (rows.length) also = `<section class="jc-also"><h2>${ttl ? ctx.b(ttl) : ''}</h2>${ctx.list(rows.sort((x, y) => (x.units[0]?.ord ?? 0) - (y.units[0]?.ord ?? 0) || x.o - y.o))}</section>`;
    }
    const sub = `${ctx.statsHtml(s.rows)} <span class="ms-sep" aria-hidden="true">·</span> <span class="jc-of">${ctx.b(c.title)}</span>`;
    return `${head(ctx, ctx.b(s.title), sub)}${progressHtml(ctx, c, { bar: false })}${stopList(ctx, s)}${onward}${sibs}${also}<nav class="ms-related jc-out" aria-label="Elsewhere"><ul>${out.join('')}</ul></nav>`;
  },
};
export default courseModule;
