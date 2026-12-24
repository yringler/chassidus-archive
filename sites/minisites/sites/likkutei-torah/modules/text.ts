/**
 * `site:text` for likkutei-torah: one maamar's or biur's printed text, to follow while a class plays
 * (framework/modules/follow-text.ts). Its place in the sefer, title and parsha are the data's (`FollowChapter`); a maamar no
 * class reads from has no page. Prev / next walk the printed order.
 * path: /<sefer>/text/:part/:n/ ; params: { book } (`torah_or`, `likkutei_torah`)
 */
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { need } from '../../../framework/modules/util';
import { FOLLOW, type FollowKey } from '../../../framework/shared/follow';
import type { FollowChapter } from '@tlt/data/types';
import { allSefarim, pieceHref } from './sefer';

const title = (c: FollowChapter): string => c.title_he ?? c.sec;
const he = (s: string): string => `<span lang="he" dir="rtl">${esc(s)}</span>`;

/** The page of the classes on this maamar, when the site has one. */
function classesHref(ctx: SiteCtx, c: FollowChapter): string | null {
  for (const sf of allSefarim(ctx)) for (const at of sf.sections) for (const p of at.pieces) if (p.rows.length && c.sids.includes(p.sid)) return pieceHref(ctx, sf.def.key, at.def, p);
  return null;
}

const text: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, need(route.params ?? {}, 'book', 'site:text')).flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const t = (k: 0 | 1): string => `${title(c)} · ${c.part?.[k ? 'he' : 'en'] ?? ''} · ${FOLLOW.text[k]}`;
      return [{ path: c.page.slice(ctx.base.length), vars, title: { en: t(0), he: t(1) }, crumb: he(title(c)), data: c.sec, long: 'text' as const }];
    });
  },
  render(page, route, ctx) {
    const all = openTexts(ctx, need(route.params ?? {}, 'book', 'site:text'));
    const i = all.findIndex((x) => x.sec === page.data);
    const c = all[i] as (typeof all)[number];
    const nav = (x: (typeof all)[number] | undefined) => (x ? { href: x.page, label: he(title(x)) } : null);
    const classes = classesHref(ctx, c);
    const k: FollowKey = 'classes';
    const link = classes ? `<p class="lt-crumb"><a href="${esc(classes)}">${word(k)} →</a></p>` : '';
    return `${pageHead(ctx, he(title(c)), `${bi(c.part?.en, c.part?.he)} · ${word('text')}`)}${link}${followBox(ctx, c, (x) => [title(x), title(x)])}${prevNext(ctx, nav(all[i - 1]), nav(all[i + 1]))}`;
  },
};
export default text;
