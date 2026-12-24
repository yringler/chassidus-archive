/**
 * `site:text` for tanya: one chapter's printed text, `/<part>/<chapter>/text/`. While a class that reads from it plays,
 * the page marks the paragraph and the words he is at. What the page holds is framework/modules/follow-text.ts; which chapters
 * have one is the data's (`FollowChapter`): a chapter with no class has no page, so a build in which no language is open has
 * none at all. Design: docs/minisites/tanya.md "Follow along with the text".
 *
 * Params: `work`, the part's sid.
 */
import type { FollowChapter, Subject } from '@tlt/data/types';
import { bi, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { followBox, openTexts, routeVars, word } from '../../../framework/modules/follow-text';
import { chapterName } from '../../../framework/modules/tanya';
import { bigNumber } from '../../../framework/modules/util';
import { FOLLOW } from '../../../framework/shared/follow';

const sidOf = (c: FollowChapter): string => c.sids[0] as string;

/** This site's text page of a chapter (absolute path), or null. */
export function textHref(ctx: SiteCtx, sid: string): string | null {
  return openTexts(ctx, 'tanya').find((c) => sidOf(c) === sid)?.page ?? null;
}

function name(ctx: SiteCtx, c: FollowChapter): [string, string] {
  const n = chapterName(ctx, { sid: sidOf(c), unit: sidOf(c), part: 'whole' });
  return [n.en, n.he];
}

const tanyaText: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    return openTexts(ctx, 'tanya').flatMap((c) => {
      const vars = routeVars(ctx, route, c.page);
      if (!vars) return [];
      const [en, he] = name(ctx, c);
      return [{ path: c.page.slice(ctx.base.length), vars, title: { en: `${en} · ${FOLLOW.text[0]}`, he: `${he} · ${FOLLOW.text[1]}` }, crumb: word('text'), data: c.sec, long: 'text' as const }];
    });
  },
  render(page, _route, ctx) {
    const c = openTexts(ctx, 'tanya').find((x) => x.sec === page.data) as ReturnType<typeof openTexts>[number];
    const s = ctx.subject(sidOf(c)) as Subject;
    return `${pageHead(ctx, `<span class="ms-bignum">${bigNumber(s.n, '')}</span>${bi(s.label_en, s.label_he)}`, word('text'))}${followBox(ctx, c, (x) => name(ctx, x))}`;
  },
};
export default tanyaText;
