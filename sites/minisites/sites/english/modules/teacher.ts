/**
 * english `site:teacher` (/teachers/:speaker/) and `site:teachers` (/teachers/): the English
 * teachers, with what each one teaches in plain words (english.md, "29 teachers with what each
 * teaches").
 *
 * A teacher's page is the framework `course` over his classes, series by series. His Rambam and
 * daily-Tanya classes are not repeated here (thousands of rows, and the `rambam` and `yomi`
 * sites lay them out by chapter and by day); the page says how many there are and links there.
 * Every teacher in the selection gets a page, even when all his classes live elsewhere.
 * params (site:teacher): page_size?
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import course from '../../../framework/modules/course/index';
import { bySeries, bySpeaker, chunkGroups, pagePath, pageSize, pageTitle, seriesTitle, sortInClass } from '../../../framework/modules/util';
import { ELSEWHERE, NOT_ELSEWHERE, teaches, type Link } from './lib';

interface TeacherData { id: number; cp: unknown; rows: RecordingDetail[]; all: RecordingDetail[] }

function parts(ctx: SiteCtx, rows: RecordingDetail[]): { title: string; rows: RecordingDetail[] }[] {
  return bySeries(rows).map(([sid, xs]) => {
    const s = sid ? ctx.model.series.get(sid) : undefined;
    const order = s ? new Map(s.r.map((o, i) => [o, i])) : null;
    const sorted = order ? [...xs].sort((a, b) => (order.get(a.o) ?? 1e9) - (order.get(b.o) ?? 1e9)) : sortInClass(xs);
    return { title: s ? seriesTitle(ctx, s) : ctx.t('other'), rows: sorted };
  });
}

/** Links to the sibling sites that hold the rest of a teacher's English classes. */
function elsewhere(ctx: SiteCtx, id: number, all: RecordingDetail[]): Link[] {
  const out: Link[] = [];
  const rb = ctx.filter(all, ELSEWHERE.rambam).length;
  if (rb) out.push({ href: `/rambam/teachers/${id}/`, label: { en: `${num(rb)} Rambam and Sefer HaMitzvos classes, chapter by chapter, on the Rambam site`, he: `${num(rb)} שיעורים ברמב״ם ובספר המצוות, באתר הרמב״ם` } });
  const dt = ctx.filter(all, ELSEWHERE.dailyTanya).length;
  if (dt) out.push({ href: '/yomi/tanya/', label: { en: `${num(dt)} daily Tanya classes, one for each day, on the daily-study site`, he: `${num(dt)} שיעורים בתניא היומי, באתר הלימוד היומי` } });
  if (all.some((r) => r.src === 'gurari')) out.push({ href: '/gurari/', label: { en: 'His own site, with his Yiddish classes too', he: 'האתר שלו, גם עם השיעורים ביידיש' } });
  if (all.some((r) => r.src === 'baras')) out.push({ href: '/baras/', label: { en: 'His own site, class by class', he: 'האתר שלו' } });
  return out;
}

function teachesLine(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const t = teaches(ctx, rows);
  if (!t.length) return '';
  return `<span class="t-teaches"><span class="ui-en">Teaches: </span><span class="ui-he" lang="he" dir="rtl">מלמד: </span>${t.map((x) => ctx.b(x.label)).join(', ')}</span>`;
}

export const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    if (!route.path.includes(':speaker')) throw new Error('site:teacher needs :speaker in the route');
    const size = pageSize(route.params ?? {});
    const out: PageSpec[] = [];
    for (const [id, all] of bySpeaker(ctx.rows)) {
      if (id === null) continue;
      const rows = ctx.filter(all, NOT_ELSEWHERE);
      const ps = parts(ctx, rows);
      const base = route.path.replace(':speaker', String(id));
      const name = ctx.speakerPair(id);
      const title = { en: name?.[1] ?? name?.[0] ?? String(id), he: name?.[0] ?? name?.[1] ?? String(id) };
      const chunks = rows.length ? chunkGroups(ctx, ps.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), size) : [[]];
      chunks.forEach((c, i) => {
        const cp = { course: { title: ctx.speakerHtml(id), parts: ps, all: rows }, chunks: c, paging: { base, page: i + 1, pages: chunks.length, labels: chunks.map((k) => k[0]?.group.title ?? '') } };
        out.push({ path: pagePath(base, i + 1), vars: { speaker: String(id) }, title: pageTitle(title, i + 1), data: { id, cp, rows, all } satisfies TeacherData });
      });
    }
    return out;
  },
  render(page, route, ctx) {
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
    const top = line + (page.path.includes('/page/') ? '' : away);
    return at < 0 ? top + inner : inner.slice(0, at + 9) + top + inner.slice(at + 9);
  },
};

export const teachers: ModuleDef = {
  name: 'site:teachers',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Teachers', he: 'מגידי שיעור' } }];
  },
  render(page, _route, ctx) {
    const items = bySpeaker(ctx.rows).filter(([id]) => id !== null).map(([id, rs]) => {
      const href = `${ctx.base}/teachers/${id}/`;
      const h = hours(rs.reduce((a, r) => a + (r.duration_s ?? 0), 0));
      const meta = `<span class="ms-person-meta"><span class="ms-n">${num(rs.length)}</span> ${ctx.t('recordings')}${h > 0 ? ` · ${num(h)} ${ctx.t('hours')}` : ''}</span>`;
      return `<li class="ms-person"><a href="${esc(href)}"><span class="ms-person-n">${ctx.speakerHtml(id)}</span>${meta}${teachesLine(ctx, rs)}</a></li>`;
    });
    const intro = `<p class="page-intro"><span class="ui-en">Every teacher here teaches in English. Pick a name to see all of his classes, series by series.</span><span class="ui-he" lang="he" dir="rtl">כל מגידי השיעור כאן מלמדים באנגלית. בחרו שם כדי לראות את כל השיעורים שלו, סדרה אחר סדרה.</span></p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows, true))}${intro}<ul class="ms-people t-grid">${items.join('')}</ul>`;
  },
};

export default teacher;
