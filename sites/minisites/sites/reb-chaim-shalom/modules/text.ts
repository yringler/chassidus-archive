/**
 * `site:text` for reb-chaim-shalom: a chapter of Tehillim with Rashi, `/tehillim/sefer-1/23/text/`, to follow while a class
 * plays (framework/modules/follow-text.ts). It has every class that reads from the chapter, other teachers' too: no other
 * collection has these pages. Its place is the data's (`FollowChapter`); a chapter that no class reads from has no page.
 */
import type { FollowChapter } from '@tlt/data/types';
import { bi, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { FOLLOW } from '../../../framework/shared/follow';
import { home, linkLine, sibs } from './rcs';

export const BOOK = 'tehillim';

/** [en, he], from the chapter's own subject. */
export function name(ctx: SiteCtx, c: FollowChapter): [string, string] {
  const s = ctx.subject(c.sids[0] ?? '');
  const [en, he] = [s?.label_en ?? c.title_he ?? c.sec, s?.label_he ?? c.title_he ?? c.sec];
  return [`Tehillim, ${en}`, `תהילים ${he}`];
}

const text: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, BOOK).flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const [en, he] = name(ctx, c);
      return [{
        path: c.page.slice(ctx.base.length), vars, title: { en: `${en} · ${FOLLOW.text[0]}`, he: `${he} · ${FOLLOW.text[1]}` }, data: c.sec, long: 'text' as const,
        trail: [home(ctx), { href: `${ctx.base}/tehillim/`, label: bi('Tehillim', 'תהילים') }, { href: `${ctx.base}/tehillim/text/`, label: word('text') }], crumb: bi(en, he),
      }];
    });
  },
  render(page, _route, ctx) {
    const all = openTexts(ctx, BOOK);
    const i = all.findIndex((x) => x.sec === page.data);
    const c = all[i] as (typeof all)[number];
    const nav = (x: (typeof all)[number] | undefined) => (x ? { href: x.page, label: bi(...name(ctx, x)) } : null);
    // The chapter's own page is only there when he taught it.
    const own = ctx.rows.some((r) => c.sids.some((s) => r.section.includes(s))) ? c.page.replace(/text\/$/, '') : null;
    const links = linkLine(ctx, [{ href: own, label: bi('His classes on this chapter', 'שיעוריו על הפרק') }, { href: `${ctx.base}/tehillim/text/`, label: bi('All chapters', 'כל הפרקים') }]);
    return `${pageHead(ctx, bi(...name(ctx, c)), `${bi(c.part?.en, c.part?.he)} · ${bi('with Rashi', 'עם רש״י')}`)}${links}${followBox(ctx, c, (x) => name(ctx, x))}${sibs(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default text;
