/**
 * What a module gets when it renders: the site, its selection, the model, and helpers
 * for bilingual chrome, recording rows, links between routes and data shards.
 */
import { isRebbe, type Bilingual, type RecordingDetail, type Subject } from '@tlt/data/types';
import { hours, num } from '../framework/shared/format';
import { STRINGS, type StringKey } from '../framework/shared/i18n';
import { renderRow, type RowData, type RowLabels } from '../framework/shared/row';
import { esc, toHtml } from '../framework/shared/vnode';
import type { RouteConfig, SiteJson } from './config';
import type { Model } from './data';
import { deriveAlbums, deriveEvents, type Album, type DayCopy, type FEvent } from './derive';
import { compile, type EvalEnv, type Expr } from './select';
import { textPages } from './texts';

export { esc };

/** A link with an HTML label (bilingual spans allowed). */
export interface Link { href: string; label: string }
/** One step of a breadcrumb trail: an absolute href (with ctx.base) and an HTML label. */
export type Crumb = Link;

/** Lists of more rows than this get compact rows (`ms-list-c`, DESIGN C9); 12 until 2026-12-14, lowered
 * to 8 so pages of 9–12 two-line rows fit two screens (check:heights, sites/docs/checks.md). */
export const COMPACT_ROWS = 8;

export interface PageSpec {
  /** Site-relative path with the route's vars filled in: `/likkutei-amarim/27/`. */
  path: string;
  vars: Record<string, string>;
  title: Bilingual;
  /** Whatever the module's `pages` wants `render` to have. */
  data?: unknown;
  /**
   * Breadcrumb items above this page, site home first (absolute hrefs). Absent: the build
   * makes one from the page's URL ancestors that are pages. The current page is added last.
   */
  trail?: Crumb[];
  /** Short HTML label of this page in breadcrumbs (default: its title). */
  crumb?: string;
  /** One clear sequence (a month of Hayom Yom): `<main data-long="ordered">`, may run to 4,000 px with a grid on top.
   *  `text`: one continuous text (a chapter of Tanya), as tall as the text is (owner decision #22). */
  long?: 'ordered' | 'text';
  /**
   * The one speaker this page is dedicated to (a teacher's course), for the registry's `speaker_pages`.
   * Not needed when the route has a `:speaker` variable holding the speaker id: the build reads that.
   */
  speaker?: number;
}

export interface ModuleDef {
  name: string;
  /** Concrete pages of a route. A route without `:var` gives one page. */
  pages(route: RouteConfig, ctx: SiteCtx): PageSpec[];
  /** Inner HTML of `<main>`. */
  render(page: PageSpec, route: RouteConfig, ctx: SiteCtx): string;
}

export const ROW_LABELS: RowLabels = {
  play: [...STRINGS.play],
  source: [...STRINGS.source],
  listenAtSource: [...STRINGS.listenAtSource],
  details: [...STRINGS.details],
  download: [...STRINGS.download],
  lang: { he: [...STRINGS.he], yi: [...STRINGS.yi], en: [...STRINGS.en] },
};

/** Bilingual HTML: both spans, CSS picks one. Equal or one-sided values give one span. */
export function bi(en: string | null | undefined, he: string | null | undefined): string {
  const e = en ?? null;
  const h = he ?? null;
  if (e === null && h === null) return '';
  if (e === null || h === null || e === h) return `<span dir="auto">${esc((e ?? h) as string)}</span>`;
  return `<span class="ui-en">${esc(e)}</span><span class="ui-he" lang="he" dir="rtl">${esc(h)}</span>`;
}

export function fillPath(path: string, vars: Record<string, string>): string {
  return path.replace(/:([a-z]+)/g, (_, k: string) => {
    const v = vars[k];
    if (v === undefined) throw new Error(`path ${path}: no value for :${k}`);
    return encodeURIComponent(v);
  });
}

export function pathVars(path: string): string[] {
  return [...path.matchAll(/:([a-z]+)/g)].map((m) => m[1] as string);
}

