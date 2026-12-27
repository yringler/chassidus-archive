/**
 * english `site:teacher` (/teachers/:speaker/) and `site:teachers` (/teachers/): the English
 * teachers, with what each one teaches in plain words (english.md, "29 teachers with what each
 * teaches").
 *
 * A teacher's page is the framework `course` over his classes, series by series. His Rambam and
 * daily-Tanya classes are not repeated here (thousands of rows, and the `rambam` and `yomi`
 * sites lay them out by chapter and by day); the page says how many there are and links there.
 * Every teacher in the selection gets a page, even when all his classes live elsewhere.
 * A teacher with over 400 classes here (the owner's rule, AGENTS.md "Pagination and counts")
 * gets an outline by sefer (the top-level work: Tanya, Hemshech 5666, Sefer HaMaamarim Melukat …),
 * each count opening a page of exactly those classes, series by series; classes of no sefer stay
 * on the teacher's page under series subheadings (framework/modules/outline.ts; a sefer page over
 * 400 rows is outlined again by part, then by series).
 * A teacher whose own site lists his classes (`own_site`) gets a page of his subjects there instead (ownsite.ts, owner
 * decision 2026-12-22). When most of a teacher's series hold one class, those classes are joined in one group.
 * params (site:teacher): own_site?: {<speaker id>: slug}; sites?: {<speaker id>: "/<slug>/"} (a link to his own site); outline? (levels after the sefer; default ["part", "series", "playlist"]).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import course from '../../../framework/modules/course/index';
import { isOutline, outlineHtml, outlineLevels, outlinePages, type Level, type OutlinePage } from '../../../framework/modules/outline';
import { apart, bySeries, bySpeaker, chunkGroups, group, pagePath, PAGE_SIZE, pageTitle, rebbeBlock, seriesTitle, sortInClass } from '../../../framework/modules/util';
import { ELSEWHERE, NOT_ELSEWHERE, teaches, withPagedWhy, type Link } from './lib';
import { ownDoors } from './ownsite';
import { unnamedRows } from './unnamed';

/** The teachers' page shows a teacher of this many classes openly, the others in two closed groups. */
const MAIN = 20;

interface TeacherData { id: number; cp: unknown; rows: RecordingDetail[]; all: RecordingDetail[]; top: boolean }
interface OwnData { own: string; id: number; all: RecordingDetail[] }
interface Stamp { id: number; all: RecordingDetail[] }

/** The sefer level: a row's top-level works (`work:tanya` for `work:tanya/likkutei_amarim` or a Tanya chapter). */
function seferLevel(ctx: SiteCtx): Level {
  const top = (sid: string) => `work:${sid.slice(sid.indexOf(':') + 1).split(/[/:]/)[0]}`;
  return {
    name: 'book',
    keys: (r) => [...new Set([...r.work, ...r.section].map(top))],
    label: (k) => ctx.subjectHtml(k),
    title: (k) => {
      const x = ctx.subject(k);
      return { he: x?.label_he ?? x?.label_en ?? k, en: x?.label_en ?? x?.label_he ?? k };
    },
    slug: (k) => k.slice(5).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
  };
}

function parts(ctx: SiteCtx, rows: RecordingDetail[]): { title: string; rows: RecordingDetail[] }[] {
  const all = bySeries(rows);
  const lone = all.filter(([, xs]) => xs.length === 1);
  const fold = lone.length >= 4 && lone.length * 2 > all.length;
  const joined = fold ? [{ title: ctx.b({ en: 'Single classes', he: 'שיעורים בודדים' }), rows: lone.flatMap(([, xs]) => xs) }] : [];
  return [...all.filter(([, xs]) => !fold || xs.length > 1).map(([sid, xs]) => {
    const s = sid ? ctx.model.series.get(sid) : undefined;
    const order = s ? new Map(s.r.map((o, i) => [o, i])) : null;
    const sorted = order ? [...xs].sort((a, b) => (order.get(a.o) ?? 1e9) - (order.get(b.o) ?? 1e9)) : sortInClass(xs);
    return { title: s ? seriesTitle(ctx, s) : ctx.t('other'), rows: sorted };
  }), ...joined];
}

/** Links to the sibling sites that hold the rest of a teacher's English classes. */
function elsewhere(ctx: SiteCtx, id: number, all: RecordingDetail[]): Link[] {
  const out: Link[] = [];
  const rb = ctx.filter(all, ELSEWHERE.rambam).length;
  if (rb) out.push({ href: `/rambam/teachers/${id}/`, label: { en: `${num(rb)} Rambam and Sefer HaMitzvos classes, chapter by chapter, on the Rambam site`, he: `${num(rb)} שיעורים ברמב״ם ובספר המצוות, באתר הרמב״ם` } });
  const dt = ctx.filter(all, ELSEWHERE.dailyTanya).length;
  if (dt) out.push({ href: '/yomi/tanya/', label: { en: `${num(dt)} daily Tanya classes, one for each day, on the daily-study site`, he: `${num(dt)} שיעורים בתניא היומי, באתר הלימוד היומי` } });
  if (all.some((r) => r.src === 'gurari')) out.push({ href: '/gurari/', label: { en: 'His own site, with his Yiddish classes too', he: 'האתר שלו, גם עם השיעורים ביידיש' } });
  const own = (ctx.routes.find((r) => r.module === 'site:teacher')?.params?.['sites'] as Record<string, string> | undefined)?.[id];
  if (own) out.push({ href: own, label: { en: 'His own site in this collection', he: 'האתר שלו באוסף' } });
  if (all.some((r) => r.src === 'baras')) out.push({ href: '/baras/', label: { en: 'His own site, class by class', he: 'האתר שלו' } });
  return out;
}

