/**
 * `site:passes`: the teacher page of a teacher who taught the whole sefer once a year (tanya.md "Replan 2026-12",
 * decision 4; today only R' Chaim Shalom Deitch). His rows are organized part → pass, not part → series: a
 * chasidut.net "series" is one chapter, so the framework's part → series outline would repeat the table of contents.
 *
 *   /teachers/<id>/                     a grid: pass years (rows) × the five parts (columns), each count linking the
 *                                       pass page; a last row of classes in no pass; classes on no part listed below
 *   /teachers/<id>/<part>/              the part: one entry per pass (count, chapters reached, "whole part"), and
 *                                       the classes in no pass
 *   /teachers/<id>/<part>/<year>/       one pass: its classes in `pass.pos` order, grouped by chapter (a framework
 *                                       `course` page, so it has the progress bar and the part's coverage ticks)
 *   /teachers/<id>/<part>/no-pass/      the part's classes with no pass, by series
 *
 * Fields: `speaker_id`, `work` / `section` (the part, the chapter), `pass.year` / `pass.key` / `pass.pos`, `series_id`.
 * A row's part is a `params.parts` work it carries in `work` or under which it has a `section`; its year is
 * `pass.year` (a pass key naming another part is kept under the row's own part). "Whole part": the pass has a row on
 * every numbered section of the part (the same ticks as the coverage bar). No title is read.
 *
 * The site's `course` route (`/teachers/:speaker/`) leaves these speakers out with its `where`; the framework's
 * links to `/teachers/<id>/` (home strip, teachers page) land here. The module fails the build when a listed
 * speaker's rows do not mostly carry `pass`.
 *
 * params: speaker: number; parts: [{work, slug}]; cycle?: "/other-site/…/" (his own site's yearly cycle)
 */
import type { Bilingual, RecordingDetail, Subject } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type RouteConfig, type SiteCtx } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { bySeries, chunkGroups, hebYear, LIST_MAX, numericTail, pagePath, PAGE_SIZE, pageTitle, rowsUnder, seriesTitle, sortInClass } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

interface Part { work: string; slug: string }
interface P { speaker: number; parts: Part[]; cycle?: string }
type Kind = { kind: 'top' } | { kind: 'part'; part: string };

const bil = (en: string, he: string) => `<span class="ui-en">${esc(en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(he)}</span>`;
const yearHtml = (y: number) => `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>`;

function params(route: { params?: Record<string, unknown> }): P {
  const p = (route.params ?? {}) as Partial<P>;
  if (typeof p.speaker !== 'number' || !Array.isArray(p.parts) || !p.parts.length) throw new Error('site:passes: params.speaker and params.parts are required');
  return p as P;
}

const inPart = (r: RecordingDetail, w: string) => r.work.includes(w) || r.section.some((s) => s.startsWith(`sec:${w.slice(5)}:`));

interface Model {
  all: RecordingDetail[];
  /** part slug → year → rows (pass order) */
  passes: Map<string, Map<number, RecordingDetail[]>>;
  /** part slug → rows in no pass */
  none: Map<string, RecordingDetail[]>;
  /** rows on no part */
  loose: RecordingDetail[];
}

function model(ctx: SiteCtx, p: P): Model {
  return ctx.cache(`passes:${p.speaker}`, () => {
    const all = ctx.rows.filter((r) => r.speaker_id === p.speaker);
    const withPass = all.filter((r) => r.pass).length;
    if (withPass * 2 < all.length) throw new Error(`site:passes: speaker ${p.speaker} has ${withPass} of ${all.length} rows with a pass; give him the course route`);
    const passes = new Map<string, Map<number, RecordingDetail[]>>();
    const none = new Map<string, RecordingDetail[]>();
    const loose: RecordingDetail[] = [];
    for (const r of all) {
      const part = p.parts.find((x) => inPart(r, x.work));
      if (!part) {
        loose.push(r);
        continue;
      }
      if (!r.pass) {
        none.set(part.slug, [...(none.get(part.slug) ?? []), r]);
        continue;
      }
      const m = passes.get(part.slug) ?? new Map<number, RecordingDetail[]>();
      m.set(r.pass.year, [...(m.get(r.pass.year) ?? []), r]);
      passes.set(part.slug, m);
    }
    for (const m of passes.values()) {
      for (const [y, rs] of m) m.set(y, [...rs].sort((a, b) => (a.pass?.key ?? '').localeCompare(b.pass?.key ?? '') || (a.pass?.pos ?? 0) - (b.pass?.pos ?? 0) || a.o - b.o));
    }
    return { all, passes, none, loose };
  });
}

