/**
 * The list of a sefer's printed texts that can be followed while a class plays: every maamar and biur in the printed order,
 * by parsha, with the number of classes that read from it. One no class reads from is greyed, with no link.
 * path: /<sefer>/text/ ; params: { book } (`torah_or`, `likkutei_torah`). Each list links to the other sefer's.
 */
import type { Bilingual, FollowChapter } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { need, sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';

/** The part of an address that names a maamar's parsha: the id of its group here. */
const partKey = (c: FollowChapter): string => (c.page ?? '').split('/').at(-3) as string;

/** This list's address, at a parsha's group (`sec:torah_or:miketz`) when it has a text; null when the site has no list of the sefer. */
export function textsHref(ctx: SiteCtx, book: string, section?: string | null): string | null {
  const first = openTexts(ctx, book)[0];
  if (!first) return null;
  const list = first.page.split('/').slice(0, -3).join('/');
  if (section === undefined) return `${list}/`;
  const at = section && openTexts(ctx, book).find((c) => partKey(c) === ctx.sectionKey(section));
  return at ? `${list}/#${partKey(at)}` : null;
}

const texts: ModuleDef = {
  name: 'site:texts',
  pages(route, ctx) {
    return openTexts(ctx, need(route.params ?? {}, 'book', 'site:texts')).length && route.title ? [{ path: route.path, vars: {}, title: route.title }] : [];
  },
  render(page, route, ctx) {
    const book = need(route.params ?? {}, 'book', 'site:texts');
    const parts = new Map<string, FollowChapter[]>();
    for (const c of ctx.model.follow?.values() ?? []) if (c.book === book) parts.set(partKey(c), [...(parts.get(partKey(c)) ?? []), c]);
    const secs = [...parts].map(([id, list]): Sec => {
      const items = list.map((c) => {
        const t = `<span class="lt-t" lang="he" dir="rtl">${esc(c.title_he ?? c.sec)}</span>`;
        return c.classes.length
          ? `<li class="lt-m"><a href="${esc(c.page ?? '')}">${t}<span class="lt-n">${num(c.classes.length)}</span></a></li>`
          : `<li class="lt-m lt-empty">${t}</li>`;
      }).join('');
      return { id, label: bi(list[0]?.part?.en, list[0]?.part?.he), count: list.filter((c) => c.classes.length).length, body: `<ul class="toc">${items}</ul>` };
    });
    const n = openTexts(ctx, book).length;
    const sub = `${num(n)} ${bi('maamarim', 'מאמרים')}`;
    const legend = `<p class="lt-legend">${bi('Open a maamar and play a class: AI marks the place in the printed text as the teacher reads. The numbers are classes that read from it; no class has been matched to one in grey.',
      'פותחים מאמר ומפעילים שיעור: הבינה המלאכותית מסמנת את המקום בפנים בזמן הקריאה. המספרים הם השיעורים שקוראים ממנו; למאמר באפור עדיין לא הותאם שיעור.')}</p>`;
    const other = ctx.site.routes.filter((r) => r.module === 'site:texts' && r.path !== route.path && r.title && openTexts(ctx, r.params?.['book'] as string).length)
      .map((r) => `<p class="lt-parsha"><a href="${esc(`${ctx.base}${r.path}`)}">${ctx.b(r.title as Bilingual)} →</a></p>`).join('');
    return `${pageHead(ctx, ctx.b(page.title), sub)}<hr class="lt-rule">${legend}${other}${sections(ctx, secs, { index: 'none', closed: true })}`;
  },
};
export default texts;
