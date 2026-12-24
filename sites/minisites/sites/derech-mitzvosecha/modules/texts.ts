/**
 * The list of the sefer's printed texts that can be followed while a class plays, in the printed order: the mitzvos first, then
 * the parts that are cut in chapters or maamarim, each with the number of classes that read from it. One that no class has
 * been matched to is greyed, with no link.
 * path: /text/ ; params: { book }
 */
import { textGroup } from '@tlt/data/follow';
import type { FollowChapter } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { need, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

const texts: ModuleDef = {
  name: 'site:texts',
  pages(route, ctx) {
    return openTexts(ctx, need(route.params ?? {}, 'book', 'site:texts')).length && route.title ? [{ path: route.path, vars: {}, title: route.title }] : [];
  },
  render(page, route, ctx) {
    const book = need(route.params ?? {}, 'book', 'site:texts');
    const parts = new Map<string, FollowChapter[]>();
    for (const c of ctx.model.follow?.values() ?? []) if (c.book === book && c.part) parts.set(c.part.en, [...(parts.get(c.part.en) ?? []), c]);
    const secs = [...parts.values()].map((list): Sec => {
      const first = list[0] as FollowChapter;
      const items = list.map((c) => {
        const t = `<span class="dm-t" lang="he" dir="rtl">${esc(c.title_he ?? c.sec)}</span>`;
        return c.classes.length ? `<li><a href="${esc(c.page ?? '')}">${t}<span class="ms-n">${num(c.classes.length)}</span></a></li>` : `<li><span class="dm-none">${t}</span></li>`;
      }).join('');
      // The mitzvos are each a group of one in the addresses, so theirs has an id of its own.
      return { id: list.some((c) => textGroup(c) !== textGroup(first)) ? 'mitzvos' : textGroup(first), label: bi(first.part?.en, first.part?.he), count: list.filter((c) => c.classes.length).length, body: `<ul class="dm-texts">${items}</ul>` };
    });
    const n = openTexts(ctx, book).length;
    const legend = `<p class="dm-legend">${bi('Open a text and play a class: AI marks the place in the printed text as the teacher reads. The numbers are classes that read from it; no class has been matched to one in grey.',
      'פותחים טקסט ומפעילים שיעור: הבינה המלאכותית מסמנת את המקום בפנים בזמן הקריאה. המספרים הם השיעורים שקוראים ממנו; לטקסט באפור עדיין לא הותאם שיעור.')}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), `${num(n)} ${bi('texts', 'טקסטים')}`)}${legend}${sections(ctx, secs, { index: 'none', closed: true, open: ['mitzvos'] })}`;
  },
};
export default texts;