export class SiteCtx {
  readonly base: string;
  private memo = new Map<string, unknown>();
  /** Data shards written by modules: site-relative file name → JSON value. */
  readonly shards = new Map<string, unknown>();
  /** Other static files written by modules (feeds …): site-relative path → content. */
  readonly files = new Map<string, string | Uint8Array>();
  /** `<link rel="alternate">` entries for every page's head (registered in `pages()`). */
  readonly alternates: { href: string; type: string; title: Bilingual }[] = [];

  constructor(
    readonly site: SiteJson,
    readonly model: Model,
    /** The site's selection: canonical rows in ordinal order. */
    readonly rows: RecordingDetail[],
    readonly env: EvalEnv,
    readonly days: DayCopy[],
    readonly routes: RouteConfig[],
    /** `base` overrides `/<slug>` (the story pages live under /_dev/<module>). */
    readonly opts: { contentDir: string; base?: string },
  ) {
    this.base = opts.base ?? `/${site.slug}`;
  }

  get contentDir(): string {
    return this.opts.contentDir;
  }

  t(key: StringKey): string {
    const [en, he] = STRINGS[key];
    return bi(en, he);
  }

  /** Bilingual from a {he, en} pair. */
  b(x: Bilingual | null | undefined): string {
    return x ? bi(x.en, x.he) : '';
  }

  /** Narrow rows with an expression from a module's params. */
  filter(rows: RecordingDetail[], where: unknown): RecordingDetail[] {
    if (where === undefined || where === null) return rows;
    const p = compile(where as Expr, this.env);
    return rows.filter(p);
  }

  speakerPair(id: number | null): [string | null, string | null] | null {
    if (id === null) return null;
    const s = this.model.speakers.get(id);
    return s ? [s.name_he, s.name_en] : null;
  }

  /** The Rebbe's own row (the Rebbe, Sicha Yomi): shown first and apart, never ranked or counted among the teachers. */
  isRebbe(id: number | null): boolean {
    return id !== null && isRebbe(this.model.speakers.get(id));
  }

  speakerHtml(id: number | null): string {
    const p = this.speakerPair(id);
    return p ? bi(p[1], p[0]) : this.t('noSpeaker');
  }

  subject(sid: string): Subject | undefined {
    return this.model.bySid.get(sid);
  }

  /** Subject label; Hebrew alone when there is no English label (and vice versa). */
  subjectHtml(sid: string): string {
    const s = this.subject(sid);
    if (!s) return `<span dir="auto">${esc(sid)}</span>`;
    return bi(s.label_en, s.label_he) || `<span dir="auto">${esc(s.slug)}</span>`;
  }

  /** The URL segment of a section sid: its numeric or ASCII tail (`27`, `bereishis`), else the subject slug. */
  sectionKey(sid: string): string {
    const tail = sid.slice(sid.lastIndexOf(':') + 1);
    if (/^[A-Za-z0-9_-]+$/.test(tail)) return tail.toLowerCase().replace(/_/g, '-');
    const s = this.subject(sid);
    return (s?.slug ?? tail).split('/').pop() as string;
  }

  archiveUrl(id: string): string {
    return `https://${this.model.site.sites.archive.host}/r/${encodeURIComponent(id)}`;
  }

  rowData(r: RecordingDetail, x?: [string, string] | null): RowData {
    const f = textPages(this.model).get(r.o);
    return {
      id: r.id,
      t: r.title.trim() || r.id,
      s: this.speakerPair(r.speaker_id),
      sp: r.speaker_id,
      d: r.duration_s,
      l: r.l,
      p: r.play ? { u: r.play.url, m: r.play.mime } : null,
      a: r.alts.map((a) => ({ u: a.url, m: a.mime })),
      k: r.link?.url ?? null,
      r: this.archiveUrl(r.id),
      x: x ?? null,
      dl: r.download && r.play !== null,
      ...(this.model.notes.has(r.id) ? { n: this.model.notes.get(r.id) as number } : {}),
      ...(f ? { f } : {}),
      ...(r.section_starts ? { c: r.section_starts.map(({ sid, s }): [string | null, string | null, number] => [this.subject(sid)?.label_en ?? null, this.subject(sid)?.label_he ?? null, s]) } : {}),
    };
  }

