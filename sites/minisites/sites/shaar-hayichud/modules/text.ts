/**
 * `site:text`: a chapter's printed text, to follow while a class plays (framework/modules/follow-text.ts). Its place and its
 * name are the data's (`FollowChapter`); prev / next walk the sefer.
 * path: /chapters/:n/text/
 */
import type { FollowChapter, Subject } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { FOLLOW } from '../../../framework/shared/follow';
import { BOOK, chapterHref } from './lib';

const subject = (ctx: SiteCtx, c: FollowChapter): Subject => ctx.subject(c.sids[0] as string) as Subject;
const name = (ctx: SiteCtx, c: FollowChapter): [string, string] => {
  const s = subject(ctx, c);
  return [s.label_en ?? c.sec, s.label_he ?? c.sec];
};

const text: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, BOOK).flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const [en, he] = name(ctx, c);
      return [{ path: c.page.slice(ctx.base.length), vars, title: { en: `${en} · ${FOLLOW.text[0]}`, he: `${he} · ${FOLLOW.text[1]}` }, crumb: word('text'), data: c.sec, long: 'text' as const }];
    });
  },
  render(page, _route, ctx) {
    const all = openTexts(ctx, BOOK);
    const i = all.findIndex((x) => x.sec === page.data);
    const c = all[i] as (typeof all)[number];
    const nav = (x: (typeof all)[number] | undefined) => (x ? { href: x.page, label: bi(...name(ctx, x)) } : null);
    const classes = `<p class="ms-today-link"><a href="${esc(chapterHref(ctx, subject(ctx, c)))}">${bi('All classes on this chapter', 'כל השיעורים על הפרק')} →</a></p>`;
    return `${pageHead(ctx, bi(...name(ctx, c)), word('text'))}${classes}${followBox(ctx, c, (x) => name(ctx, x))}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default text;
