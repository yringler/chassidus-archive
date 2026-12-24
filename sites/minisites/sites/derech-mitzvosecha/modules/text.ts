/**
 * `site:text` for derech-mitzvosecha: the printed text of a mitzvah, or of one chapter or maamar where the sefer is cut in
 * them, to follow while a class plays (framework/modules/follow-text.ts). Its place, title and part are the data's
 * (`FollowChapter`); one that no class reads from has no page. Prev / next walk the printed order.
 * path: /text/:part/ and /text/:part/:n/ ; params: { book }
 */
import type { FollowChapter } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { need } from '../../../framework/modules/util';
import { FOLLOW } from '../../../framework/shared/follow';

const title = (c: FollowChapter): string => c.title_he ?? c.sec;
const he = (s: string): string => `<span lang="he" dir="rtl">${esc(s)}</span>`;

/** The page with all the classes on this mitzvah, when it has one. */
function classesHref(ctx: SiteCtx, c: FollowChapter): string | null {
  for (const sid of c.sids) if (ctx.rows.some((r) => r.section.includes(sid) || r.piece_sid === sid)) return ctx.href('site:section', () => true, { n: ctx.sectionKey(sid) });
  return null;
}

const text: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, need(route.params ?? {}, 'book', 'site:text')).flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const t = (k: 0 | 1): string => `${title(c)} · ${FOLLOW.text[k]}`;
      return [{ path: c.page.slice(ctx.base.length), vars, title: { en: t(0), he: t(1) }, crumb: he(title(c)), data: c.sec, long: 'text' as const }];
    });
  },
  render(page, route, ctx) {
    const all = openTexts(ctx, need(route.params ?? {}, 'book', 'site:text'));
    const i = all.findIndex((x) => x.sec === page.data);
    const c = all[i] as (typeof all)[number];
    const nav = (x: (typeof all)[number] | undefined) => (x ? { href: x.page, label: he(title(x)) } : null);
    const classes = classesHref(ctx, c);
    const link = classes ? `<p class="ms-today-link"><a href="${esc(classes)}">${bi('All classes on this mitzvah', 'כל השיעורים על המצוה')} →</a></p>` : '';
    return `${pageHead(ctx, he(title(c)), `${bi(c.part?.en, c.part?.he)} · ${word('text')}`)}${link}${followBox(ctx, c, (x) => [title(x), title(x)])}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default text;
