/**
 * sippurim's helpers (not a module: no route names it). Rows here differ from the framework's
 * in one way (sippurim.md acceptance): a story with no speaker, the Rebbe's own clips from
 * farbrengens, shows its HM collection ("קול רבינו · סיפורים") where the teller would be, so
 * the row and the player never show a blank. Everything else is the framework's row.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { ROW_LABELS, type SiteCtx } from '../../../build/context';
import { renderRow, type RowData } from '../../../framework/shared/row';
import { esc, toHtml } from '../../../framework/shared/vnode';
import { chunkGroups, INDEX_MIN, pagePath, pagerHtml, pageTitle, secId, sections, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';

export type Row = RecordingDetail;

/** "קול רבינו · סיפורים": the HM path without its library root and its leaf (the leaf is the person). */
export function collectionLabel(ctx: SiteCtx, r: Row): string | null {
  const p = r.hm_paths[0];
  if (!p || p.length < 2) return null;
  const mid = p.length > 2 ? p.slice(1, -1) : p.slice(-1);
  const t = mid.map((id) => ctx.model.hmCats.get(id)?.title ?? '').filter(Boolean);
  return t.length ? t.join(' · ') : null;
}

export function rowData(ctx: SiteCtx, r: Row, x?: [string, string] | null): RowData {
  const d = ctx.rowData(r, x);
  if (!d.s) {
    const c = collectionLabel(ctx, r);
    if (c) d.s = [c, null];
  }
  return d;
}

export function rowHtml(ctx: SiteCtx, r: Row, x?: [string, string] | null): string {
  return toHtml(renderRow(rowData(ctx, r, x), ROW_LABELS));
}

/** A playable list (the framework's markup), rows from rowHtml. */
export function listHtml(ctx: SiteCtx, rows: Row[], x?: (r: Row, i: number) => [string, string] | null): string {
  if (!rows.length) return '';
  return `<ul class="ms-list${rows.length > 12 ? ' ms-list-c' : ''}" data-ms-list>${rows.map((r, i) => rowHtml(ctx, r, x ? x(r, i) : null)).join('')}</ul>`;
}

export function playAllBar(ctx: SiteCtx, rows: Row[], shuffle = false): string {
  if (!rows.some((r) => r.play) || rows.length < 2) return '';
  return `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button>${shuffle ? `<button type="button" class="ms-btn ms-btn-quiet" data-ms-shuffle>${ctx.t('shuffle')}</button>` : ''}</div>`;
}

/** Hours, minutes of a list. */
export function minutes(rows: Row[]): number {
  return Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 60);
}

/** A stable pseudo-random number in [0, 1) from a string (build-time picks that stay put between builds). */
export function rand(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * A story told in parts: the title's stem and part number (`RecordingDetail.title_part`, from a
 * trailing `#2` or `Part 2`, parsed upstream), or null for a story in one part.
 */
export function storyPart(r: Row): { stem: string; n: number } | null {
  return r.title_part ? { stem: r.title_part.stem, n: r.title_part.n } : null;
}

/**
 * Story order inside a group: the HM class order (Wineberg's person categories hold the
 * numbered series in order, so #1, #2, #3 sit together), then the part number.
 */
export function storyOrder(rows: Row[]): Row[] {
  const uid = (r: Row) => r.units[0]?.uid ?? -1;
  const ord = (r: Row) => r.units[0]?.ord ?? 1e6;
  return [...rows].sort((a, b) => {
    if (uid(a) === uid(b)) return ord(a) - ord(b) || (storyPart(a)?.n ?? 0) - (storyPart(b)?.n ?? 0) || a.o - b.o;
    return uid(a) - uid(b);
  });
}

export interface Group { key: string; title: string; rows: Row[]; anchor?: string }
export interface GroupPage { chunks: Chunk<number>[]; paging: Paging; all: Row[]; groups: Group[] }

/** Splits titled groups over pages (the framework's paging: page 1 at the path, then page/n/). */
export function pageGroups(ctx: SiteCtx, path: string, title: { he: string; en: string }, vars: Record<string, string>, groups0: Group[], size: number) {
  // Many groups of one story each (a teller's one-story series): those stories go together in one
  // group at the end, so the page is a few groups and not dozens of one-row ones (R5, check:heights).
  const singles = groups0.filter((g) => g.rows.length === 1);
  const groups = groups0.length > INDEX_MIN && singles.length >= 6
    ? [...groups0.filter((g) => g.rows.length > 1), { key: 'singles', anchor: 'singles', title: '<span class="ui-en">One story each</span><span class="ui-he" lang="he" dir="rtl">סיפור אחד בכל אחד</span>', rows: singles.flatMap((g) => g.rows) }]
    : groups0;
  const pages = chunkGroups(ctx, groups.map((g, n) => ({ group: n, rows: g.rows })), size);
  const all = groups.flatMap((g) => g.rows);
  const labels = pages.map((c) => (groups.length > 1 && c[0] ? (groups[c[0].group]?.title ?? '') : ''));
  return pages.map((chunks, i) => ({
    path: pagePath(path, i + 1),
    vars,
    title: pageTitle(title, i + 1),
    data: { chunks, paging: { base: path, page: i + 1, pages: pages.length, labels }, all, groups } satisfies GroupPage,
  }));
}