function teachesLine(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const t = teaches(ctx, rows);
  if (!t.length) return '';
  return `<span class="t-teaches"><span class="ui-en">Teaches: </span><span class="ui-he" lang="he" dir="rtl">מלמד: </span>${t.map((x) => ctx.b(x.label)).join(', ')}</span>`;
}

/** The page of a teacher whose classes are on his own site: his subjects there. */
function ownPage(ctx: SiteCtx, d: OwnData): string {
  const { html, rows } = ownDoors(ctx, d.own);
  const say = ctx.b({
    en: `He has a site of his own in this collection, and his classes are arranged there, ${num(rows.length)} recordings in all. Pick a subject to open it on his site. His classes also come up here under the time of year, the farbrengens and the topics.`,
    he: `יש לו אתר משלו באוסף, ושם השיעורים שלו מסודרים, ${num(rows.length)} הקלטות בסך הכול. בחרו נושא והוא ייפתח באתר שלו. השיעורים מופיעים גם כאן: לפי הזמן בשנה, בהתוועדויות ובנושאים.`,
  });
  return `${pageHead(ctx, ctx.speakerHtml(d.id), `${ctx.statsHtml(d.all)} ${ctx.b({ en: 'in English', he: 'באנגלית' })}`)}<p class="t-line">${teachesLine(ctx, d.all)}</p><p class="page-intro">${say}</p><p><a class="ms-btn" href="/${esc(d.own)}/">${ctx.b({ en: 'Open his site', he: 'לאתר שלו' })} <span class="ms-arr" aria-hidden="true">→</span></a></p>${html}`;
}

export const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) throw new Error('site:teacher needs :speaker in the route');
    const size = PAGE_SIZE;
    const out: PageSpec[] = [];
    const own = (route.params?.['own_site'] ?? {}) as Record<string, string>;
    for (const [id, all] of bySpeaker(ctx.rows)) {
      if (id === null) continue;
      if (own[id]) {
        const n = ctx.speakerPair(id);
        out.push({ path: route.path.replace(':speaker', String(id)), vars: { speaker: String(id) }, title: { en: n?.[1] ?? String(id), he: n?.[0] ?? String(id) }, data: { own: own[id], id, all } satisfies OwnData });
        continue;
      }
      const rows = ctx.filter(all, NOT_ELSEWHERE);
      const ps = parts(ctx, rows);
      const base = route.path.replace(':speaker', String(id));
      const name = ctx.speakerPair(id);
      const title = { en: name?.[1] ?? name?.[0] ?? String(id), he: name?.[0] ?? name?.[1] ?? String(id) };
      const vars = { speaker: String(id) };
      if (!rows.length) {
        const cp = { course: { title: ctx.speakerHtml(id), parts: [], all: rows }, chunks: [], paging: { base, page: 1, pages: 1 } };
        out.push({ path: base, vars, title, data: { id, cp, rows, all, top: true } satisfies TeacherData });
        continue;
      }
      out.push(...outlinePages(ctx, rows, {
        path: base,
        title,
        vars,
        levels: [seferLevel(ctx), ...outlineLevels(ctx, route.params ?? {}, ['part', 'series', 'playlist'])],
        stamp: { id, all } satisfies Stamp,
        leaf: (rs, at) => {
          const ps = parts(ctx, rs);
          const chunks = chunkGroups(ctx, ps.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), size);
          const head = at.label ? `${ctx.speakerHtml(id)} · ${at.label}` : ctx.speakerHtml(id);
          return chunks.map((c, i): PageSpec => {
            const cp = { course: { title: head, parts: ps, all: rs }, chunks: c, trail: at.trail, unsplit: at.unsplit === true, paging: { base: at.path, page: i + 1, pages: chunks.length, labels: chunks.map((k) => k[0]?.group.title ?? '') } };
            return { path: pagePath(at.path, i + 1), vars, title: pageTitle(at.title, i + 1), data: { id, cp, rows: rs, all, top: at.trail.length === 0 && i === 0 } satisfies TeacherData };
          });
        },
      }));
    }
    return out;
  },
  render(page, route, ctx) {
    if ((page.data as OwnData).own) return ownPage(ctx, page.data as OwnData);
    if (isOutline(page.data)) {
      // The outline of a long list: the teacher's head, what he teaches, the links elsewhere,
      // then the sefarim (parts, series) with counts.
      const o = page.data as OutlinePage & Stamp;
      const root = o.at.trail.length === 0 && o.paging.page === 1;
      const links = root ? elsewhere(ctx, o.id, o.all) : [];
      const away = links.length ? `<aside class="t-elsewhere"><h2><span class="ui-en">Also by this teacher</span><span class="ui-he" lang="he" dir="rtl">עוד ממנו</span></h2><ul>${links.map((l) => `<li><a href="${esc(l.href)}">${ctx.b(l.label)} <span aria-hidden="true">→</span></a></li>`).join('')}</ul></aside>` : '';
      const head = o.at.label ? `${ctx.speakerHtml(o.id)} · ${o.at.label}` : ctx.speakerHtml(o.id);
      return `${pageHead(ctx, head, ctx.statsHtml(o.rows))}<p class="t-line">${teachesLine(ctx, root ? o.all : o.rows)}</p>${away}${outlineHtml(ctx, o)}`;
    }
    const d = page.data as TeacherData;
    const links = elsewhere(ctx, d.id, d.all);
    const away = links.length
      ? `<aside class="t-elsewhere"><h2><span class="ui-en">Also by this teacher</span><span class="ui-he" lang="he" dir="rtl">עוד ממנו</span></h2><ul>${links.map((l) => `<li><a href="${esc(l.href)}">${ctx.b(l.label)} <span aria-hidden="true">→</span></a></li>`).join('')}</ul></aside>`
      : '';
    const line = `<p class="t-line">${teachesLine(ctx, d.all)}</p>`;
    if (!d.rows.length) {
      return `${pageHead(ctx, ctx.speakerHtml(d.id), ctx.statsHtml(d.all))}${line}<p class="t-note"><span class="ui-en">All of this teacher's English classes are laid out on a sister site, by chapter or by day:</span><span class="ui-he" lang="he" dir="rtl">כל השיעורים שלו באנגלית מסודרים באתר אחר, לפי פרק או לפי יום:</span></p>${away}`;
    }
    const inner = course.render({ ...page, data: d.cp }, { ...route, module: 'course', params: {} }, ctx);
    const at = inner.indexOf('</header>');
    const top = line + (d.top ? away : '');
    return at < 0 ? top + inner : inner.slice(0, at + 9) + top + inner.slice(at + 9);
  },
};

