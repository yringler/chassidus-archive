/**
 * The index of the printed text (`/text/`): the introduction and the fourteen books, closed; in each, its halachos with a
 * strip of their chapters, each opening its text. A chapter that no class has been matched to is grey, with no link.
 */
import { textGroup } from '@tlt/data/follow';
import type { FollowChapter } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { sections, type Sec } from '../../../framework/modules/util';
import { hebNum, num } from '../../../framework/shared/format';
import { halName, rambam, type Chap } from './lib';
import { BOOK } from './text';

const texts: ModuleDef = {
  name: 'site:texts',
  pages(route, ctx) {
    return openTexts(ctx, BOOK).length && route.title ? [{ path: route.path, vars: {}, title: route.title }] : [];
  },
  render(page, _route, ctx) {
    const R = rambam(ctx);
    const parts = new Map<string, FollowChapter[]>();
    for (const c of ctx.model.follow?.values() ?? []) if (c.book === BOOK) parts.set(textGroup(c), [...(parts.get(textGroup(c)) ?? []), c]);
    const link = (c: FollowChapter, html: string, attrs = ''): string => (c.classes.length ? `<a href="${esc(c.page ?? '')}"${attrs}>${html}</a>` : `<span class="rb-none"${attrs}>${html}</span>`);
    const secs = [...parts].map(([id, list]): Sec => {
      const halachos = new Map<string, { chap: Chap; c: FollowChapter }[]>();
      const alone: string[] = [];
      for (const c of list) {
        const chap = c.sids.flatMap((s) => R.chapBySid.get(s) ?? [])[0];
        if (chap) halachos.set(chap.hal.sid, [...(halachos.get(chap.hal.sid) ?? []), { chap, c }]);
        else alone.push(`<li>${link(c, `<span lang="he" dir="rtl">${esc(c.title_he ?? c.sec)}</span>`)}</li>`);
      }
      const rows = [...halachos.values()].map((l) => `<li><span>${halName((l[0] as { chap: Chap }).chap.hal)}</span><span class="rb-strip">${l.map(({ chap, c }) => link(c, String(chap.n), ` data-he="${hebNum(chap.n)}"`)).join('')}</span></li>`);
      const n = R.books.find((b) => b.key === id)?.n;
      return { id, label: bi(list[0]?.part?.en, list[0]?.part?.he), count: list.filter((c) => c.classes.length).length, body: `<ul class="rb-texts"${n ? ` data-book="${n}"` : ''}>${[...rows, ...alone].join('')}</ul>` };
    });
    const n = openTexts(ctx, BOOK).length;
    const grey = [...parts.values()].flat().some((c) => !c.classes.length) ? ` ${bi('No class has been matched to a chapter in grey.', 'לפרק באפור לא הותאם שיעור.')}` : '';
    const beside = [...parts.values()].flat().some((c) => c.unmarked?.length) ? ` ${bi('Reb Shloime Schwartzberg’s classes, in English, play beside the text with no mark.', 'שיעוריו של ר׳ שלמה שוורצברג, באנגלית, מתנגנים לצד הטקסט ללא סימון.')}` : '';
    const legend = `<p class="ms-note">${bi('Open a chapter and play a class: AI marks the place in the printed text as the teacher reads. The marked classes are in Yiddish.',
      'פותחים פרק ומפעילים שיעור: הבינה המלאכותית מסמנת את המקום בפנים בזמן הקריאה. השיעורים המסומנים באידיש.')}${beside}${grey}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), `${num(n)} ${bi('chapters and introductions', 'פרקים והקדמות')}`)}${legend}${sections(ctx, secs, { index: 'none', closed: true })}`;
  },
};
export default texts;