/** The part's numbered sections (the coverage ticks), and how many of them `rows` reach. */
function reach(ctx: SiteCtx, work: string, rows: RecordingDetail[]): { have: number; of: number } {
  const w = ctx.subject(work);
  const kids = w ? (ctx.model.children.get(w.i) ?? []).filter((k) => numericTail(k.sid) !== null) : [];
  return { have: kids.filter((k) => rowsUnder(ctx, rows, k.sid).length > 0).length, of: kids.length };
}

/** The row's chapter under the part: its first section there (null: none). */
function chapterOf(r: RecordingDetail, work: string): string | null {
  const pre = `sec:${work.slice(5)}:`;
  return r.section.find((s) => s.startsWith(pre)) ?? null;
}

const yearsOf = (m: Model): number[] => [...new Set([...m.passes.values()].flatMap((x) => [...x.keys()]))].sort((a, b) => a - b);

function courseRoute(route: RouteConfig, work: string): RouteConfig {
  return { ...route, module: 'course', params: { coverage: work } } as RouteConfig;
}

/** Framework course pages (CoursePage data) for an ordered list of parts: 200 a page, at most two. */
function coursePages(ctx: SiteCtx, path: string, title: Bilingual, titleHtml: string, crumb: string, parts: { title: string | null; rows: RecordingDetail[] }[], extra: Record<string, unknown>): PageSpec[] {
  const all = parts.flatMap((x) => x.rows);
  const pages = chunkGroups(ctx, parts.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), PAGE_SIZE);
  if (all.length > LIST_MAX) throw new Error(`site:passes: ${path} has ${all.length} rows, past two pages`);
  const multi = parts.filter((x) => x.rows.length).length > 1;
  const labels = pages.map((c) => (multi && c[0]?.group.title ? c[0].group.title : ''));
  const pageIds = pages.map((chunks) => chunks.flatMap((c) => c.rows.map((r) => r.id)));
  return pages.map((chunks, i) => ({
    path: pagePath(path, i + 1),
    vars: {},
    title: pageTitle(title, i + 1),
    crumb,
    data: { ...extra, course: { title: titleHtml, parts, all }, chunks, paging: { base: path, page: i + 1, pages: pages.length, labels }, pageIds, trail: [], unsplit: false },
  }));
}