export const teachers: ModuleDef = {
  name: 'site:teachers',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Teachers', he: 'מגידי שיעור' } }];
  },
  render(page, _route, ctx) {
    const cards = (list: [number | null, RecordingDetail[]][]) => `<ul class="ms-people t-grid">${list.map(([id, rs]) => {
      const href = `${ctx.base}/teachers/${id}/`;
      const h = hours(rs.reduce((a, r) => a + (r.duration_s ?? 0), 0));
      const meta = `<span class="ms-person-meta"><span class="ms-n">${num(rs.length)}</span> ${ctx.t('recordings')}${h > 0 ? ` · ${num(h)} ${ctx.t('hours')}` : ''}</span>`;
      return `<li class="ms-person"><a href="${esc(href)}"><span class="ms-person-n">${ctx.speakerHtml(id)}</span>${meta}${teachesLine(ctx, rs)}</a></li>`;
    }).join('')}</ul>`;
    const { rebbe, teachers } = apart(ctx.rows);
    const all = teachers.filter(([id]) => id !== null);
    const his = rebbeBlock(ctx, rebbe, (id) => `${ctx.base}/teachers/${id}/`);
    const some = all.filter(([, rs]) => rs.length < MAIN && rs.length >= 4);
    const few = all.filter(([, rs]) => rs.length < 4);
    const none = unnamedRows(ctx);
    const noneHref = ctx.href('site:unnamed');
    const items = cards(all.filter(([, rs]) => rs.length >= MAIN))
      + group(ctx.b({ en: `Teachers with 4 to ${MAIN - 1} classes`, he: `מגידי שיעור עם 4 עד ${MAIN - 1} שיעורים` }), cards(some), { open: false, count: some.length, id: 'some' })
      + group(ctx.b({ en: 'Teachers with one to three classes', he: 'מגידי שיעור עם שיעור אחד עד שלושה' }), cards(few), { open: false, count: few.length, id: 'few' })
      + (none.length && noneHref ? `<p><a href="${esc(noneHref)}">${ctx.b({ en: 'Classes whose teacher is not named', he: 'שיעורים ששם מגיד השיעור לא צוין' })} <span class="ms-n">${num(none.length)}</span> <span class="ms-arr" aria-hidden="true">→</span></a></p>` : '');
    const intro = `<p class="page-intro"><span class="ui-en">Every teacher here teaches in English. Pick a name to see all of his classes, series by series.</span><span class="ui-he" lang="he" dir="rtl">כל מגידי השיעור כאן מלמדים באנגלית. בחרו שם כדי לראות את כל השיעורים שלו, סדרה אחר סדרה.</span></p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows, true))}${his}${intro}${items}`;
  },
};

const inner = teacher.render.bind(teacher);
teacher.render = (page, route, ctx) => withPagedWhy(inner(page, route, ctx), page.path);
export default teacher;
