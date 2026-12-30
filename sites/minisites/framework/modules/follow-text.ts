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
import { FOLLOW, marginOf, verseLines, type FollowKey, type FollowRow, type FollowShard } from '../shared/follow';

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

/**
 * The shiur a class is of: its teacher, and which of the times he taught this (`ClassRound`); the teacher alone when he taught it once.
 * The app names them the same way (apps/chassidus_archive in lessons2). With no teacher known, a series is one, or else the class by itself.
 */
export function shiurId(r: Pick<RecordingDetail, 'id' | 'speaker_id' | 'round' | 'series_id'>): string {
  if (r.speaker_id === null) return `x.${r.series_id ?? r.id}`;
  return r.round ? `sp.${r.speaker_id}.r.${r.round.key}` : `sp.${r.speaker_id}`;
}

function label(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  if (r.round) return [r.round.en, r.round.he];
  if (r.pass) return [String(r.pass.year), String(r.pass.year)];
  const s = r.series_id === null ? undefined : ctx.model.series.get(r.series_id);
  return s ? [s.name || s.label, s.name || s.label] : null;
}

function shard(ctx: SiteCtx, c: FollowChapter, name: NameOf): FollowShard {
  const chapters: FollowShard['chapters'] = [];
  const at = new Map<string, number>();
  // A class that only refers to a chapter isn't on that chapter's page: there is nothing to open there.
  const index = (sec: string, o: number): number => {
    const x = ctx.model.follow?.get(sec) as FollowChapter;
    const page = open(x) && x.classes.some((k) => k.o === o) ? x.page : null;
    const key = `${sec} ${page === null}`;
    let i = at.get(key);
    if (i === undefined) {
      const [en, he] = name(x);
      at.set(key, (i = chapters.length));
      chapters.push({ h: page, l: [en, he] });
    }
    return i;
  };
  const classes = c.classes.map((k): FollowRow => {
    const r = ctx.model.rows[k.o] as RecordingDetail;
    return { r: ctx.rowData(r), h: shiurId(r), x: label(ctx, r), n: r.part_no, ...(ctx.isRebbe(r.speaker_id) ? { rb: true as const } : {}), a: k.away.map(([s, sec]) => [s, index(sec, k.o)]), w: k.role, on: k.on === undefined ? null : index(k.on, k.o), t: k.stays };
  });
  return { classes, chapters };
}

/** The body of a text page, under its head. */
export function followBox(ctx: SiteCtx, c: FollowChapter & { page: string }, name: NameOf): string {
  const url = ctx.shard(`text-${c.page.slice(ctx.base.length).split('/').filter((x) => x && x !== 'text').join('-')}`, shard(ctx, c, name));
  const text = `https://${ctx.model.site.texts.host}${c.file}`;
  const all = c.verses ? verseLines(c.verses, c.paras) : Array.from({ length: c.paras }, (_, i) => ({ p: i + 1 }));
  const shiurim = new Set(c.classes.map((k) => shiurId(ctx.model.rows[k.o] as RecordingDetail))).size;
  const credit = c.scan ? FOLLOW.creditScan : FOLLOW.credit;
  const nums = c.verses ? c.verses.map((p, i) => `<a href="#p${p}">${i + 1}</a>`).join('') : all.map(({ p }) => `<a href="#p${p}">${p}</a>`).join('');
  // The paragraphs' places, for the links to them, until the text is there.
  const places = all.map((x, i) => `<div class="tn-p" id="p${x.p}"><span class="tn-pn"><span>${marginOf(x, all[i - 1])}</span></span></div>`).join('');
  return `<div class="tn-follow" data-ms-follow="${esc(url)}" data-ms-text="${esc(text)}">
<link rel="preload" as="fetch" crossorigin href="${esc(text)}">
<div class="tn-class"><p data-f-class></p><button type="button" class="ms-btn tn-change" data-f-choose>${word('choose')} <span class="ms-n">${shiurim}</span></button><button type="button" class="ms-btn tn-start" data-f-start hidden></button>
<div class="tn-parts" role="group" data-f-parts ${aria('parts')} hidden></div><p class="tn-where" data-f-part hidden></p><p class="tn-where" data-f-where hidden></p></div>
<p class="tn-notice" role="note"><strong>${word('noticeLead')}</strong> ${word('notice')}</p>
<div class="tn-textbar"><button type="button" class="ms-btn" data-f-points aria-pressed="true" hidden>${word('points')}</button><button type="button" class="ms-btn" data-f-size ${aria('size')}>א<small>א</small></button></div>
<nav class="tn-nums" data-sec-index data-grid data-f-goto ${aria(c.verses ? 'goToVerse' : 'goTo')}>${nums}</nav>
<article class="tn-text" dir="rtl" lang="he"><p class="tn-wait">${word('loading')}</p><noscript><p class="tn-wait">${word('noscript')}</p></noscript>${places}</article>
<p class="ms-note">${bi(credit[0].replace('{}', c.edition.en), credit[1].replace('{}', c.edition.he))} (${esc(c.copyright)}, ${esc(c.license)})</p>
<dialog class="tn-sheet" data-f-sheet ${aria('choose')}></dialog>
</div>`;
}
