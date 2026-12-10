/**
 * english `site:start`: a "start here" path (english.md, "Start-here paths") at /start/:path/.
 * The paths are hand-picked, ordered recording lists in start-here.json (draft, for owner
 * review). The page is the framework `course` (progress bar, numbered parts, Play all in order)
 * with a plain-English introduction above it and "where next" links below.
 */
import { esc, type ModuleDef, type PageSpec } from '../../../build/context';
import course from '../../../framework/modules/course/index';
import { chunkGroups, pagePath, pageSize, pageTitle } from '../../../framework/modules/util';
import { moreLinks, pathRows, startPaths, type StartPath } from './lib';

interface StartData { path: StartPath; cp: unknown }

const start: ModuleDef = {
  name: 'site:start',
  pages(route, ctx) {
    if (!route.path.includes(':path')) throw new Error('site:start needs :path in the route');
    const size = pageSize(route.params ?? {});
    const out: PageSpec[] = [];
    for (const p of startPaths()) {
      const parts = pathRows(ctx, p).map((x) => ({ title: ctx.b(x.title), rows: x.rows }));
      const all = parts.flatMap((x) => x.rows);
      const base = route.path.replace(':path', p.slug);
      const chunks = chunkGroups(ctx, parts.map((x, n) => ({ group: { title: x.title, n }, rows: x.rows })), size);
      chunks.forEach((c, i) => {
        const cp = { course: { title: ctx.b(p.title), parts, all }, chunks: c, paging: { base, page: i + 1, pages: chunks.length, labels: chunks.map((k) => k[0]?.group.title ?? '') } };
        out.push({ path: pagePath(base, i + 1), vars: { path: p.slug }, title: pageTitle(p.title, i + 1), data: { path: p, cp } satisfies StartData });
      });
    }
    return out;
  },
  render(page, route, ctx) {
    const { path: p, cp } = page.data as StartData;
    const inner = course.render({ ...page, data: cp }, { ...route, module: 'course', params: {} }, ctx);
    const intro = `<div class="start-intro"><p class="start-kicker"><span class="ui-en">Start here</span><span class="ui-he" lang="he" dir="rtl">מתחילים כאן</span> · ${ctx.b(p.teacher)}</p><p class="start-blurb">${ctx.b(p.blurb)}</p><p class="start-pace">${ctx.b(p.pace)}</p><p class="start-how"><span class="ui-en">Press <strong>Play all</strong> and the classes play one after another, in this order. The bar fills as you listen, and this browser remembers where you stopped.</span><span class="ui-he" lang="he" dir="rtl">לחצו <strong>נגן הכל</strong> והשיעורים יתנגנו זה אחר זה, בסדר הזה. הפס מתמלא ככל שאתם שומעים, והדפדפן זוכר איפה עצרתם.</span></p></div>`;
    // The course heading first, then the introduction, then the list.
    const at = inner.indexOf('</header>');
    const body = at < 0 ? intro + inner : inner.slice(0, at + 9) + intro + inner.slice(at + 9);
    const others = startPaths().filter((x) => x.slug !== p.slug).map((x) => ({ href: `${ctx.base}/start/${x.slug}/`, label: x.title }));
    const other = `<nav class="start-other" aria-label="other paths"><h2><span class="ui-en">Other ways to start</span><span class="ui-he" lang="he" dir="rtl">דרכים אחרות להתחיל</span></h2><ul>${others.map((o) => `<li><a class="path-chip" href="${esc(o.href)}">${ctx.b(o.label)}</a></li>`).join('')}</ul></nav>`;
    return `<div class="start-page">${body}${moreLinks(ctx, p.next, { en: 'Where next', he: 'ומה הלאה' })}${other}</div>`;
  },
};
export default start;
