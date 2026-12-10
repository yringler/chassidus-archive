/**
 * parsha's English shelf (`/parsha/english/`): the selection's English classes (`lang_en`),
 * grouped by parsha in Torah order; each group heading has its English count and a separate
 * link to the parsha's page (every class on it, all languages).
 * Teacher chips and the length chips filter the page; long lists page at `page/<n>/`.
 * params: none (200 rows a page; the list is under 400 rows, so at most two pages).
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { chunkGroups, durChips, pagePath, pagerHtml, pageSize, pageTitle, speakerChips, type Chunk, type Paging } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { info, parshiyos, plList, readingHref } from './_lib';

interface EnPage { chunks: Chunk<Sid>[]; paging: Paging; all: RecordingDetail[]; counts: Map<Sid, number> }

const T = {
  title: { en: 'The parsha in English', he: 'הפרשה באנגלית' },
  sub: { en: 'Every English class on the parsha, by parsha.', he: 'כל השיעורים באנגלית על הפרשה, לפי הסדר.' },
} satisfies Record<string, Bilingual>;

const english: ModuleDef = {
  name: 'site:english',
  pages(route, ctx) {
    const size = pageSize(route.params ?? {});
    const en = ctx.filter(ctx.rows, { lang_en: true });
    const used = new Set<string>();
    const groups = parshiyos(ctx).map((p) => {
      const rows = en.filter((r) => r.parsha[0] === p.sid && !used.has(r.id));
      for (const r of rows) used.add(r.id);
      return { group: p.sid, rows: [...rows].sort((a, b) => (a.speaker_id ?? 1e9) - (b.speaker_id ?? 1e9) || a.o - b.o) };
    }).filter((g) => g.rows.length);
    const counts = new Map(groups.map((g) => [g.group, g.rows.length]));
    const all = groups.flatMap((g) => g.rows);
    const pages = chunkGroups(ctx, groups, size);
    const title = route.title ?? T.title;
    return pages.map((chunks, i) => {
      const paging: Paging = { base: route.path, page: i + 1, pages: pages.length, labels: pages.map((cs) => ctx.b(info(ctx, cs[0]?.group as Sid).label)) };
      return { path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { chunks, paging, all, counts } satisfies EnPage };
    });
  },
  render(page, _route, ctx) {
    const { chunks, paging, all, counts } = page.data as EnPage;
    const onPage = chunks.flatMap((c) => c.rows);
    const body = chunks.map((c) => {
      const p = info(ctx, c.group);
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      return `<section class="pl-band" data-ch="${p.chumash}"><h2 class="pl-band-h">${ctx.b(p.label)} <span class="ms-n">${num(counts.get(c.group) ?? c.rows.length)}</span>${cont} <a class="pl-band-all" href="${esc(readingHref(ctx, [p.sid]))}">${ctx.b({ en: 'Every class on the parsha', he: 'כל השיעורים על הפרשה' })} →</a></h2>${plList(ctx, c.rows)}</section>`;
    }).join('');
    const playable = onPage.some((r) => r.play);
    const st = ctx.statsHtml(all, true);
    return `<div data-ms-queue>${pageHead(ctx, ctx.b(T.title), `${ctx.b(T.sub)} ${st}`)}<div class="pl-tools">${playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${speakerChips(ctx, onPage)}${durChips(ctx, onPage)}</div><div class="pl-bands" data-ms-filterable>${body}</div></div>${pagerHtml(ctx, paging)}`;
  },
};
export default english;
