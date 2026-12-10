/**
 * shelf: a filtered, sorted recording list with facet chips and a title filter.
 * params:
 *   where?: expr            narrows the site's selection
 *   sort?:  "ordinal" | "title" | "duration" | "year" | "year_desc" | "cal" | "class"   (default "class")
 *   chips?: ["l", "sp", "d"] language, teacher and duration chips (default ["l"]; "d": under 20 /
 *                           20–40 / 40–90 / over 90 min, Play all skips what a chip hides)
 *   outline?: ["month", …]  levels for a list over 400 rows (framework/modules/outline.ts; default
 *                           book, part, speaker, series, decade, year, month, day, genre, person,
 *                           album, letter: the first that splits). Up to 400 rows: the full list,
 *                           200 a page (/page/2/), with a data shard the chips and title filter
 *                           search across. (`page_size` is ignored: every list pages at 200.)
 *   by?: "speaker" | "person" | "year" | "genre" | "topic" | "work"
 *        with `:key` in the path: one shelf per value; without it: an index of the values
 *        (200 per page)
 *   text_filter?: true
 */
import type { RecordingDetail } from '@tlt/data/types';
import { STRINGS } from '../../shared/i18n';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../outline';
import { bool, calOrder, chunkGroups, durChips, chunkList, INDEX_SIZE, langChips, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, speakerChips, str, yearNum, type Params } from '../util';

const BY = ['speaker', 'person', 'year', 'genre', 'topic', 'work'] as const;
type By = (typeof BY)[number];

function sortRows(rows: RecordingDetail[], sort: string): RecordingDetail[] {
  const r = [...rows];
  const yr = (x: RecordingDetail) => yearNum(x.year[0] ?? '') ?? 0;
  switch (sort) {
    case 'ordinal': return r;
    case 'title': return r.sort((a, b) => a.title.localeCompare(b.title, 'he'));
    case 'duration': return r.sort((a, b) => (b.duration_s ?? 0) - (a.duration_s ?? 0));
    case 'year': return r.sort((a, b) => yr(a) - yr(b) || a.o - b.o);
    case 'year_desc': return r.sort((a, b) => yr(b) - yr(a) || a.o - b.o);
    case 'cal': return r.sort((a, b) => Math.min(...a.cal.map(calOrder), 1e6) - Math.min(...b.cal.map(calOrder), 1e6) || a.o - b.o);
    default: return sortInClass(r);
  }
}

/** Value keys of a row for `by`. */
function keysOf(r: RecordingDetail, by: By): string[] {
  switch (by) {
    case 'speaker': return r.speaker_id === null ? [] : [String(r.speaker_id)];
    case 'person': return r.persons;
    case 'year': return r.year;
    case 'genre': return r.genre;
    case 'topic': return r.topics;
    case 'work': return r.work;
  }
}

function urlKey(ctx: SiteCtx, by: By, k: string): string {
  return by === 'speaker' ? k : ctx.sectionKey(k);
}

function valueHtml(ctx: SiteCtx, by: By, k: string): string {
  return by === 'speaker' ? ctx.speakerHtml(Number(k)) : ctx.subjectHtml(k);
}

function groups(ctx: SiteCtx, rows: RecordingDetail[], by: By): Map<string, RecordingDetail[]> {
  const m = new Map<string, RecordingDetail[]>();
  for (const r of rows) for (const k of keysOf(r, by)) {
    const l = m.get(k) ?? [];
    l.push(r);
    m.set(k, l);
  }
  return m;
}

interface ShelfData { rows: RecordingDetail[]; page: number; pages: number; key: string | null; base: string; all: RecordingDetail[]; trail: Crumb[]; label: string | null; unsplit?: boolean }

