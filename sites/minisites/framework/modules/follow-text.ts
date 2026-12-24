/**
 * What the text pages of every book share (`site:text` of tanya and likkutei-torah; docs/data-layer.md "Follow along"): which
 * chapters have one, and its body. The words and the places are not in the page: the browser code (framework/client/follow.ts)
 * loads them from the texts' Worker. The page has the classes that read there, in `/_/data/text-<chapter>.json`.
 *
 * To add a book: its line in `BOOKS` (packages/data/src/follow.ts), and on its site a `site:text` route and module.
 */
import type { FollowChapter, RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../build/config';
import { bi, esc, type SiteCtx } from '../../build/context';
import { FOLLOW, type FollowKey, type FollowRow, type FollowShard } from '../shared/follow';

export const word = (k: FollowKey): string => bi(FOLLOW[k][0], FOLLOW[k][1]);
/** A label that client/main.ts turns with the interface language. */
const aria = (k: FollowKey): string => `aria-label="${esc(FOLLOW[k][0])}" data-he-label="${esc(FOLLOW[k][1])}"`;

/** A chapter's name: [en, he]. */
export type NameOf = (c: FollowChapter) => readonly [string, string];

const open = (c: FollowChapter | undefined): c is FollowChapter & { page: string } => !!c?.page && c.classes.length > 0;

/** The chapters of a book that have a page, those with a class, in the order of the book. */
export function openTexts(ctx: SiteCtx, book: string): (FollowChapter & { page: string })[] {
  return ctx.cache(`follow:${book}`, () => [...(ctx.model.follow?.values() ?? [])].filter((c) => c.book === book).filter(open));
}

/** What a route's `:params` are in a page's address (`FollowChapter.page`), or null when the page is not that route's. */
export function routeVars(ctx: SiteCtx, route: Pick<RouteConfig, 'path'>, page: string): Record<string, string> | null {
  const [want, have] = [`${ctx.base}${route.path}`.split('/'), page.split('/')];
  if (want.length !== have.length) return null;
  const vars: Record<string, string> = {};
  for (const [i, w] of want.entries()) {
    if (w.startsWith(':')) vars[w.slice(1)] = have[i] as string;
    else if (w !== have[i]) return null;
  }
  return vars;
}

function label(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  if (r.pass) return [String(r.pass.year), String(r.pass.year)];
  const s = r.series_id === null ? undefined : ctx.model.series.get(r.series_id);
  return s ? [s.name || s.label, s.name || s.label] : null;
}

function shard(ctx: SiteCtx, c: FollowChapter, name: NameOf): FollowShard {
  const chapters: FollowShard['chapters'] = [];
  const at = new Map<string, number>();
  const index = (sec: string): number => {
    let i = at.get(sec);
    if (i === undefined) {
      const x = ctx.model.follow?.get(sec) as FollowChapter;
      const [en, he] = name(x);
      at.set(sec, (i = chapters.length));
      chapters.push({ h: open(x) ? x.page : null, l: [en, he] });
    }
    return i;
  };
  const classes = c.classes.map((k): FollowRow => {
    const r = ctx.model.rows[k.o] as RecordingDetail;
    return { r: ctx.rowData(r), x: label(ctx, r), a: k.away.map(([s, sec]) => [s, index(sec)]) };
  });
  for (const o of c.unmarked ?? []) {
    const r = ctx.model.rows[o] as RecordingDetail;
    classes.push({ r: ctx.rowData(r), x: label(ctx, r), a: [], u: true });
  }
  return { classes, chapters };
}

/** The body of a text page, under its head. */
export function followBox(ctx: SiteCtx, c: FollowChapter & { page: string }, name: NameOf): string {
  const url = ctx.shard(`text-${c.page.slice(ctx.base.length).split('/').filter((x) => x && x !== 'text').join('-')}`, shard(ctx, c, name));
  const text = `https://${ctx.model.site.texts.host}${c.file}`;
  const each = (html: (p: number) => string): string => Array.from({ length: c.paras }, (_, i) => html(i + 1)).join('');
  const nums = each((p) => `<a href="#p${p}">${p}</a>`);
  // The paragraphs' places, for the links to them, until the text is there.
  const places = each((p) => `<div class="tn-p" id="p${p}"><span class="tn-pn"><span>${p}</span></span></div>`);
  return `<div class="tn-follow" data-ms-follow="${esc(url)}" data-ms-text="${esc(text)}">
<link rel="preload" as="fetch" crossorigin href="${esc(text)}">
<div class="tn-class"><p data-f-class></p><button type="button" class="ms-btn" data-f-choose>${word('choose')} <span class="ms-n">${c.classes.length + (c.unmarked?.length ?? 0)}</span></button></div>
<p class="tn-notice" role="note"><strong>${word('noticeLead')}</strong> ${word('notice')}</p>
<div class="tn-textbar"><button type="button" class="ms-btn" data-f-points aria-pressed="true" hidden>${word('points')}</button><button type="button" class="ms-btn" data-f-size ${aria('size')}>א<small>א</small></button></div>
<nav class="tn-nums" data-sec-index data-grid data-f-goto ${aria('goTo')}>${nums}</nav>
<article class="tn-text" dir="rtl" lang="he"><p class="tn-wait">${word('loading')}</p><noscript><p class="tn-wait">${word('noscript')}</p></noscript>${places}</article>
<p class="ms-note">${bi(FOLLOW.credit[0].replace('{}', c.edition.en), FOLLOW.credit[1].replace('{}', c.edition.he))} (${esc(c.copyright)}, ${esc(c.license)})</p>
<dialog class="tn-sheet" data-f-sheet ${aria('choose')}></dialog>
</div>`;
}
