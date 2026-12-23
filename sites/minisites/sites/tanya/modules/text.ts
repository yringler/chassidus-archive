/**
 * `site:text` for tanya: one chapter's printed text, `/<part>/<chapter>/text/`. While a class that reads from it plays,
 * the page marks the paragraph and the words he is at (browser code: framework/client/follow.ts). The places come from
 * `follow/<chapter>.json` (docs/data-layer.md "Follow along"); a chapter with no class there has no page, so a build in
 * which no language is open has none at all. Design: docs/minisites/tanya.md "Follow along with the text".
 *
 * Params: `work`, the part's sid. Also writes `/_/data/text-<part>-<chapter>.json` (the classes) and, once for the site,
 * `/_/data/follow.json` (which recording is in which chapter from which second: the player's "Follow in the text", on every collection and in explore).
 */
import type { FollowChapter, RecordingDetail, Subject } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { textPage } from '../../../build/texts';
import { chapterName, workOf } from '../../../framework/modules/tanya';
import { bigNumber } from '../../../framework/modules/util';
import { FOLLOW, type FollowClass, type FollowIndex, type FollowKey, type FollowShard } from '../../../framework/shared/follow';

const t = (k: FollowKey): string => bi(FOLLOW[k][0], FOLLOW[k][1]);
/** A label that client/main.ts turns with the interface language. */
const aria = (k: FollowKey): string => `aria-label="${esc(FOLLOW[k][0])}" data-he-label="${esc(FOLLOW[k][1])}"`;

/** The chapters with a page: those with a class that this site shows. */
function open(ctx: SiteCtx): Map<string, { c: FollowChapter; s: Subject; path: string }> {
  return ctx.cache('text:open', () => {
    const mine = new Set(ctx.rows.map((r) => r.o));
    const out = new Map<string, { c: FollowChapter; s: Subject; path: string }>();
    for (const [sid, c] of ctx.model.follow ?? []) {
      const s = ctx.subject(sid);
      const w = s && workOf(ctx, s);
      const route = w && ctx.routes.find((r) => r.module === 'site:text' && r.params?.['work'] === w.sid);
      if (!s || !route) continue;
      const classes = c.classes.filter((k) => mine.has(k.o));
      if (classes.length) out.set(sid, { c: { ...c, classes }, s, path: route.path.replace(':n', ctx.sectionKey(sid)) });
    }
    return out;
  });
}

/** This site's text page of a chapter (absolute path), or null. */
export function textHref(ctx: SiteCtx, sid: string): string | null {
  const x = open(ctx).get(sid);
  return x ? ctx.base + x.path : null;
}

function label(ctx: SiteCtx, r: RecordingDetail): [string, string] | null {
  if (r.pass) return [String(r.pass.year), String(r.pass.year)];
  const s = r.series_id === null ? undefined : ctx.model.series.get(r.series_id);
  return s ? [s.name || s.label, s.name || s.label] : null;
}

function shard(ctx: SiteCtx, c: FollowChapter): FollowShard {
  const chapters: FollowShard['chapters'] = [];
  const at = new Map<string, number>();
  const index = (sid: string): number => {
    let i = at.get(sid);
    if (i === undefined) {
      const n = chapterName(ctx, { sid, unit: sid, part: 'whole' });
      at.set(sid, (i = chapters.length));
      chapters.push({ h: textHref(ctx, sid), l: [n.en, n.he] });
    }
    return i;
  };
  const classes = c.classes.map((k): FollowClass => {
    const r = ctx.model.rows[k.o] as RecordingDetail;
    return { r: ctx.rowData(r), x: label(ctx, r), v: k.visits.map((v) => [v.s, v.e, v.p, v.reads]), a: k.away.map(([s, sid]) => [s, index(sid)]) };
  });
  return { classes, chapters };
}

/** Every recording's chapters in order of time, over the whole site. */
function writeIndex(ctx: SiteCtx): void {
  if (ctx.shards.has('follow.json') || !open(ctx).size) return;
  const pages: string[] = [];
  const at: FollowIndex['at'] = {};
  for (const { c, s, path } of open(ctx).values()) {
    // The rows of every collection link here by the ids alone (build/texts.ts).
    if (textPage(ctx.model, s) !== ctx.base + path) throw new Error(`${ctx.site.slug}: the text of ${s.sid} is at ${ctx.base + path}, but rows link to ${textPage(ctx.model, s)}`);
    const n = pages.push(ctx.base + path) - 1;
    for (const k of c.classes) {
      const id = (ctx.model.rows[k.o] as RecordingDetail).id;
      // where he enters this chapter: the first visit, and each first visit after he was elsewhere
      let left = -1;
      const l = (at[id] ??= []);
      k.visits.forEach((v, i) => {
        const away = k.away.filter(([s]) => s < v.s).length;
        if (i === 0 || away !== left) l.push([v.s, n]);
        left = away;
      });
    }
  }
  for (const l of Object.values(at)) l.sort((a, b) => a[0] - b[0]);
  ctx.shard('follow', { pages, at } satisfies FollowIndex);
}

const tanyaText: ModuleDef = {
  name: 'site:text',
  pages(route, ctx) {
    writeIndex(ctx);
    const work = String(route.params?.['work']);
    return [...open(ctx)].filter(([, x]) => workOf(ctx, x.s)?.sid === work).map(([sid, x]) => {
      const n = chapterName(ctx, { sid, unit: sid, part: 'whole' });
      return {
        path: x.path,
        vars: { n: ctx.sectionKey(sid) },
        title: { en: `${n.en} · ${FOLLOW.text[0]}`, he: `${n.he} · ${FOLLOW.text[1]}` },
        crumb: t('text'),
        data: sid,
        long: 'text' as const,
      };
    });
  },
  render(page, _route, ctx) {
    const { c, s } = open(ctx).get(page.data as string) as { c: FollowChapter; s: Subject };
    const url = ctx.shard(`text-${page.path.split('/').filter(Boolean).slice(0, 2).join('-')}`, shard(ctx, c));
    const paras = c.paras.map((x) =>
      `<div class="tn-p" id="p${x.p}" data-p="${x.p}"><button type="button" class="tn-pn" aria-expanded="false" aria-label="${esc(FOLLOW.paragraph[0])} ${x.p}"><span>${x.p}</span></button><p>${esc(x.text)}</p></div>`).join('');
    const head = pageHead(ctx, `<span class="ms-bignum">${bigNumber(s.n, '')}</span>${bi(s.label_en, s.label_he)}`, t('text'));
    return `${head}<div class="tn-follow" data-ms-follow="${esc(url)}">
<div class="tn-class"><p data-f-class></p><button type="button" class="ms-btn" data-f-choose>${t('choose')} <span class="ms-n">${c.classes.length}</span></button></div>
<p class="tn-notice" role="note"><strong>${t('noticeLead')}</strong> ${t('notice')}</p>
<div class="tn-textbar"><button type="button" class="ms-btn" data-f-points aria-pressed="true">${t('points')}</button><button type="button" class="ms-btn" data-f-size ${aria('size')}>א<small>א</small></button></div>
<nav class="tn-nums" data-sec-index data-grid data-f-goto ${aria('goTo')}>${c.paras.map((x) => `<a href="#p${x.p}">${x.p}</a>`).join('')}</nav>
<article class="tn-text" dir="rtl" lang="he">${paras}</article>
<p class="ms-note">${t('credit')} (${esc(c.copyright)}, ${esc(c.license)})</p>
<dialog class="tn-sheet" data-f-sheet ${aria('choose')}></dialog>
</div>`;
  },
};
export default tanyaText;
