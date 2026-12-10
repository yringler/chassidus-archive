/**
 * maamarim's alphabetical index of every ד"ה, by first letter (the owner's rule, AGENTS.md
 * "Pagination and counts": the index has over 1,000 entries, so it is an outline, not pages).
 *   `/alef-beis/`           the letters with how many maamarim begin with each; a letter of at
 *                           least 10 links its own page, the smaller letters are listed here
 *   `/alef-beis/<letter>/`  every ד"ה of one letter in dense columns (the largest, ו, has ~300)
 * Letter slugs are the letter names (alef, beis, …), as in the framework's letter level.
 */
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { GROUP_MIN, letterLevel, trailHtml } from '../../../framework/modules/outline';
import { entry, legend, pieces, s, sortKey, type PieceInfo } from './lib';

function letterOf(p: PieceInfo): string {
  const k = sortKey(p.label);
  const c = [...k].find((ch) => /[א-ת]/.test(ch));
  return c ?? '#';
}

const LETTER = letterLevel(() => '');
const slugOf = (l: string): string => (l === '#' ? 'other' : LETTER.slug(l));

interface Letter { l: string; items: PieceInfo[]; html: string; own: boolean }
interface AbPage { letter: string | null }

function letters(ctx: SiteCtx): Letter[] {
  return ctx.cache('maamarim:alefbeis', () => {
    const list = [...pieces(ctx).values()].sort((a, b) => sortKey(a.label).localeCompare(sortKey(b.label), 'he') || (a.year ?? 0) - (b.year ?? 0));
    const by = new Map<string, PieceInfo[]>();
    for (const p of list) by.set(letterOf(p), [...(by.get(letterOf(p)) ?? []), p]);
    return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], 'he')).map(([l, items]) => ({
      l,
      items,
      own: items.length >= GROUP_MIN,
      html: `<ul lang="he" dir="rtl" class="cat-list cat-cols">${items.map((p) => entry(ctx, p, { owner: (p.siblings.length > 0) })).join('')}</ul>`,
    }));
  });
}

const alefbeis: ModuleDef = {
  name: 'site:alefbeis',
  pages(route, ctx) {
    const title = route.title ?? { en: 'Alef-beis', he: 'א-ב' };
    const out: PageSpec[] = [{ path: route.path, vars: {}, title, data: { letter: null } satisfies AbPage }];
    for (const x of letters(ctx)) {
      if (x.own) out.push({ path: `${route.path}${slugOf(x.l)}/`, vars: {}, title: { en: `${title.en} · ${x.l}`, he: `${title.he} · ${x.l}` }, data: { letter: x.l } satisfies AbPage });
    }
    return out;
  },
  render(page, route, ctx) {
    const { letter } = page.data as AbPage;
    const ls = letters(ctx);
    const home = ctx.base + route.path;
    const href = (x: Letter) => (x.own ? `${home}${slugOf(x.l)}/` : `${home}#l-${encodeURIComponent(x.l)}`);
    const n = pieces(ctx).size;
    if (letter === null) {
      const items = ls.map((x) => `<li><a href="${esc(href(x))}"><span class="ms-idx-t" lang="he">${esc(x.l)}</span> <span class="ms-n">${num(x.items.length)}</span></a></li>`).join('');
      const outline = `<section class="ms-outline"><h2>${ctx.t('lvl_letter')}</h2><ul class="ms-index ms-outline-list">${items}</ul></section>`;
      const small = ls.filter((x) => !x.own);
      const rest = small.length
        ? `<section class="ms-outline"><h2>${ctx.t('outlineAlso')} <span class="ms-n">${num(small.reduce((a, x) => a + x.items.length, 0))}</span></h2>${small.map((x) => `<section class="ab-letter" id="l-${encodeURIComponent(x.l)}"><h2 lang="he">${esc(x.l)} <span class="ms-n">${num(x.items.length)}</span></h2>${x.html}</section>`).join('')}</section>`
        : '';
      return `${pageHead(ctx, s('alefBeis'), `<span class="ms-stats">${num(n)}</span> ${s('maamarim')} · ${s('alefBeisSub')}`)}${legend(ctx)}${outline}${rest}`;
    }
    const x = ls.find((y) => y.l === letter);
    if (!x) throw new Error(`alefbeis: no letter ${letter}`);
    const bar = ls.map((y) => (y.l === letter ? `<li><span aria-current="page">${esc(y.l)}</span></li>` : `<li><a href="${esc(href(y))}">${esc(y.l)}</a></li>`)).join('');
    const up = trailHtml(ctx, [{ href: home, label: s('alefBeis') }]);
    return `${pageHead(ctx, `${s('alefBeis')} · <span lang="he">${esc(letter)}</span>`, `<span class="ms-stats">${num(x.items.length)}</span> ${s('maamarim')} · ${s('alefBeisSub')}`)}${up}<nav class="ab-bar" lang="he" dir="rtl" aria-label="א-ב"><ul>${bar}</ul></nav>${legend(ctx)}<section class="ab-letter" id="l-${encodeURIComponent(letter)}">${x.html}</section>`;
  },
};
export default alefbeis;
