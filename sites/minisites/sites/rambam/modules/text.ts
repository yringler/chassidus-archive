/**
 * `site:text` for rambam: the printed text of one chapter, `/:book/:hal/:n/text/`, or of one part of the introduction,
 * `/hakdamah/<part>/text/`, to follow while a class plays (framework/modules/follow-text.ts). Its place is the data's
 * (`FollowChapter`); a chapter that no class reads from has no page. Prev / next walk the Rambam's order.
 */
import type { FollowChapter } from '@tlt/data/types';
import { bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { FOLLOW } from '../../../framework/shared/follow';
import { bookHref, bookName, chapHref, chapLabel, chapTitle, chapWord, crumbs, halHref, halName, layout, pn, rambam, type Chap } from './lib';

export const BOOK = 'rambam';
type Open = ReturnType<typeof openTexts>[number];

const chapOf = (ctx: SiteCtx, c: FollowChapter): Chap | undefined => c.sids.flatMap((s) => rambam(ctx).chapBySid.get(s) ?? [])[0];

/** [en, he]. A part of the introduction, and a chapter the archive has no id for, have only the title in the data. */
function name(ctx: SiteCtx, c: FollowChapter): [string, string] {
  const chap = chapOf(ctx, c);
  const { en, he } = chap ? chapTitle(chap) : { en: c.title_he ?? c.sec, he: c.title_he ?? c.sec };
  return [en, he];
}

const text: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, BOOK).flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const [en, he] = name(ctx, c);
      return [{ path: c.page.slice(ctx.base.length), vars, title: { en: `${en} · ${FOLLOW.text[0]}`, he: `${he} · ${FOLLOW.text[1]}` }, data: c.sec, long: 'text' as const }];
    });
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const all = openTexts(ctx, BOOK);
    const i = all.findIndex((x) => x.sec === page.data);
    const c = all[i] as Open;
    const chap = chapOf(ctx, c);
    const own = bi(...name(ctx, c));
    const trail = chap
      ? [{ href: bookHref(ctx, chap.hal.book), html: bookName(chap.hal.book) }, { href: halHref(ctx, chap.hal), html: halName(chap.hal) }, { href: chapHref(ctx, chap), html: chapWord(chap.n) }]
      : [{ href: `${ctx.base}/text/`, html: bi(...FOLLOW.text) }];
    const head = crumbs(ctx, [...trail, { href: null, html: chap ? word('text') : own }])
      + `<header class="ms-pagehead rb-head"${chap ? ` data-book="${chap.hal.book.n}"` : ''}><h1>${chap ? chapLabel(chap) : own}</h1><p class="ms-sub">${bi(c.part?.en, c.part?.he)} · ${word('text')}</p></header>`;
    const nav = (x: Open | undefined) => (x ? { href: x.page, label: bi(...name(ctx, x)) } : null);
    return layout(ctx, R, chap?.hal.book ?? null, `${head}${followBox(ctx, c, (x) => name(ctx, x))}${pn(ctx, nav(all[i - 1]), nav(all[i + 1]), 'Texts')}`);
  },
};
export default text;
