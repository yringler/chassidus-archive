/**
 * niggunim's helpers (not a module). Albums are the HM leaf categories holding the tracks
 * (build/derive.ts), grouped into collections by their parent category; a track with no
 * speaker shows its album ("Nichoach · Vol 10") where the singer would be, in the row and in
 * the player. The duplicate check pairs the Yiddish- and English-library editions of
 * Heichal Negina track by track (niggunim.md [G]).
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { ROW_LABELS, type SiteCtx } from '../../../build/context';
import type { Album } from '../../../build/derive';
import { renderRow, type RowData } from '../../../framework/shared/row';
import { esc, toHtml } from '../../../framework/shared/vnode';

export type Row = RecordingDetail;

export interface Collection { id: number; title: Bilingual; note?: Bilingual; featured?: boolean }
export interface Kind { slug: string; title: Bilingual; cats: number[]; link?: { href: string; label: Bilingual } }

/** Site-wide settings, read once from the home route's params (the other routes point at them). */
export interface Conf {
  collections: Collection[];
  /** Categories that are catalogue lists, not albums (English Library "Heichal Negina - English"). */
  exclude: number[];
  /** [Yiddish edition parent, English edition parent] pairs for the duplicate check. */
  editions: [number, number][];
  kinds: Kind[];
}

export function conf(ctx: SiteCtx): Conf {
  return ctx.cache('ng-conf', () => {
    const h = ctx.routes.find((r) => r.path === '/')?.params ?? {};
    return {
      collections: (h['collections'] ?? []) as Collection[],
      exclude: (h['exclude_albums'] ?? []) as number[],
      editions: (h['editions'] ?? []) as [number, number][],
      kinds: (h['kinds'] ?? []) as Kind[],
    };
  });
}

/** Leading track number of a title: "5 - Nigun L'Shabbos" → 5, "01 - V'Somachta" → 1. */
export function leadNum(t: string): number | null {
  const m = /^\s*(\d{1,3})\s*[-.)]/.exec(t);
  return m ? Number(m[1]) : null;
}

/** Albums with their tracks in order: by leading number when most titles carry one, else HM order. */
export function albums(ctx: SiteCtx): Album[] {
  return ctx.cache('ng-albums', () => {
    const ex = new Set(conf(ctx).exclude);
    return ctx.albums(undefined, 2).filter((a) => !ex.has(a.id)).map((a) => {
      const nums = a.rows.map((r) => leadNum(r.title));
      const most = nums.filter((n) => n !== null).length >= a.rows.length * 0.6;
      if (!most) return a;
      const ord = (r: Row) => r.units.find((u) => u.uid === a.id)?.ord ?? 1e6;
      return { ...a, rows: [...a.rows].sort((x, y) => (leadNum(x.title) ?? 1e6) - (leadNum(y.title) ?? 1e6) || ord(x) - ord(y)) };
    });
  });
}

export function albumById(ctx: SiteCtx): Map<number, Album> {
  return ctx.cache('ng-album-map', () => new Map(albums(ctx).map((a) => [a.id, a])));
}

/** The album a track is filed under (its first leaf category that is an album). */
export function albumOf(ctx: SiteCtx, r: Row): Album | null {
  const m = albumById(ctx);
  for (const p of r.hm_paths) {
    const a = m.get(p[p.length - 1] ?? -1);
    if (a) return a;
  }
  return null;
}

export function collectionOf(ctx: SiteCtx, a: Album): Collection | null {
  return conf(ctx).collections.find((c) => c.id === a.parent?.id || c.id === a.id) ?? null;
}

/** "Nichoach · Vol 10" (the collection's name in the language of the album's own title). */
export function albumLabel(ctx: SiteCtx, a: Album): string {
  const c = collectionOf(ctx, a);
  if (!c || c.id === a.id) return a.title;
  const heb = /[֐-׿]/.test(a.title);
  return `${heb ? c.title.he : c.title.en} · ${a.title}`;
}

