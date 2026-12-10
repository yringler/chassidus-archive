/**
 * shelf: a filtered, sorted recording list with facet chips and a title filter.
 * params:
 *   where?: expr            narrows the site's selection
 *   sort?:  "ordinal" | "title" | "duration" | "year" | "year_desc" | "cal" | "class"   (default "class")
 *   chips?: ["l", "sp"]     language and teacher chips (default ["l"])
 *   page_size?: 100         longer lists get /p/2/ … pages and a data shard the chips filter across
 *   by?: "speaker" | "person" | "year" | "genre" | "topic" | "work"
 *        with `:key` in the path: one shelf per value; without it: an index of the values
 *   text_filter?: true
 */
import type { RecordingDetail } from '@tlt/data/types';
import { STRINGS } from '../../shared/i18n';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { bool, calOrder, langChips, numParam, sortInClass, speakerChips, str, yearNum, type Params } from '../util';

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

interface ShelfData { rows: RecordingDetail[]; page: number; pages: number; key: string | null; base: string; all: RecordingDetail[] }

const shelf: ModuleDef = {
  name: 'shelf',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const by = str(p, 'by') as By | undefined;
    if (by !== undefined && !BY.includes(by)) throw new Error(`module shelf: params.by must be one of ${BY.join(', ')}`);
    const hasVar = route.path.includes(':key');
    if (hasVar && !by) throw new Error(`module shelf: path ${route.path} has :key but no params.by`);
    const base = ctx.filter(ctx.rows, p['where']);
    const size = numParam(p, 'page_size', 100);
    const sort = str(p, 'sort') ?? 'class';
    const title = route.title ?? ctx.site.name;
    const paged = (rows: RecordingDetail[], path: string, key: string | null, t: PageSpec['title']): PageSpec[] => {
      const sorted = sortRows(rows, sort);
      const pages = Math.max(1, Math.ceil(sorted.length / size));
      const out: PageSpec[] = [];
      for (let i = 0; i < pages; i++) {
        const data: ShelfData = { rows: sorted.slice(i * size, (i + 1) * size), page: i + 1, pages, key, base: path, all: sorted };
        out.push({ path: i === 0 ? path : `${path}p/${i + 1}/`, vars: key ? { key: key } : {}, title: t, data });
      }
      return out;
    };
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
    if (by) return [{ path: route.path, vars: {}, title, data: null }];
    return paged(base, route.path, null, title);
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const by = str(p, 'by') as By | undefined;
    const data = page.data as ShelfData | null;
    if (!data && by) {
      // Index of the values.
      const g = [...groups(ctx, ctx.filter(ctx.rows, p['where']), by).entries()].sort((a, b) => b[1].length - a[1].length);
      const items = g.map(([k, rows]) => {
        const href = ctx.href('shelf', (q) => q['by'] === by && JSON.stringify(q['where'] ?? null) === JSON.stringify(p['where'] ?? null), { key: urlKey(ctx, by, k) });
        const inner = `<span class="ms-idx-t">${valueHtml(ctx, by, k)}</span> <span class="ms-n">${num(rows.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
      });
      return pageHead(ctx, ctx.b(route.title ?? ctx.site.name)) + `<ul class="ms-index">${items.join('')}</ul>`;
    }
    const d = data as ShelfData;
    const title = d.key && by ? valueHtml(ctx, by, d.key) : ctx.b(route.title ?? ctx.site.name);
    const chips = (Array.isArray(p['chips']) ? p['chips'] : ['l']) as string[];
    let chipHtml = '';
    if (chips.includes('l')) chipHtml += langChips(ctx, d.all);
    if (chips.includes('sp') && by !== 'speaker') chipHtml += speakerChips(ctx, d.all);
    const filter = bool(p, 'text_filter', true) && d.all.length > 10
      ? `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="${esc(ctxText('filterPlaceholder'))}" data-he-placeholder="${esc(ctxText('filterPlaceholder', 1))}"></label>`
      : '';
    let shardAttr = '';
    if (d.pages > 1) {
      const name = `shelf-${d.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}`;
      const url = ctx.shard(name, d.all.map((r) => ctx.rowData(r)));
      shardAttr = ` data-ms-shard="${esc(url)}"`;
    }
    const pager = d.pages > 1 ? pagerHtml(ctx, d) : '';
    return `${pageHead(ctx, title, ctx.statsHtml(d.all, true))}<div class="ms-tools-row">${chipHtml}${filter}</div><div class="ms-shelf" data-ms-filterable${shardAttr} data-ms-queue>${ctx.list(d.rows)}</div>${pager}`;
  },
};

function ctxText(k: keyof typeof STRINGS, i = 0): string {
  return STRINGS[k][i as 0 | 1];
}

function pagerHtml(ctx: SiteCtx, d: ShelfData): string {
  const href = (n: number) => ctx.base + (n === 1 ? d.base : `${d.base}p/${n}/`);
  const links: string[] = [];
  for (let n = 1; n <= d.pages; n++) {
    links.push(n === d.page ? `<span aria-current="page">${n}</span>` : `<a href="${esc(href(n))}">${n}</a>`);
  }
  return `<nav class="ms-pager" data-ms-pager aria-label="pages"><span class="ms-pager-k">${ctx.t('page')}</span> ${links.join(' ')}</nav>`;
}
export default shelf;
