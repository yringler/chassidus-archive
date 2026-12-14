/**
 * parsha's tables of contents: one chumash (`/parsha/sefer/:chumash/`) or all 54 (`/parsha/all/`).
 * Each parsha is a card with its Hebrew name in the masthead face, its counts, and links to
 * the joined pages it is part of. (The spec's `/parsha/<chumash>/` would collide with the five
 * parshiyos that share their chumash's name, so the books live under `/sefer/`.)
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num, hours } from '../../../framework/shared/format';
import { CHUMASHIM, bandCounts, chumashLabel, doubles, parshiyos, readingHref, readingLink, rowsOf, type Chumash } from './_lib';

const T = {
  all: { en: 'All 54 parshiyos', he: 'כל נ״ד הפרשיות' },
  sub: { en: 'Every parsha with its count of recordings; the Rebbe’s recordings and the maamarim on it are counted apart.', he: 'כל פרשה עם מספר השיעורים עליה; הקלטות הרבי והמאמרים נספרים בנפרד.' },
  rebbe: { en: "the Rebbe's voice", he: 'קול רבינו' },
  maamarim: { en: 'maamarim', he: 'מאמרים' },
  joined: { en: 'Joined', he: 'מחוברת' },
  parshiyos: { en: 'parshiyos', he: 'פרשיות' },
} satisfies Record<string, Bilingual>;

/** `brief` (the all-parshiyos page): name and count only; the sefer's page has the rest. */
function cards(ctx: SiteCtx, c: Chumash, brief = false): string {
  const ds = doubles(ctx);
  return parshiyos(ctx).filter((p) => p.chumash === c).map((p) => {
    const rows = rowsOf(ctx, p.sid);
    const bc = bandCounts(ctx, p.sid);
    const h = hours(rows.reduce((s, r) => s + (r.duration_s ?? 0), 0));
    const joined = brief ? '' : ds.filter((d) => d.includes(p.sid)).map((d) => `<span class="pl-card-j">${ctx.b(T.joined)}: ${readingLink(ctx, d)}</span>`).join('');
    const sub = [bc.rebbe ? `${num(bc.rebbe)} ${ctx.b(T.rebbe)}` : '', bc.blocks ? `${num(bc.blocks)} ${ctx.b(T.maamarim)}` : ''].filter(Boolean).join(' · ');
    return `<li class="pl-card" data-ch="${c}"><a class="pl-card-a" href="${esc(readingHref(ctx, [p.sid]))}"><span class="pl-card-he" lang="he" dir="rtl">${esc(p.label.he)}</span><span class="pl-card-en" lang="en" dir="ltr">${esc(p.label.en)}</span><span class="pl-card-n">${num(rows.length)} ${ctx.t('recordings')} · ${num(h)} ${ctx.t('hours')}</span>${sub && !brief ? `<span class="pl-card-sub">${sub}</span>` : ''}</a>${joined}</li>`;
  }).join('');
}

const books: ModuleDef = {
  name: 'site:books',
  pages(route, ctx) {
    if (!route.path.includes(':chumash')) return [{ path: route.path, vars: {}, title: route.title ?? T.all, data: null }];
    return CHUMASHIM.map((c) => {
      const s = ctx.subject(`chumash:${c}`);
      return { path: route.path.replace(':chumash', c), vars: { chumash: c }, title: { he: s?.label_he ?? c, en: s?.label_en ?? c }, data: c };
    });
  },
  render(page, _route, ctx) {
    const c = page.data as Chumash | null;
    if (c) {
      const ps = parshiyos(ctx).filter((p) => p.chumash === c);
      const n = new Set(ps.flatMap((p) => rowsOf(ctx, p.sid).map((r) => r.id))).size;
      const i = CHUMASHIM.indexOf(c);
      const nav = CHUMASHIM.map((x, j) => (j === i ? `<li><span aria-current="page">${chumashLabel(ctx, x)}</span></li>` : `<li data-ch="${x}"><a href="${esc(`${ctx.base}/sefer/${x}/`)}">${chumashLabel(ctx, x)}</a></li>`)).join('');
      return `<div class="pl-book" data-chumash="${c}"><header class="pl-mast pl-mast-book"><p class="pl-eyebrow"><a href="${esc(`${ctx.base}/all/`)}">${ctx.b(T.all)}</a></p><h1 class="masthead" lang="he" dir="rtl">${esc(ctx.subject(`chumash:${c}`)?.label_he ?? c)}</h1><p class="pl-translit" lang="en" dir="ltr">${esc(ctx.subject(`chumash:${c}`)?.label_en ?? c)}</p><p class="pl-stats">${num(ps.length)} ${ctx.b(T.parshiyos)} · ${num(n)} ${ctx.t('recordings')}</p></header><ul class="pl-cards">${cards(ctx, c)}</ul><nav class="pl-booknav"><ul>${nav}</ul></nav></div>`;
    }
    const secs = CHUMASHIM.map((x) => `<section class="pl-allbook" data-ch="${x}"><h2><a href="${esc(`${ctx.base}/sefer/${x}/`)}">${chumashLabel(ctx, x)}</a></h2><ul class="pl-cards pl-cards-brief">${cards(ctx, x, true)}</ul></section>`).join('');
    return `${pageHead(ctx, ctx.b(T.all), ctx.b(T.sub))}${secs}`;
  },
};
export default books;