export function rowData(ctx: SiteCtx, r: Row, x?: [string, string] | null): RowData {
  const d = ctx.rowData(r, x);
  if (!d.s) {
    const a = albumOf(ctx, r);
    if (a) d.s = [albumLabel(ctx, a), null];
    else {
      // No album (a lone track): its HM category path without the library root.
      const path = (r.hm_paths[0] ?? []).slice(1).map((id) => ctx.model.hmCats.get(id)?.title ?? '').filter(Boolean);
      if (path.length) d.s = [path.slice(-2).join(' · '), null];
    }
  }
  const twin = dupes(ctx).twinOf.get(r.id);
  if (twin?.play) d.a = [...d.a, { u: twin.play.url, m: twin.play.mime }];
  return d;
}

export function rowHtml(ctx: SiteCtx, r: Row, x?: [string, string] | null): string {
  return toHtml(renderRow(rowData(ctx, r, x), ROW_LABELS));
}

export function listHtml(ctx: SiteCtx, rows: Row[], x?: (r: Row, i: number) => [string, string] | null): string {
  if (!rows.length) return '';
  // Compact rows over 12 tracks (owner default, as ctx.list).
  return `<ol class="ms-list ng-tracks${rows.length > 12 ? ' ms-list-c' : ''}" data-ms-list>${rows.map((r, i) => rowHtml(ctx, r, x ? x(r, i) : null)).join('')}</ol>`;
}

export function bar(ctx: SiteCtx, rows: Row[]): string {
  if (!rows.some((r) => r.play) || rows.length < 2) return '';
  return `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button><button type="button" class="ms-btn ng-btn-alt" data-ms-shuffle>${ctx.t('shuffle')}</button></div>`;
}

export function stats(ctx: SiteCtx, rows: Row[]): string {
  const n = rows.length;
  const min = Math.round(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0) / 60);
  const tr = n === 1 ? '<span class="ui-en">track</span><span class="ui-he" lang="he" dir="rtl">ניגון</span>' : '<span class="ui-en">tracks</span><span class="ui-he" lang="he" dir="rtl">ניגונים</span>';
  const time = min >= 120 ? `${Math.round(min / 60)} <span class="ui-en">hours</span><span class="ui-he" lang="he" dir="rtl">שעות</span>` : `${min} <span class="ui-en">min</span><span class="ui-he" lang="he" dir="rtl">דק׳</span>`;
  return `<span class="ms-stats">${n.toLocaleString('en-US')} ${tr} <span class="ms-sep" aria-hidden="true">·</span> ${time}</span>`;
}

