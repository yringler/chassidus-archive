/**
 * The Drive's top-level collections (catalog `collection`), with the URL slugs and labels
 * from the `/c/:collection/` route's `params.collections`. A collection the list does not
 * know yet (the Drive keeps growing) still gets a page: slug `c-<n>`, its own name as label.
 * Not a module.
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type SiteCtx } from '../../../build/context';
import { bil, findRoute, langOf } from './lib';

export interface Collection {
  name: string;
  slug: string;
  label: Bilingual | null;
  sub: Bilingual | null;
  rows: RecordingDetail[];
  lang: 'he' | 'yi' | 'en' | null;
  /** Position in the configured list (unknown ones last). */
  rank: number;
}

/** Catalog names differ in quoting (`אנ''ש` / `אנ"ש`). */
export const normName = (s: string): string => s.replace(/''/g, '"').replace(/[״]/g, '"').replace(/\s+/g, ' ').trim();

export function collections(ctx: SiteCtx): Collection[] {
  return ctx.cache('g:collections', () => {
    const route = findRoute(ctx, 'site:collection');
    const conf = (Array.isArray(route?.params?.['collections']) ? route?.params?.['collections'] : []) as Record<string, unknown>[];
    const known = new Map(conf.map((c, i) => [normName(String(c['name'])), { slug: String(c['slug']), label: bil(c['label']), sub: bil(c['sub']), rank: i }]));
    const by = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) {
      const n = normName(r.teacher?.collection ?? '');
      by.set(n, [...(by.get(n) ?? []), r]);
    }
    let extra = 0;
    const out: Collection[] = [];
    for (const [name, rows] of by) {
      const k = known.get(name);
      out.push({ name, slug: k?.slug ?? `c-${++extra}`, label: k?.label ?? null, sub: k?.sub ?? null, rows, lang: langOf(rows), rank: k?.rank ?? 1000 + rows.length });
    }
    return out.sort((a, b) => a.rank - b.rank || b.rows.length - a.rows.length);
  });
}

export function collectionOf(ctx: SiteCtx, r: RecordingDetail): Collection | undefined {
  const n = normName(r.teacher?.collection ?? '');
  return collections(ctx).find((c) => c.name === n);
}

export function collectionTitle(ctx: SiteCtx, c: Collection): string {
  return c.label ? ctx.b(c.label) : `<span dir="auto">${esc(c.name || '—')}</span>`;
}

export function collectionHref(ctx: SiteCtx, c: Collection): string | null {
  return ctx.href('site:collection', () => true, { collection: c.slug });
}
