/**
 * parsha's English shelf (`/parsha/english/`): the selection's English classes (`lang_en`).
 * The top page is an outline by chumash (framework outline.ts, `rootMax` 0): each chumash's
 * count opens `/parsha/english/<chumash>/`, which lists exactly those classes grouped by parsha
 * in Torah order, each parsha a closed group (C2, `p-<parsha>`); each parsha group has its English count and a separate link to the
 * parsha's page (every class on it, all languages). A chumash under 10 English classes stays
 * on the top page under its own heading.
 * Teacher chips and the length chips filter the page; a chumash over 200 classes pages at
 * `page/2/` (none is near 400).
 * params: none.
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { isOutline, outlinePages, renderOutline, trailHtml, type Level, type OutlineAt } from '../../../framework/modules/outline';
import { chunkGroups, durChips, group, PAGE_SIZE, secAllButton, pagePath, pagerHtml, pageTitle, speakerChips, type Chunk, type Paging } from '../../../framework/modules/util';
import { CHUMASHIM, chumashLabel, info, parshiyos, plList, readingHref, type Chumash } from './_lib';

interface EnPage { chunks: Chunk<Sid>[]; paging: Paging; all: RecordingDetail[]; counts: Map<Sid, number>; at: OutlineAt }

const T = {
  title: { en: 'The parsha in English', he: 'הפרשה באנגלית' },
  sub: { en: 'Every English class on the parsha, by chumash and parsha.', he: 'כל השיעורים באנגלית על הפרשה, לפי חומש ופרשה.' },
  byChumash: { en: 'By chumash', he: 'לפי חומש' },
} satisfies Record<string, Bilingual>;

/** The chumash of a row's (first) parsha: one key, or none for a row on no listed parsha. */
function chumashLevel(ctx: SiteCtx): Level {
  const of = new Map(parshiyos(ctx).map((p) => [p.sid, p.chumash]));
  return {
    name: 'book',
    keys: (r) => {
      const c = r.parsha[0] !== undefined ? of.get(r.parsha[0]) : undefined;
      return c ? [c] : [];
    },
    label: (k) => chumashLabel(ctx, k as Chumash),
    title: (k) => {
      const s = ctx.subject(`chumash:${k}`);
      return { en: s?.label_en ?? k, he: s?.label_he ?? k };
    },
    slug: (k) => k,
    order: (a, b) => CHUMASHIM.indexOf(a as Chumash) - CHUMASHIM.indexOf(b as Chumash),
    heading: ctx.b(T.byChumash),
  };
}

/** Band pages for `rows` (classes on listed parshiyos), grouped by parsha in Torah order. */
function bandPages(ctx: SiteCtx, rows: RecordingDetail[], at: OutlineAt): PageSpec[] {
  const used = new Set<string>();
  const groups = parshiyos(ctx).map((p) => {
    const rs = rows.filter((r) => r.parsha[0] === p.sid && !used.has(r.id));
    for (const r of rs) used.add(r.id);
    return { group: p.sid, rows: [...rs].sort((a, b) => (a.speaker_id ?? 1e9) - (b.speaker_id ?? 1e9) || a.o - b.o) };
  }).filter((g) => g.rows.length);
  const counts = new Map(groups.map((g) => [g.group, g.rows.length]));
  const all = groups.flatMap((g) => g.rows);
  const pages = chunkGroups(ctx, groups, PAGE_SIZE);
  return pages.map((chunks, i) => {
    const paging: Paging = { base: at.path, page: i + 1, pages: pages.length, labels: pages.map((cs) => ctx.b(info(ctx, cs[0]?.group as Sid).label)) };
    return { path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data: { chunks, paging, all, counts, at } satisfies EnPage };
  });
}

const english: ModuleDef = {
  name: 'site:english',
  pages(route, ctx) {
    const listed = new Set(parshiyos(ctx).map((p) => p.sid));
    const en = ctx.filter(ctx.rows, { lang_en: true }).filter((r) => r.parsha[0] !== undefined && listed.has(r.parsha[0]));
    return outlinePages(ctx, en, {
      path: route.path,
      title: route.title ?? T.title,
      levels: [chumashLevel(ctx)],
      rootMax: 0,
      leaf: (rows, at) => bandPages(ctx, rows, at),
    });
  },
  render(page, _route, ctx) {
    if (isOutline(page.data)) return renderOutline(ctx, page, pageHead(ctx, ctx.b(T.title), `${ctx.b(T.sub)} ${ctx.statsHtml(page.data.rows, true)}`));
    const { chunks, paging, all, counts, at } = page.data as EnPage;
    const onPage = chunks.flatMap((c) => c.rows);
    const body = chunks.map((c) => {
      const p = info(ctx, c.group);
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      const link = `<p class="pl-band-links"><a class="pl-band-all" href="${esc(readingHref(ctx, [p.sid]))}">${ctx.b({ en: 'Every class on the parsha', he: 'כל השיעורים על הפרשה' })} →</a></p>`;
      return group(`${ctx.b(p.label)}${cont}`, `${link}${plList(ctx, c.rows)}`, { id: `p-${c.group.replace(/^[^:]*:/, '').replace(/[^a-z0-9-]/gi, '-')}`, count: c.rows.length, level: 2, open: chunks.length === 1 && c.rows.length <= 10, cls: 'pl-band' });
    }).join('');
    const playable = onPage.some((r) => r.play);
    const st = ctx.statsHtml(all, true);
    const head = at.label ? `${ctx.b(T.title)} · ${at.label}` : ctx.b(T.title);
    return `<div data-ms-queue>${pageHead(ctx, head, `${ctx.b(T.sub)} ${st}`)}${trailHtml(ctx, at.trail)}<div class="pl-tools">${playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${speakerChips(ctx, onPage)}${durChips(ctx, onPage)}</div><div class="pl-bands" data-ms-filterable${paging.pages > 1 ? ' data-paged-why="Over 200 English classes on this chumash: the parshiyos continue on the next page."' : ''}>${chunks.length > 1 ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : ''}${body}</div></div>${pagerHtml(ctx, paging)}`;
  },
};
export default english;