const passes: ModuleDef = {
  name: 'site:passes',
  pages(route, ctx) {
    const p = params(route);
    const m = model(ctx, p);
    const sp = ctx.speakerPair(p.speaker);
    const name: Bilingual = { he: sp?.[0] ?? sp?.[1] ?? String(p.speaker), en: sp?.[1] ?? sp?.[0] ?? String(p.speaker) };
    const out: PageSpec[] = [{ path: route.path, vars: {}, title: name, data: { kind: 'top' } satisfies Kind }];
    for (const part of p.parts) {
      const s = ctx.subject(part.work) as Subject;
      const pl: Bilingual = { he: s.label_he ?? part.slug, en: s.label_en ?? s.label_he ?? part.slug };
      const base = `${route.path}${part.slug}/`;
      const ys = m.passes.get(part.slug);
      const none = m.none.get(part.slug) ?? [];
      if (!ys?.size && !none.length) continue;
      out.push({ path: base, vars: {}, title: { he: `${name.he} · ${pl.he}`, en: `${name.en} · ${pl.en}` }, crumb: ctx.subjectHtml(part.work), data: { kind: 'part', part: part.slug } satisfies Kind });
      for (const [y, rs] of [...(ys ?? [])].sort((a, b) => a[0] - b[0])) {
        // Chapters in the order the pass reaches them; rows on no chapter last.
        const by = new Map<string, RecordingDetail[]>();
        for (const r of rs) {
          const k = chapterOf(r, part.work) ?? '';
          by.set(k, [...(by.get(k) ?? []), r]);
        }
        const parts = [...by].sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0)).map(([k, xs]) => ({ title: k ? ctx.subjectHtml(k) : bil('No chapter', 'בלי פרק'), rows: xs }));
        const t: Bilingual = { en: `${name.en} · ${pl.en} · ${y}`, he: `${name.he} · ${pl.he} · ${hebYear(y)}` };
        out.push(...coursePages(ctx, `${base}${y}/`, t, `${ctx.speakerHtml(p.speaker)} · ${ctx.subjectHtml(part.work)} · ${yearHtml(y)}`, yearHtml(y), parts, { pass: { part: part.slug, year: y } }));
      }
      if (none.length) {
        const parts = bySeries(none, ctx).map(([id, xs]) => {
          const ser = id ? ctx.model.series.get(id) : undefined;
          return { title: ser ? seriesTitle(ctx, ser) : ctx.t('other'), rows: sortInClass(xs) };
        });
        const t: Bilingual = { en: `${name.en} · ${pl.en} · not in a pass`, he: `${name.he} · ${pl.he} · מחוץ למחזור` };
        out.push(...coursePages(ctx, `${base}no-pass/`, t, `${ctx.speakerHtml(p.speaker)} · ${ctx.subjectHtml(part.work)} · ${bil('not in a pass', 'מחוץ למחזור')}`, bil('Not in a pass', 'מחוץ למחזור'), parts, { pass: { part: part.slug, year: null } }));
      }
    }
    return out;
  },
  render(page, route, ctx) {
    const p = params(route);
    const m = model(ctx, p);
    const d = page.data as Kind | { pass: { part: string; year: number | null } };
    if ('pass' in d) {
      const part = p.parts.find((x) => x.slug === d.pass.part) as Part;
      const up = `<p class="ms-note"><a href="${esc(`${ctx.base}${route.path}${part.slug}/`)}">${bil('Every pass through this part', 'כל המחזורים על החלק')}</a> · <a href="${esc(ctx.base + route.path)}">${bil('All parts, every year', 'כל החלקים, כל השנים')}</a></p>`;
      const pg = (page.data as { paging: { page: number; pages: number }; course: { all: RecordingDetail[] } });
      const why = pg.paging.pages > 1 && pg.paging.page === 1
        ? `<p class="ms-note" data-paged-why>${bil(`${pg.course.all.length} classes, 200 a page, by series: a series that crosses the page break is marked (continued).`, `${pg.course.all.length} שיעורים, 200 בעמוד, לפי סדרה: סדרה שעוברת לעמוד הבא מסומנת (המשך).`)}</p>`
        : '';
      const html = course.render(page, courseRoute(route, part.work), ctx);
      const at = html.indexOf('</header>');
      return at < 0 ? up + why + html : html.slice(0, at + 9) + up + why + html.slice(at + 9);
    }
    const partHref = (part: Part) => `${ctx.base}${route.path}${part.slug}/`;
    const passHref = (part: Part, y: number | null) => `${partHref(part)}${y === null ? 'no-pass' : y}/`;
    if (d.kind === 'part') {
      const part = p.parts.find((x) => x.slug === d.part) as Part;
      const ys = m.passes.get(part.slug) ?? new Map<number, RecordingDetail[]>();
      const none = m.none.get(part.slug) ?? [];
      const all = [...[...ys.values()].flat(), ...none];
      const items = [...ys].sort((a, b) => a[0] - b[0]).map(([y, rs]) => {
        const c = reach(ctx, part.work, rs);
        const whole = c.of > 0 && c.have === c.of ? ` <span class="ms-badge">${bil('whole part', 'החלק כולו')}</span>` : '';
        const cov = c.of ? ` <span class="ms-q">${bil(`${c.have} / ${c.of} chapters`, `${c.have} / ${c.of} פרקים`)}</span>` : '';
        return `<li><a href="${esc(passHref(part, y))}"><span class="ms-idx-t">${yearHtml(y)}</span> <span class="ms-n">${num(rs.length)}</span></a>${cov}${whole}</li>`;
      }).join('');
      const noneLi = none.length ? `<li><a href="${esc(passHref(part, null))}"><span class="ms-idx-t">${bil('Not in a pass', 'מחוץ למחזור')}</span> <span class="ms-n">${num(none.length)}</span></a></li>` : '';
      const note = `<p class="ms-note">${bil('A pass is one run through the part in one year, in the order he taught it (from the order of the chapters by class day on his site). Each year opens its classes in that order; the chapters it reached are counted against the part.', 'מחזור הוא לימוד אחד של החלק בשנה אחת, לפי סדר הלימוד. כל שנה פותחת את שיעוריה לפי הסדר; הפרקים שהגיע אליהם נספרים מול החלק.')}</p>`;
      const ix = p.parts.indexOf(part);
      const sib = (q: Part | undefined) => (q && ((m.passes.get(q.slug)?.size ?? 0) || (m.none.get(q.slug)?.length ?? 0)) ? `<a href="${esc(partHref(q))}">${ctx.subjectHtml(q.work)}</a>` : '');
      const sibs = [sib(p.parts[ix - 1]), sib(p.parts[ix + 1])].filter(Boolean).join(' · ');
      const head = pageHead(ctx, `${ctx.speakerHtml(p.speaker)} · ${ctx.subjectHtml(part.work)}`, ctx.statsHtml(all, true));
      return `${head}<p class="ms-note"><a href="${esc(ctx.base + route.path)}">${bil('All parts, every year', 'כל החלקים, כל השנים')}</a></p>${note}<section class="ms-outline"><h2>${bil('By yearly pass', 'לפי מחזור שנתי')}</h2><ul class="ms-index ms-outline-list tn-passes" data-level="pass">${items}${noneLi}</ul></section>${sibs ? `<nav class="ms-sibs tn-sibs">${sibs}</nav>` : ''}`;
    }
    // The grid.
    const ys = yearsOf(m);
    const used = p.parts.filter((x) => (m.passes.get(x.slug)?.size ?? 0) || (m.none.get(x.slug)?.length ?? 0));
    const head = `<tr><th scope="col">${bil('Pass', 'מחזור')}</th>${used.map((x) => {
      const n = [...(m.passes.get(x.slug)?.values() ?? [])].flat().length + (m.none.get(x.slug)?.length ?? 0);
      return `<th scope="col"><a href="${esc(partHref(x))}">${ctx.subjectHtml(x.work)}</a> <span class="ms-n">${num(n)}</span></th>`;
    }).join('')}</tr>`;
    const body = ys.map((y) => `<tr><th scope="row">${yearHtml(y)}</th>${used.map((x) => {
      const rs = m.passes.get(x.slug)?.get(y) ?? [];
      if (!rs.length) return '<td class="tn-none"><span aria-label="0">·</span></td>';
      const c = reach(ctx, x.work, rs);
      const whole = c.of > 0 && c.have === c.of;
      return `<td class="${whole ? 'tn-whole' : 'tn-some'}"><a href="${esc(passHref(x, y))}">${num(rs.length)}</a>${whole ? ` <span class="tn-mark" title="whole part">✓</span>` : ''}</td>`;
    }).join('')}</tr>`).join('');
    const noneRow = used.some((x) => m.none.get(x.slug)?.length)
      ? `<tr class="tn-nopass"><th scope="row">${bil('Not in a pass', 'מחוץ למחזור')}</th>${used.map((x) => {
        const rs = m.none.get(x.slug) ?? [];
        return rs.length ? `<td><a href="${esc(passHref(x, null))}">${num(rs.length)}</a></td>` : '<td class="tn-none"><span aria-label="0">·</span></td>';
      }).join('')}</tr>`
      : '';
    const grid = `<div class="tn-gridwrap"><table class="ms-who tn-grid"><thead>${head}</thead><tbody>${body}${noneRow}</tbody></table></div>`;
    const cycle = p.cycle ? ` <a href="${esc(p.cycle)}">${bil('His yearly cycle on his own site', 'המחזור השנתי באתר שלו')} →</a>` : '';
    const lede = `<p class="ms-note">${bil('He taught the whole Tanya once a year. A number is his classes on that part in that year\'s pass, and opens them in the order he taught them; ✓ marks a pass that reaches every chapter of the part. The column heads open each part\'s passes.', 'הוא לימד את כל התניא פעם בשנה. כל מספר הוא שיעוריו על החלק במחזור של אותה שנה, ונפתח לפי סדר הלימוד; ✓ מסמן מחזור שהגיע לכל פרקי החלק. כותרות העמודות פותחות את המחזורים של כל חלק.')}${cycle}</p>`;
    const loose = m.loose.length ? `<section class="ms-outline"><h2>${bil('On Tanya, no part named', 'על התניא, בלי חלק')} <span class="ms-n">${num(m.loose.length)}</span></h2>${ctx.list(sortInClass(m.loose))}</section>` : '';
    return `${pageHead(ctx, ctx.speakerHtml(p.speaker), ctx.statsHtml(m.all, true))}${lede}${grid}${loose}`;
  },
};
export default passes;