const shelf: ModuleDef = {
  name: 'shelf',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const by = str(p, 'by') as By | undefined;
    if (by !== undefined && !BY.includes(by)) throw new Error(`module shelf: params.by must be one of ${BY.join(', ')}`);
    const hasVar = route.path.includes(':key');
    if (hasVar && !by) throw new Error(`module shelf: path ${route.path} has :key but no params.by`);
    const base = ctx.filter(ctx.rows, p['where']);
    const size = pageSize(p);
    const sort = str(p, 'sort') ?? 'class';
    const title = route.title ?? ctx.site.name;
    const levels = outlineLevels(ctx, p);
    const paged = (rows: RecordingDetail[], path: string, key: string | null, t: PageSpec['title']): PageSpec[] =>
      outlinePages(ctx, sortRows(rows, sort), {
        path,
        title: t,
        vars: key ? { key } : {},
        levels,
        stamp: { key },
        leaf: (sorted, at) => {
          const chunks = chunkGroups(ctx, [{ group: 0, rows: sorted }], size);
          const pages = chunks.length;
          const out: PageSpec[] = [];
          for (let i = 0; i < pages; i++) {
            const data: ShelfData = { rows: (chunks[i] ?? []).flatMap((c) => c.rows), page: i + 1, pages, key, base: at.path, all: sorted, trail: at.trail, label: at.label, unsplit: at.unsplit === true };
            out.push({ path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data });
          }
          return out;
        },
      });
    if (by && hasVar) {
      const out: PageSpec[] = [];
      for (const [k, rows] of groups(ctx, base, by)) {
        const uk = urlKey(ctx, by, k);
        const s = by === 'speaker' ? ctx.speakerPair(Number(k)) : null;
        const sub = by === 'speaker' ? { he: s?.[0] ?? k, en: s?.[1] ?? s?.[0] ?? k } : { he: ctx.subject(k)?.label_he ?? k, en: ctx.subject(k)?.label_en ?? ctx.subject(k)?.label_he ?? k };
        out.push(...paged(rows, route.path.replace(':key', uk), k, sub));
      }
      return out;
    }
    if (by) {
      const pages = chunkList([...groups(ctx, base, by).keys()], INDEX_SIZE);
      return pages.map((_, i) => ({ path: pagePath(route.path, i + 1), vars: {}, title: pageTitle(title, i + 1), data: { index: i + 1, pages: pages.length } }));
    }
    return paged(base, route.path, null, title);
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const by = str(p, 'by') as By | undefined;
    if (isOutline(page.data)) return renderOutline(ctx, page);
    const data = page.data as ShelfData | { index: number; pages: number };
    if ('index' in data) {
      if (!by) throw new Error('shelf: index page without params.by');
      const ix = data;
      // Index of the values.
      const g = [...groups(ctx, ctx.filter(ctx.rows, p['where']), by).entries()].sort((a, b) => b[1].length - a[1].length);
      const items = (chunkList(g, INDEX_SIZE)[ix.index - 1] ?? []).map(([k, rows]) => {
        const href = ctx.href('shelf', (q) => q['by'] === by && JSON.stringify(q['where'] ?? null) === JSON.stringify(p['where'] ?? null), { key: urlKey(ctx, by, k) });
        const inner = `<span class="ms-idx-t">${valueHtml(ctx, by, k)}</span> <span class="ms-n">${num(rows.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
      });
      return pageHead(ctx, ctx.b(route.title ?? ctx.site.name)) + `<ul class="ms-index">${items.join('')}</ul>` + pagerHtml(ctx, { base: route.path, page: ix.index, pages: ix.pages });
    }
    const d = data;
    const top = d.key && by ? valueHtml(ctx, by, d.key) : ctx.b(route.title ?? ctx.site.name);
    const title = d.label ? `${top} · ${d.label}` : top;
    const chips = (Array.isArray(p['chips']) ? p['chips'] : ['l']) as string[];
    let chipHtml = '';
    if (chips.includes('l')) chipHtml += langChips(ctx, d.all);
    if (chips.includes('sp') && by !== 'speaker') chipHtml += speakerChips(ctx, d.all);
    if (chips.includes('d')) chipHtml += durChips(ctx, d.all);
    const filter = bool(p, 'text_filter', true) && d.all.length > 10
      ? `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(ctxText('filterPlaceholder'))}" data-he-placeholder="${esc(ctxText('filterPlaceholder', 1))}"></label>`
      : '';
    let shardAttr = '';
    if (d.pages > 1) {
      const name = `shelf-${d.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}`;
      const url = ctx.shard(name, d.all.map((r) => ctx.rowData(r)));
      shardAttr = ` data-ms-shard="${esc(url)}"`;
    }
    const pager = pagerHtml(ctx, { base: d.base, page: d.page, pages: d.pages });
    return `${pageHead(ctx, title, ctx.statsHtml(d.all, true))}${trailHtml(ctx, d.trail, d.unsplit)}<div class="ms-tools-row">${chipHtml}${filter}</div><div class="ms-shelf" data-ms-filterable${shardAttr} data-ms-queue>${ctx.list(d.rows)}</div>${pager}`;
  },
};

function ctxText(k: keyof typeof STRINGS, i = 0): string {
  return STRINGS[k][i as 0 | 1];
}

export default shelf;