  row(r: RecordingDetail, x?: [string, string] | null): string {
    return toHtml(renderRow(this.rowData(r, x), ROW_LABELS));
  }

  /**
   * A playable list: the player's queue is the visible rows of the list, in order.
   * `x` adds an extra label per row (part number, year …). `oneSpeaker`: on a page that is all one speaker's, leave the
   * name off the rows (about 150 bytes each); the list carries it once in `data-by` for the player (client rowLite).
   * Ignored when the rows do not all have the same speaker. `z`: only a part of a row, from second to second (RowData.z).
   */
  list(rows: RecordingDetail[], opts: { z?: (r: RecordingDetail) => [number, number] | undefined; x?: (r: RecordingDetail, i: number) => [string, string] | null; cls?: string; toolbar?: boolean; oneSpeaker?: boolean } = {}): string {
    if (!rows.length) return '';
    const first = rows[0]?.speaker_id ?? null;
    const by = opts.oneSpeaker && first !== null && rows.every((r) => r.speaker_id === first) ? this.speakerPair(first) : null;
    const items = rows.map((r, i) => {
      const z = opts.z?.(r);
      const d = { ...this.rowData(r, opts.x ? opts.x(r, i) : null), ...(z ? { z } : {}) };
      return toHtml(renderRow(by ? { ...d, s: null } : d, ROW_LABELS));
    }).join('');
    const playable = rows.some((r) => r.play);
    const bar = opts.toolbar !== false && playable && rows.length > 1
      ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${this.t('playAll')}</button></div>`
      : '';
    const compact = rows.length > COMPACT_ROWS ? ' ms-list-c' : '';
    return `<div class="ms-listwrap">${bar}<ul class="ms-list${compact}${opts.cls ? ` ${esc(opts.cls)}` : ''}" data-ms-list${by ? ` data-by="${esc(JSON.stringify(by))}"` : ''}>${items}</ul></div>`;
  }

  /** `speakers`: distinct teachers; the Rebbe is not one of them. */
  stats(rows: RecordingDetail[]): { n: number; h: number; speakers: number } {
    let s = 0;
    const sp = new Set<number>();
    for (const r of rows) {
      s += r.duration_s ?? 0;
      if (r.speaker_id !== null && !r.rebbe_speaks) sp.add(r.speaker_id);
    }
    return { n: rows.length, h: hours(s), speakers: sp.size };
  }

  /** "12 recordings · 8.5 hours" */
  statsHtml(rows: RecordingDetail[], withSpeakers = false): string {
    const st = this.stats(rows);
    const parts = [`${num(st.n)} ${st.n === 1 ? this.t('recording') : this.t('recordings')}`];
    if (st.h > 0) parts.push(`${num(st.h)} ${this.t('hours')}`);
    if (withSpeakers && st.speakers > 0) parts.push(`${num(st.speakers)} ${this.t('speakers')}`);
    return `<span class="ms-stats">${parts.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</span>`;
  }

  /**
   * Absolute path of a page of another route: the first route of `module` whose params
   * pass `match`, with `vars` filled in. Null when there is none (the caller leaves the link out).
   */
  href(module: string, match: (params: Record<string, unknown>) => boolean = () => true, vars: Record<string, string> = {}): string | null {
    // Of the routes whose vars are all given, the one that uses the most of them wins
    // (so `/d/:cal/` beats a var-less `/` of the same module); ties go to the first listed.
    let best: RouteConfig | null = null;
    let bestN = -1;
    for (const r of this.routes) {
      if (r.module !== module || !match(r.params ?? {})) continue;
      const need = pathVars(r.path);
      if (!need.every((k) => vars[k] !== undefined)) continue;
      if (need.length > bestN) {
        best = r;
        bestN = need.length;
      }
    }
    return best ? this.base + fillPath(best.path, vars) : null;
  }

  /** Writes `/<slug>/_/data/<name>.json` and returns its URL. */
  shard(name: string, value: unknown): string {
    this.shards.set(`${name}.json`, value);
    return `${this.base}/_/data/${name}.json`;
  }

  /**
   * Writes a non-HTML static file under the site, e.g. `ctx.file('/feed.xml', xml)` →
   * `dist/mini/<slug>/feed.xml`, and returns its URL. Paths are site-relative, start with `/`, hold
   * `[a-z0-9._/-]` only, have an extension and may not be `.html` (pages come from routes) or sit
   * under `/_/` (the build's own files). Writing one path twice fails.
   */
  file(path: string, content: string | Uint8Array): string {
    if (!/^\/[a-z0-9][a-z0-9._/-]*\.[a-z0-9]+$/.test(path) || path.includes('..') || path.includes('//') || /\.html?$/.test(path) || path.startsWith('/_/'))
      throw new Error(`${this.site.slug}: ctx.file("${path}"): expected a site-relative path like /feed.xml (no .html, nothing under /_/)`);
    if (this.files.has(path)) throw new Error(`${this.site.slug}: ctx.file("${path}") written twice`);
    this.files.set(path, content);
    return this.base + path;
  }

  /**
   * Adds `<link rel="alternate" type="…" href="…" title="…">` to the head of every page of the
   * site (a podcast or RSS feed). Call it from a module's `pages()`: all pages() run before any page
   * is written. `href` is a site-relative path (`/feed.xml`) or an absolute URL.
   */
  alternate(href: string, type: string, title: Bilingual): void {
    const h = href.startsWith('/') ? this.base + href : href;
    if (!this.alternates.some((a) => a.href === h)) this.alternates.push({ href: h, type, title });
  }

  events(where?: unknown): FEvent[] {
    const k = `events:${JSON.stringify(where ?? null)}`;
    if (!this.memo.has(k)) this.memo.set(k, deriveEvents(this.filter(this.rows, where), this.model));
    return this.memo.get(k) as FEvent[];
  }

  albums(where?: unknown, min = 2): Album[] {
    const k = `albums:${JSON.stringify(where ?? null)}:${min}`;
    if (!this.memo.has(k)) this.memo.set(k, deriveAlbums(this.filter(this.rows, where), this.model, min));
    return this.memo.get(k) as Album[];
  }

  /** Memoised per-site computation shared between a module's pages() and render(). */
  cache<T>(key: string, f: () => T): T {
    if (!this.memo.has(key)) this.memo.set(key, f());
    return this.memo.get(key) as T;
  }
}

/** A heading with an optional bilingual subtitle and stats line. */
export function pageHead(ctx: SiteCtx, title: string, sub?: string): string {
  return `<header class="ms-pagehead"><h1>${title}</h1>${sub ? `<p class="ms-sub">${sub}</p>` : ''}</header>`;
}

/**
 * `extra` (a line under the heading of a page a module renders) right after the page head (pageHead: `<header class="ms-pagehead">`
 * … `</header>`), or before everything when the page has none.
 */
export function afterPageHead(html: string, extra: string): string {
  const open = html.indexOf('<header class="ms-pagehead">');
  const close = open < 0 ? -1 : html.indexOf('</header>', open);
  if (close < 0) return extra + html;
  const at = close + '</header>'.length;
  return html.slice(0, at) + extra + html.slice(at);
}

/** Prev / next links between sibling pages. */
export function prevNext(ctx: SiteCtx, prev: { href: string; label: string } | null, next: { href: string; label: string } | null): string {
  if (!prev && !next) return '';
  const a = (x: { href: string; label: string } | null, cls: string, key: StringKey) =>
    x ? `<a class="${cls}" href="${esc(x.href)}" rel="${cls === 'ms-prev' ? 'prev' : 'next'}"><span class="ms-pn-k">${ctx.t(key)}</span> <span class="ms-pn-l">${x.label}</span></a>` : '<span aria-hidden="true"></span>';
  return `<nav class="ms-prevnext">${a(prev, 'ms-prev', 'prevItem')}${a(next, 'ms-next', 'nextItem')}</nav>`;
}