/** Where a group starts (page number), for chips that jump to it. */
export function groupPage(pages: Chunk<number>[][], n: number): number {
  const i = pages.findIndex((c) => c.some((x) => x.group === n && !x.cont));
  return i < 0 ? 1 : i + 1;
}

/**
 * The groups of one page as sections (class ms-sub, so a chip or the title filter hides an
 * empty one), with a data shard of every row when the list is paged, so filters search all pages.
 */
export function renderGroups(ctx: SiteCtx, d: GroupPage, opts: { x?: (r: Row) => [string, string] | null; shard?: string; headings?: boolean; shuffle?: boolean } = {}): string {
  const headings = opts.headings ?? d.groups.length > 1;
  const xf = opts.x ? (r: Row) => (opts.x as (r: Row) => [string, string] | null)(r) : undefined;
  // Two or more titled groups: collapsible groups with an index (closed over 20 rows).
  const secs: Sec[] = d.chunks.map((c): Sec => {
    const g = d.groups[c.group] as Group;
    const id = g.anchor ? (c.cont ? `${g.anchor}-c` : g.anchor) : secId('g-', `${g.key}${c.cont ? '-c' : ''}`);
    return { id, label: `${g.title}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`, count: c.rows.length, body: listHtml(ctx, c.rows, xf) };
  });
  const why = d.paging.pages > 1 && d.paging.page === 1
    ? `<p class="ms-note" data-paged-why><span class="ui-en">${d.all.length} stories, 200 a page: a group that crosses the page break is marked (continued).</span><span class="ui-he" lang="he" dir="rtl">${d.all.length} סיפורים, 200 בעמוד: קבוצה שעוברת לעמוד הבא מסומנת (המשך).</span></p>`
    : '';
  // One long group (a teller's stories of one rebbe): runs of 20 in closed groups, the runs as the index.
  const one = d.chunks.length === 1 ? d.chunks[0]! : null;
  if (one && one.rows.length > 20 && d.paging.pages === 1) {
    const runs: Sec[] = [];
    for (let i = 0; i < one.rows.length; i += 20) {
      const rs = one.rows.slice(i, i + 20);
      runs.push({ id: `p-${i + 1}`, label: `${i + 1}–${i + rs.length}`, count: rs.length, body: listHtml(ctx, rs, xf) });
    }
    const g = d.groups[one.group] as Group;
    const head = headings ? `<h2 class="sp-group-h">${g.title} <span class="ms-n">${g.rows.length}</span></h2>` : '';
    const rows = one.rows;
    return `${why}<div class="sp-list" data-ms-filterable data-ms-queue>${playAllBar(ctx, rows, opts.shuffle)}${head}${sections(ctx, runs, { index: 'list' })}</div>${pagerHtml(ctx, d.paging)}`;
  }
  const body = headings && secs.length > 1 ? sections(ctx, secs, { index: 'auto' }) : d.chunks
    .map((c) => {
      const g = d.groups[c.group] as Group;
      const id = g.anchor && !c.cont ? ` id="${esc(g.anchor)}"` : '';
      const h = headings ? `<h2 class="sp-group-h"${id}>${g.title}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ` <span class="ms-n">${g.rows.length}</span>`}</h2>` : '';
      return `<section class="ms-sub sp-group">${h}${listHtml(ctx, c.rows, opts.x ? (r) => (opts.x as (r: Row) => [string, string] | null)(r) : undefined)}</section>`;
    })
    .join('');
  let shard = '';
  if (d.paging.pages > 1 && opts.shard) {
    const url = ctx.shard(opts.shard, d.all.map((r) => rowData(ctx, r, opts.x ? opts.x(r) : null)));
    shard = ` data-ms-shard="${esc(url)}"`;
  }
  const rows = d.chunks.flatMap((c) => c.rows);
  return `${why}<div class="sp-list" data-ms-filterable data-ms-queue${shard}>${playAllBar(ctx, rows, opts.shuffle)}${body}</div>${pagerHtml(ctx, d.paging)}`;
}

/** The title filter of the framework's shelf. */
export function textFilter(ctx: SiteCtx): string {
  return `<label class="ms-textfilter"><span class="ms-vh">${ctx.t('filter')}</span><input type="search" data-ms-textfilter placeholder="Filter by title" data-he-placeholder="סינון לפי כותרת"></label>`;
}

export function shardName(path: string): string {
  return `sp-${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}`;
}

// --- groupings -----------------------------------------------------------------------