/** A stable pseudo-random number in [0, 1) from a string. */
export function rand(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

// --- sleeves --------------------------------------------------------------------------

const HUES = [285, 320, 20, 45, 200];

/** A generated record sleeve: the album's name set large on a colour and pattern from its id. */
export function sleeve(ctx: SiteCtx, a: Album, opts: { big?: boolean; n?: boolean } = {}): string {
  const h = HUES[a.id % HUES.length] as number;
  const pat = Math.floor(a.id / HUES.length) % 4;
  const c = collectionOf(ctx, a);
  const heb = /[֐-׿]/.test(a.title);
  const top = c && c.id !== a.id ? `<span class="ng-sleeve-c" dir="auto">${esc(heb ? c.title.he : c.title.en)}</span>` : '';
  const n = opts.n === false ? '' : `<span class="ng-sleeve-n">${a.rows.length}</span>`;
  return `<span class="ng-sleeve ng-p${pat}${opts.big ? ' ng-sleeve-big' : ''}" style="--h:${h}" aria-hidden="true">${top}<span class="ng-sleeve-t" dir="auto">${esc(a.title)}</span>${n}</span>`;
}

export function albumHref(ctx: SiteCtx, a: Album): string | null {
  return ctx.href('site:album', () => true, { album: String(a.id) });
}

/** A grid of sleeves. */
export function sleeves(ctx: SiteCtx, list: Album[]): string {
  const items = list.map((a) => {
    const href = albumHref(ctx, a);
    const inner = `${sleeve(ctx, a)}<span class="ng-album-t" dir="auto">${esc(a.title)}</span><span class="ng-album-m">${stats(ctx, a.rows)}</span>`;
    return `<li class="ng-album">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
  });
  return items.length ? `<ul class="ng-albums">${items.join('')}</ul>` : '';
}

// --- the duplicate check ------------------------------------------------------------

function close(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return false;
  return Math.abs(a - b) <= Math.max(6, 0.04 * Math.max(a, b));
}

/** Longest ordered alignment of two track lists where matched tracks have about the same length. */
function align(A: Row[], B: Row[]): [Row, Row][] {
  const n = A.length;
  const k = B.length;
  const D: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(k + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= k; j++) {
      const row = D[i] as number[];
      const up = (D[i - 1] as number[])[j] as number;
      const m = close((A[i - 1] as Row).duration_s, (B[j - 1] as Row).duration_s) ? ((D[i - 1] as number[])[j - 1] as number) + 1 : -1;
      row[j] = Math.max(up, row[j - 1] as number, m);
    }
  }
  const out: [Row, Row][] = [];
  let i = n;
  let j = k;
  while (i > 0 && j > 0) {
    const a = A[i - 1] as Row;
    const b = B[j - 1] as Row;
    const here = (D[i] as number[])[j] as number;
    if (close(a.duration_s, b.duration_s) && here === ((D[i - 1] as number[])[j - 1] as number) + 1) {
      out.unshift([a, b]);
      i--;
      j--;
    } else if (((D[i - 1] as number[])[j] as number) >= ((D[i] as number[])[j - 1] as number)) i--;
    else j--;
  }
  return out;
}

export interface Dupes {
  /** Yiddish-edition track id → its English-edition twin. */
  hidden: Map<string, Row>;
  /** English-edition track id → its Yiddish twin (played as a fallback). */
  twinOf: Map<string, Row>;
  /** Sub-collection pairs: [yi album, en album, tracks paired]. */
  pairs: [Album, Album, number][];
}

/**
 * Pairs each Yiddish-edition sub-collection with the English one it aligns best with (at least
 * 40% of the larger), then pairs their tracks in order by length. On the "all", kind and
 * shuffle lists a pair is one row: the English-edition track, with the Yiddish file as fallback.
 */
export function dupes(ctx: SiteCtx): Dupes {
  return ctx.cache('ng-dupes', () => {
    const hidden = new Map<string, Row>();
    const twinOf = new Map<string, Row>();
    const pairs: [Album, Album, number][] = [];
    const all = albums(ctx);
    for (const [yi, en] of conf(ctx).editions) {
      const Y = all.filter((a) => a.parent?.id === yi);
      const E = all.filter((a) => a.parent?.id === en);
      // Best pairs first (by tracks aligned), each sub-collection in one pair at most.
      const cand = Y.flatMap((y) => E.map((e) => ({ y, e, m: align(y.rows, e.rows) })))
        .filter((c) => c.m.length >= Math.max(2, 0.4 * Math.max(c.y.rows.length, c.e.rows.length)))
        .sort((a, b) => b.m.length - a.m.length || a.y.id - b.y.id);
      const used = new Set<number>();
      for (const c of cand) {
        if (used.has(c.y.id) || used.has(c.e.id)) continue;
        used.add(c.y.id);
        used.add(c.e.id);
        let n = 0;
        for (const [a, b] of c.m) {
          if (hidden.has(a.id) || twinOf.has(b.id)) continue;
          hidden.set(a.id, b);
          twinOf.set(b.id, a);
          n++;
        }
        pairs.push([c.y, c.e, n]);
      }
    }
    return { hidden, twinOf, pairs };
  });
}

/** Tracks with each duplicate pair once (and no row twice). */
export function dedupe(ctx: SiteCtx, rows: Row[]): Row[] {
  const { hidden } = dupes(ctx);
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const r of rows) {
    const keep = hidden.get(r.id) ?? r;
    if (seen.has(keep.id)) continue;
    seen.add(keep.id);
    out.push(keep);
  }
  return out;
}

/** Tracks of a set of categories (any leaf on any HM path). */
export function inCats(ctx: SiteCtx, cats: number[]): Row[] {
  const s = new Set(cats);
  return ctx.rows.filter((r) => r.hm_paths.some((p) => s.has(p[p.length - 1] ?? -1)));
}
