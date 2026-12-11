/**
 * niggunim's home: a shuffle button over a mix drawn from every album, the collections as
 * walls of record sleeves (the published albums first: owner decision 4), the kinds as chips.
 * params (also read by the other routes through lib.conf):
 *   collections: [{id, title: {he,en}, note?: {he,en}, featured?: true}]   HM parent categories, in order
 *   exclude_albums?: [id]     catalogue lists that are not albums
 *   editions?: [[yi parent, en parent]]   the duplicate check
 *   kinds: [{slug, title: {he,en}, cats: [id], link?: {href, label}}]
 *   mix?: 48                  tracks in the shuffle mix
 *   doors?: [{href, label: {he,en}, sub?: {he,en}}]
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { numParam, secId, sections, type Params, type Sec } from '../../../framework/modules/util';
import { albums, collectionOf, conf, dedupe, inCats, listHtml, rand, sleeves, stats, type Row } from './lib';
import { scopeLabel } from '../../_lib/headline';

const T = {
  shuffle: { en: 'Shuffle', he: 'ערבב ונגן' },
  shuffleNote: { en: 'A mix from every album, one niggun after another.', he: 'תערובת מכל האלבומים, ניגון אחר ניגון.' },
  mix: { en: 'The mix', he: 'התערובת' },
  kinds: { en: 'By kind', he: 'לפי סוג' },
  other: { en: 'More albums', he: 'אלבומים נוספים' },
  featured: { en: 'Published albums', he: 'אלבומים' },
};

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const c = conf(ctx);
    const all = albums(ctx);
    const out: string[] = [];

    // The mix: tracks of two to eight minutes from across the albums, one pair of editions once,
    // songs only (a talk among the niggunim is `audio_kind` talk in the data).
    const n = numParam(p, 'mix', 48);
    const pool = dedupe(ctx, ctx.rows).filter((r) => r.play && (r.duration_s ?? 0) >= 90 && (r.duration_s ?? 1e9) <= 480 && r.audio_kind?.kind !== 'talk');
    const mix: Row[] = [...pool].sort((a, b) => rand(a.id) - rand(b.id)).slice(0, n);
    out.push(`<header class="ms-hero ng-hero"><div class="ng-hero-disc" aria-hidden="true"></div><div class="ng-hero-text"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p>${scopeLabel(ctx)}${stats(ctx, ctx.rows)}</p>
<div class="ng-now" data-ms-queue><button type="button" class="ms-btn ng-shuffle" data-ms-shuffle><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3l4 4-4 4V8h-2.6l-3 4 3 4H17v-3l4 4-4 4v-3h-3.6l-3.4-4.5L6.6 18H3v-2h2.6l3-4-3-4H3V6h3.6L10 10.5 13.4 6H17z"/></svg> ${ctx.b(T.shuffle)}</button>
<p class="ng-now-note">${ctx.b(T.shuffleNote)}</p>
<details class="ng-mix"><summary>${ctx.b(T.mix)} <span class="ms-n">${mix.length}</span></summary>${listHtml(ctx, mix)}</details></div></div></header>`);
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    // Kinds as chips.
    const kinds = c.kinds.map((k) => {
      const href = ctx.href('site:tracks', (q) => q['by'] === 'kind', { kind: k.slug });
      const rows = dedupe(ctx, inCats(ctx, k.cats));
      return rows.length && href ? `<li><a class="ng-chip" href="${esc(href)}">${ctx.b(k.title)} <span class="ms-n">${rows.length}</span></a></li>` : '';
    }).join('');
    if (kinds) out.push(`<section class="ng-kinds"><h2>${ctx.b(T.kinds)}</h2><ul class="ng-chips">${kinds}</ul></section>`);

    const doors = ((p['doors'] ?? []) as { href: string; label: Bilingual; sub?: Bilingual }[]).map((d) => `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}</a></li>`);
    if (doors.length) out.push(`<nav class="ms-doors"><ul>${doors.join('')}</ul></nav>`);

    // Collections as walls of sleeves.
    // Each collection a collapsible group, closed by default (owner default), with an index of collections.
    const placed = new Set<number>();
    const cols: Sec[] = [];
    for (const col of c.collections) {
      const list = all.filter((a) => collectionOf(ctx, a)?.id === col.id);
      if (!list.length) continue;
      list.forEach((a) => placed.add(a.id));
      const rows = dedupe(ctx, list.flatMap((a) => a.rows));
      const id = secId('c-', col.id);
      cols.push({ id, label: ctx.b(col.title), count: list.length, links: `<p class="ms-sub ng-col-n">${stats(ctx, rows)}${col.note ? ` · ${ctx.b(col.note)}` : ''}</p>`, body: sleeves(ctx, list) });
    }
    const rest = all.filter((a) => !placed.has(a.id));
    if (rest.length) cols.push({ id: 'c-other', label: ctx.b(T.other), count: rest.length, body: sleeves(ctx, rest) });
    out.push(`<section class="ng-collections"><h2>${ctx.b({ en: 'Albums', he: 'אלבומים' })}</h2>${sections(ctx, cols, { index: 'auto' })}</section>`);

    return out.join('\n');
  },
};
export default home;
