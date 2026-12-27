/**
 * The index of the text of Tehillim (`/tehillim/text/`): its five books, each a strip of its chapters, each opening its
 * text. A chapter that no class has been matched to is grey, with no link.
 */
import type { FollowChapter } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { hebNum, num } from '../../../framework/shared/format';
import { home } from './rcs';
import { BOOK, name } from './text';

const texts: ModuleDef = {
  name: 'site:texts',
  pages(route, ctx) {
    return openTexts(ctx, BOOK).length && route.title
      ? [{ path: route.path, vars: {}, title: route.title, trail: [home(ctx), { href: `${ctx.base}/tehillim/`, label: bi('Tehillim', 'תהילים') }] }] : [];
  },
  render(page, _route, ctx) {
    const parts = new Map<string, FollowChapter[]>();
    for (const c of ctx.model.follow?.values() ?? []) if (c.book === BOOK && c.part) parts.set(c.part.en, [...(parts.get(c.part.en) ?? []), c]);
    const cell = (c: FollowChapter): string => {
      const n = ctx.subject(c.sids[0] ?? '')?.n;
      const label = `<span class="ms-vh">${bi(...name(ctx, c))}</span><span aria-hidden="true">${n == null ? '' : bi(String(n), hebNum(n))}</span>`;
      return `<li>${c.classes.length ? `<a href="${esc(c.page ?? '')}">${label}</a>` : `<span class="rcs-none">${label}</span>`}</li>`;
    };
    const secs = [...parts.values()].map((l) => `<section><h2 class="rcs-h2">${bi(l[0]?.part?.en, l[0]?.part?.he)}</h2><ol class="rct-chips">${l.map(cell).join('')}</ol></section>`);
    const grey = [...parts.values()].flat().some((c) => !c.classes.length) ? ` ${bi('No class has been matched to a chapter in grey.', 'לפרק באפור לא הותאם שיעור.')}` : '';
    const n = openTexts(ctx, BOOK).length;
    return `${pageHead(ctx, ctx.b(page.title), `${num(n)} ${bi('chapters', 'פרקים')}`)}<p class="ms-note">${bi(
      'Open a chapter and play a class: AI marks the verse, or the words of Rashi, as the teacher reads them.',
      'פותחים פרק ומפעילים שיעור: הבינה המלאכותית מסמנת את הפסוק, או את דברי רש״י, בזמן הקריאה.')}${grey}</p>${secs.join('')}`;
  },
};
export default texts;
