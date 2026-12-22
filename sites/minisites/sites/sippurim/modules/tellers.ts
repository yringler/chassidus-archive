/**
 * sippurim's tellers. Without a path var: the tellers as cards (the Rebbe's own stories, which
 * carry no speaker, link to `rebbe`). With `:speaker`: one teller's stories as a course, one
 * part per HM shelf (a Rebbe, or a numbered series), in series order, 200 a page.
 * A teller with over 400 stories (Reb Yosef Wineberg's Toldos v'Sippurim, ~400) gets an outline
 * instead (AGENTS.md "Pagination and counts"): by the person the story is about (the first Rebbe of
 * the chain it names), each linking to `/tellers/:speaker/<person>/` with exactly those stories;
 * persons with under 10 stories stay inline.
 * Tellers with fewer than `min` stories, and stories whose teller the data does not name, are listed under the cards.
 * params: rebbe_href?: "/rebbe/" (the card for the speaker-less stories); notes?: {"<id>": {he,en}};
 *         min?: 3 (a teller with fewer stories gets no page);
 *         outline?: levels (default: the person a story is about)
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { isOutline, outlineHtml, outlineLevels, outlinePages, trailHtml, type Level, type OutlineAt } from '../../../framework/modules/outline';
import { bySpeaker, chunkGroups, group, INDEX_MIN, langChips, numParam, pagePath, PAGE_SIZE, str, type Params } from '../../../framework/modules/util';
import { byLeaf, chainIndex, collectionLabel, groupPage, listHtml, mainPerson, pageGroups, renderGroups, shardName, storyStats, tellers as tellerRows, textFilter, UNNAMED, type GroupPage } from './lib';

/** The person a story is about (lib.mainPerson), in chain order: a teller's outline level. */
function personLevel(ctx: SiteCtx): Level {
  return {
    name: 'person',
    keys: (r) => {
      const k = mainPerson(r);
      return k ? [k] : [];
    },
    label: (k) => ctx.subjectHtml(k),
    title: (k) => {
      const s = ctx.subject(k);
      return { he: s?.label_he ?? s?.label_en ?? k, en: s?.label_en ?? s?.label_he ?? k };
    },
    slug: (k) => ctx.sectionKey(k).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    order: (a, b) => chainIndex(a) - chainIndex(b) || a.localeCompare(b),
  };
}

type TellerPage = GroupPage & { at: OutlineAt };

/** The route that builds the teller pages (its `min` decides who has one). */
export function pageRoute(ctx: SiteCtx) {
  return ctx.routes.find((r) => r.module === 'site:tellers' && r.path.includes(':speaker'));
}

const tellers: ModuleDef = {
  name: 'site:tellers',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'המספרים', en: 'Storytellers' } }];
    return bySpeaker(ctx.rows)
      .filter(([id, rs]) => id !== null && rs.length >= numParam(p, 'min', 3))
      .flatMap(([id, rs]) => {
        const sp = ctx.speakerPair(id);
        const title = { he: sp?.[0] ?? String(id), en: sp?.[1] ?? sp?.[0] ?? String(id) };
        return outlinePages(ctx, rs, {
          path: route.path.replace(':speaker', String(id)),
          title,
          vars: { speaker: String(id) },
          levels: outlineLevels(ctx, p, [personLevel(ctx)]),
          leaf: (rows, at) => pageGroups(ctx, at.path, at.title, at.vars, byLeaf(ctx, rows), PAGE_SIZE).map((pg) => ({ ...pg, data: { ...pg.data, at } satisfies TellerPage })),
        });
      });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const notes = (p['notes'] ?? {}) as Record<string, Bilingual>;
    if (!route.path.includes(':speaker')) {
      const min = numParam(pageRoute(ctx)?.params ?? {}, 'min', 3);
      const all = tellerRows(ctx.rows);
      const few = all.filter(([k, rs]) => typeof k === 'number' && rs.length < min).flatMap(([, rs]) => rs);
      const none = all.find(([k]) => k === 'none')?.[1] ?? [];
      const card = ([k, rs]: (typeof all)[number]) => {
        const href = k === 'rebbe' ? (str(p, 'rebbe_href') ? ctx.base + (str(p, 'rebbe_href') as string) : null) : ctx.href('site:tellers', () => true, { speaker: String(k) });
        const name = k === 'rebbe' ? ctx.b({ en: 'The Rebbe, in his own voice', he: 'הרבי, בקולו' }) : ctx.speakerHtml(k as number);
        const sub = k === 'rebbe' ? `<span class="sp-card-sub" dir="auto">${esc(collectionLabel(ctx, rs[0] as never) ?? '')}</span>` : '';
        const note = notes[k === 'rebbe' ? 'null' : String(k)] ? `<span class="sp-card-note">${ctx.b(notes[k === 'rebbe' ? 'null' : String(k)])}</span>` : '';
        const inner = `<span class="sp-card-t">${name}</span>${sub}${note}<span class="sp-card-n">${storyStats(ctx, rs)}</span>`;
        return `<li class="sp-card">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      };
      const cards = all.filter(([k, rs]) => k !== 'none' && (k === 'rebbe' || rs.length >= min)).map(card);
      const rest = group(ctx.b({ en: 'One or two stories each', he: 'סיפור או שניים לכל אחד' }), listHtml(ctx, few), { open: false, count: few.length, id: 'few' })
        + group(ctx.b(UNNAMED), listHtml(ctx, none), { open: false, count: none.length, id: 'unnamed' });
      return pageHead(ctx, ctx.b(route.title ?? { he: 'המספרים', en: 'Storytellers' }), storyStats(ctx, ctx.rows)) + `<ul class="sp-cards">${cards.join('')}</ul>${rest}`;
    }
    const id = page.vars['speaker'] as string;
    const note = notes[id] ? `<p class="sp-intro">${ctx.b(notes[id])}</p>` : '';
    if (isOutline(page.data)) {
      const o = page.data;
      return `${pageHead(ctx, ctx.speakerHtml(Number(id)), storyStats(ctx, o.rows))}${note}${outlineHtml(ctx, o)}`;
    }
    const d = page.data as TellerPage;
    const sub = d.at.trail.length > 0;
    // The teller's shelves as chips that jump to them.
    const pages = chunkGroups(ctx, d.groups.map((g, n) => ({ group: n, rows: g.rows })), PAGE_SIZE);
    // On one page with more than INDEX_MIN groups the build's section index lists them already.
    const jump = d.groups.length > 1 && !(pages.length === 1 && d.groups.length > INDEX_MIN)
      ? `<nav class="sp-jump" aria-label="shelves"><ul>${d.groups.map((g, n) => `<li><a class="sp-chip" href="${esc(`${ctx.base}${pagePath(d.paging.base, groupPage(pages, n))}#${g.anchor ?? ''}`)}">${g.title} <span class="ms-n">${g.rows.length}</span></a></li>`).join('')}</ul></nav>`
      : '';
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${d.all.length > 10 ? textFilter(ctx) : ''}</div>`;
    const title = sub ? `${ctx.speakerHtml(Number(id))} <span class="ms-sep" aria-hidden="true">·</span> ${d.at.label ?? ''}` : ctx.speakerHtml(Number(id));
    return `${pageHead(ctx, title, storyStats(ctx, d.all))}${sub ? trailHtml(ctx, d.at.trail) : note}${jump}${tools}${renderGroups(ctx, d, { shard: shardName(`${d.at.path}`), headings: true })}`;
  },
};
export default tellers;