/** The lineage, Baal Shem Tov to the Rebbe (the home page's chain, and group order everywhere). */
export const CHAIN = [
  'person:baal_shem_tov', 'person:maggid', 'person:admur_hazaken', 'person:admur_haemtzai', 'person:tzemach_tzedek',
  'person:maharash', 'person:rashab', 'person:rayatz', 'person:rebbe',
];

export function chainIndex(sid: string): number {
  const i = CHAIN.indexOf(sid);
  return i < 0 ? 100 : i;
}

/** The person a story is filed under: the first link of the chain it names, else its first person. */
export function mainPerson(r: Row): string | null {
  const inChain = r.persons.filter((p) => CHAIN.includes(p)).sort((a, b) => chainIndex(a) - chainIndex(b));
  return inChain[0] ?? r.persons[0] ?? null;
}

/** Bilingual "Other stories". */
export const OTHER = { en: 'Other stories', he: 'סיפורים נוספים' };

/** Groups by the person a story is about, in chain order, then by size; stories about no one last. */
export function byPerson(ctx: SiteCtx, rows: Row[], anchors = false): Group[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const k = mainPerson(r) ?? '';
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] === '' ? 1 : 0) - (b[0] === '' ? 1 : 0) || chainIndex(a[0]) - chainIndex(b[0]) || b[1].length - a[1].length)
    .map(([k, rs]) => ({ key: k || 'other', title: k ? ctx.subjectHtml(k) : ctx.b(OTHER), rows: storyOrder(rs), ...(anchors ? { anchor: `p-${k ? ctx.sectionKey(k) : 'other'}` } : {}) }));
}

/** Groups by teller: the speaker, or for the Rebbe's own clips their HM collection. Largest first. */
export function byTeller(ctx: SiteCtx, rows: Row[]): Group[] {
  const m = new Map<string, Row[]>();
  for (const r of rows) {
    const k = r.speaker_id !== null ? `s${r.speaker_id}` : `c${collectionLabel(ctx, r) ?? ''}`;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([k, rs]) => {
      const r0 = rs[0] as Row;
      const title = r0.speaker_id !== null ? ctx.speakerHtml(r0.speaker_id) : `<span dir="auto">${esc(collectionLabel(ctx, r0) ?? '')}</span>`;
      return { key: k, title, rows: storyOrder(rs) };
    });
}

/** Groups by HM leaf category (a teller's own shelves: one per Rebbe, or one per numbered series). */
export function byLeaf(ctx: SiteCtx, rows: Row[]): Group[] {
  const m = new Map<number, Row[]>();
  for (const r of rows) {
    const p = r.hm_paths[0];
    const leaf = p?.[p.length - 1] ?? -1;
    m.set(leaf, [...(m.get(leaf) ?? []), r]);
  }
  // The publisher's order of the shelves: the number their titles start with (`HmCategory.no`).
  const no = (id: number) => ctx.model.hmCats.get(id)?.no ?? 1e6;
  const dominant = (rs: Row[]) => Math.min(...rs.map((r) => chainIndex(mainPerson(r) ?? '')));
  return [...m.entries()]
    .map(([id, rs]) => ({ id, rs, t: ctx.model.hmCats.get(id)?.title ?? '' }))
    .sort((a, b) => dominant(a.rs) - dominant(b.rs) || no(a.id) - no(b.id) || a.t.localeCompare(b.t))
    .map(({ id, rs, t }) => ({ key: String(id), title: `<span dir="auto">${esc(t || String(id))}</span>`, rows: storyOrder(rs), anchor: `c${id}` }));
}

/** A story's topics as a row label (the Rebbe's stories), English labels where there are any. */
export function topicLabel(ctx: SiteCtx, r: Row, max = 3): [string, string] | null {
  const ts = r.topics.slice(0, max).map((t) => ctx.subject(t)).filter((s) => s !== undefined);
  if (!ts.length) return null;
  return [ts.map((s) => s.label_en ?? s.label_he ?? s.slug).join(' · '), ts.map((s) => s.label_he ?? s.label_en ?? s.slug).join(' · ')];
}

/** Bilingual "n stories · h hours" (stories, not the framework's "recordings"). */
export function storyStats(ctx: SiteCtx, rows: Row[]): string {
  const n = rows.length;
  const st = ctx.stats(rows);
  const nn = n.toLocaleString('en-US');
  const parts = [`${nn} ${n === 1 ? '<span class="ui-en">story</span><span class="ui-he" lang="he" dir="rtl">סיפור</span>' : '<span class="ui-en">stories</span><span class="ui-he" lang="he" dir="rtl">סיפורים</span>'}`];
  if (st.h >= 1) parts.push(`${st.h.toLocaleString('en-US')} <span class="ui-en">hours</span><span class="ui-he" lang="he" dir="rtl">שעות</span>`);
  else if (rows.length) parts.push(`${minutes(rows)} <span class="ui-en">minutes</span><span class="ui-he" lang="he" dir="rtl">דקות</span>`);
  return `<span class="ms-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
}
