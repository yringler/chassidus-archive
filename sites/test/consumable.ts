/**
 * Consumable-pages check (owner decisions #9–13; the design's markup contract): scans the built
 * archive and collections and counts, per rule, per site and per page family, the pages a reader
 * cannot take in on arrival or cannot find their way around.
 *
 *   npm run check:consumable                                  (dist/archive and dist/mini)
 *   npm run check:consumable -- --archive <dir> --mini <dir>  (other builds, e.g. a scratch --out)
 *   npm run check:consumable -- --only mini --mini <dir>      (one side only; the other is skipped)
 *   npm run check:consumable -- --list R1,R7                  (print the failing pages of these rules)
 *   npm run check:consumable -- --update                      (lower the baseline to the current counts)
 *
 * Rules (a page "triggers" when it has 3+ `[data-sec]` groups or 3+ h2/h3 headings):
 *
 *   R1  visible weight over 2,400 (about 3 screens; 1,600 before owner decision #16, 2026-12-18) on a
 *       page that triggers
 *   R2  visible weight over 3,200 on any page (4,000 with `main[data-long]`, `ordered` or `text`, which then
 *       needs a `[data-grid]` index; archive recording pages: 1,600)
 *   R3  more than 8 `[data-sec]` groups and no `[data-sec-index]`
 *   R4  an index entry points at an id or a path that is not there, a `[data-sec]` has no id, a
 *       top-level group has no index entry, or an entry's count differs from its group's rows
 *   R5  12+ groups of which 80% hold one row
 *   R6  `[data-sec]` nested more than two deep
 *   R7  no `nav[aria-label=Breadcrumb]` with 2+ items and `aria-current="page"` (site homes
 *       exempt), or a crumb that links to a page not in the build
 *   R8  a URL ancestor folder with neither a page nor a redirect stub (counted once per folder)
 *   R9  collections: a page under a header-nav target and no `aria-current` in the header nav
 *   R10 a `page/2` exists and page 1 has no `[data-paged-why]`
 *
 * "Visible weight" is a model of rendered height at 1280×800, counted over `<main>` and leaving out
 * everything inside a closed `<details>` except its summary:
 *   base + rows × rowH + headings (h2–h4) × 40 + table rows × 32 + other list items × 24
 *        + closed summaries without a heading × 44 + per index: 60 + 28 a line
 * Archive: rows are `li.rec` (33 px), base 450. Collections: rows are `.ms-row`, 30 px inside
 * `.ms-list-c` and 65 px otherwise, base 650. Items of inline lists (`ul.chips`, `.ms-sib-strip`,
 * `.ms-ticks`, a theme's `*-chips`, `ol` in a breadcrumb, `[data-sec-index]`) are laid out several to a line and counted as lines of 28 px.
 * A `[data-grid]` index counts one line per row: an item holding a nested list (a month of a year
 * grid, a decade of years) is one line, and plain cells (a month's days, part ranges) fill a line
 * GRID_CELLS at a time. In R4 an item of `ul.classes` (a class standing for its parts) counts the
 * parts its `.count` gives, so an index entry that totals recordings matches; an entry linking an
 * id inside a group (a calendar grid's day inside a run of days) counts as that group's entry.
 * Collections lay closed groups two to a row in `.ms-secs-grid`: their summaries count half.
 *
 * `sites/test/consumable.baseline.json` holds the allowed failures per cell (rule › site › family).
 * The check exits 1 when any cell rises above it; `--update` lowers cells, never raises them.
 * The full result goes to `sites/test-results/consumable.report.json` (gitignored). Search pages, `data/`, 404 pages and
 * redirect stubs are exempt. Explore has no static pages: see `apps/explore/test/e2e/heights.pw.ts`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
export const BASELINE = join(ROOT, 'test/consumable.baseline.json');
export const REPORT = join(ROOT, 'test-results/consumable.report.json'); // test-results/ is gitignored

export type SiteKind = 'archive' | 'mini';
export const RULES = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10'] as const;
export type Rule = (typeof RULES)[number];

/** R1: about 3 screens at 1280×800 (owner decision #16, 2026-12-18; was 1,600). */
export const LIMIT = 2400;
export const CEILING = 3200;
export const CEILING_ORDERED = 4000;
/** R2 on an archive recording page: kept at 1,600 when R1 rose to 2,400 (a recording page is one recording). */
export const RECORDING_CEILING = 1600;

export interface Weights {
  base: number;
  row: number;
  rowCompact: number;
  /** a heading inside a group's `<summary>` (a `details[data-sec]` group, open or closed) */
  closedHeading: number;
}
export const WEIGHTS: Record<SiteKind, Weights> = {
  archive: { base: 450, row: 33, rowCompact: 33, closedHeading: 30 }, // closedHeading measured 2026-12-11: 30 px on 10 pages
  mini: { base: 650, row: 65, rowCompact: 30, closedHeading: 40 }, // refit 2026-12-14 on 458 rendered pages (check:heights sample)
};
const W_HEADING = 40;
const W_TR = 32;
const W_LI = 24;
const W_SUMMARY = 44;
const W_LINE = 28;
/** Lists laid out several items to a line. */
const INLINE_LISTS = ['chips', 'ms-chips', 'ms-sib-strip', 'ms-ticks'];
/** A theme's own chip list (`fb-chips`, `sr-chips`, `ng-chips`): every one is a wrapping flex row. */
const THEME_CHIPS = /(^|\s)[a-z]+-chips(\s|$)/;
const W_INDEX = 60;
/** Chips of an inline list to a line: rendered 2026-12-14 at 1280 px, 4 to 9 a line on 4 sample pages (kol-rabbeinu 42 in 5 lines, farbrengen 27 in 3, series 13 in 3, niggunim 16 in 4). */
const CHIPS_A_LINE = 6;
/** Cells of a `[data-grid]` list without nested lists that fit one line (a month of day cells, a strip of part ranges). */
export const GRID_CELLS = 31;

// ---------------------------------------------------------------------------------------------
// A small tag scanner. The pages are generated, so tags are closed; it still copes with implied
// ends of li/p/dt/dd/tr/td/th and stray end tags.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const IMPLIED: Record<string, string[]> = {
  li: ['li'],
  p: ['p'],
  dt: ['dt', 'dd'],
  dd: ['dt', 'dd'],
  tr: ['tr', 'td', 'th'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  option: ['option'],
};
const SCOPE = new Set(['ul', 'ol', 'table', 'tbody', 'thead', 'dl', 'select', 'nav', 'details', 'main', 'body', 'div', 'section']);

export function attrs(src: string): Map<string, string> {
  const out = new Map<string, string>();
  const re = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (let m = re.exec(src); m; m = re.exec(src)) out.set(m[1]!.toLowerCase(), decode(m[2] ?? m[3] ?? m[4] ?? ''));
  return out;
}

function decode(s: string): string {
  if (!s.includes('&')) return s;
  return s
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

const hasClass = (a: Map<string, string>, c: string) => (' ' + (a.get('class') ?? '') + ' ').replace(/\s+/g, ' ').includes(' ' + c + ' ');

/** One `[data-sec]` group. */
export interface Group {
  id: string | null;
  depth: number; // 1 = top level
  rows: number; // rows anywhere inside, open or not
  open: boolean;
}
/** One link in a `[data-sec-index]`. */
export interface IndexEntry {
  href: string;
  count: number | null; // the `.n` figure next to it, when there is one
}

export interface PageFacts {
  weight: number;
  headings: number; // h2/h3 in main, visible or not
  groups: Group[];
  maxDepth: number;
  indexes: number;
  grids: number;
  entries: IndexEntry[];
  ids: Set<string>;
  /** id → the top-level group it sits in (an index entry to it reaches that group) */
  idTop: Map<string, number>;
  crumbs: { items: number; current: boolean; hrefs: string[] } | null;
  headerNav: { hrefs: string[]; current: boolean } | null;
  long: boolean;
  module: string | null; // main[data-module] (collections)
  bodyClass: string;
  pagedWhy: boolean;
  redirect: boolean;
}

interface Frame {
  tag: string;
  selfHidden: boolean; // this element is not rendered on arrival
  hiddenKids: boolean; // children of this element are not rendered on arrival
  compact: boolean; // inside .ms-list-c
  inline: boolean; // inside an inline list (chips, breadcrumb, index)
  inRow: boolean;
  inMain: boolean;
  group: number; // index into groups of the nearest [data-sec], -1 none
  index: boolean; // inside [data-sec-index]
  crumb: Crumb | null;
  headerNav: boolean;
  /** for li/tr inside an index: where the `.n` figure goes */
  entry?: { counts: number[]; anchors: number[] };
  nText?: { buf: string; entry: { counts: number[]; anchors: number[] } } | null;
  inlineList?: { n: number; visible: boolean };
  charged?: boolean; // an li counted as a full line
  summary?: { heading: boolean; visible: boolean };
  /** inside a `[data-grid]` index: its line count, shared by every frame inside */
  grid?: GridAcc;
  /** the `[data-grid]` element itself (adds the grid's lines when it closes) */
  gridOwner?: boolean;
  /** lists between this frame and the grid (1 = the grid's own list) */
  gridLevel?: number;
  /** an item of the grid's own list; `row` once it holds a nested list (a month of cells) */
  gridItem?: { row: boolean };
  /** an item of `ul.classes`: the class's part count is read from its `.count` */
  classLi?: { buf: string; groups: number[] };
  /** text of this element goes to the enclosing class item's count */
  classCount?: boolean;
  /** inside `.ms-secs-grid` (closed groups laid out two to a row on desktop) */
  pair?: boolean;
  /** a `ul.classes`: a list of classes, each standing for its parts (the archive's class outline) */
  classes?: boolean;
}
interface GridAcc {
  rows: number; // items that hold a nested list: one line each (a month row of a year grid)
  flat: number; // plain cells: GRID_CELLS to a line
  visible: boolean;
}
interface Crumb {
  items: number;
  current: boolean;
  hrefs: string[];
  label: string;
}

/** Reads one built page into the figures the rules need. */
export function analyze(html: string, site: SiteKind): PageFacts {
  const w = WEIGHTS[site];
  const body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template|svg)\b[\s\S]*?<\/\1\s*>/gi, '');
  const f: PageFacts = {
    weight: w.base,
    headings: 0,
    groups: [],
    maxDepth: 0,
    indexes: 0,
    grids: 0,
    entries: [],
    ids: new Set(),
    idTop: new Map(),
    crumbs: null,
    headerNav: null,
    long: false,
    module: null,
    bodyClass: '',
    pagedWhy: false,
    redirect: /<meta[^>]+http-equiv=["']?refresh/i.test(html),
  };
  const root: Frame = {
    tag: '#root',
    selfHidden: false,
    hiddenKids: false,
    compact: false,
    inline: false,
    inRow: false,
    inMain: false,
    group: -1,
    index: false,
    crumb: null,
    headerNav: false,
  };
  const stack: Frame[] = [root];
  const labelWanted = new Map<string, Crumb>(); // aria-labelledby id -> the nav waiting for its text
  let labelCapture: { id: string; buf: string; depth: number } | null = null;
  const crumbCandidates: Crumb[] = [];
  let sawMain = false;
  let headerNavDone = false;

  const close = (i: number) => {
    // pop frames down to (and including) stack[i]
    while (stack.length > i) {
      const fr = stack.pop()!;
      if (fr.inlineList && fr.inlineList.visible && fr.inlineList.n) f.weight += Math.ceil(fr.inlineList.n / CHIPS_A_LINE) * W_LINE;
      if (fr.gridOwner && fr.grid && fr.grid.visible) f.weight += (fr.grid.rows + Math.ceil(fr.grid.flat / GRID_CELLS)) * W_LINE;
      if (fr.classLi) {
        const m = fr.classLi.buf.match(/\d[\d,]*/);
        const n = m ? Number(m[0].replace(/,/g, '')) : 0;
        for (const g of fr.classLi.groups) f.groups[g]!.rows += n;
      }
      if (fr.summary && fr.summary.visible && !fr.summary.heading) f.weight += fr.pair ? W_SUMMARY / 2 : W_SUMMARY;
      if (fr.nText) {
        const m = fr.nText.buf.replace(/[,\s]/g, ' ').match(/\d[\d ]*/);
        if (m) fr.nText.entry.counts.push(Number(m[0].replace(/\s/g, '')));
      }
      if (fr.entry) {
        const c = fr.entry.counts.length ? fr.entry.counts[0]! : null;
        for (const a of fr.entry.anchors) f.entries[a]!.count = c;
      }
      if (labelCapture && labelCapture.depth === stack.length) {
        const cand = labelWanted.get(labelCapture.id);
        if (cand) cand.label = labelCapture.buf;
        labelCapture = null;
      }
    }
  };

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  const text = (s: string) => {
    if (!s) return;
    if (labelCapture) labelCapture.buf += s;
    for (let i = stack.length - 1; i >= 0; i--) {
      const fr = stack[i]!;
      if (fr.nText) {
        fr.nText.buf += s;
        break;
      }
    }
    for (let i = stack.length - 1; i >= 0; i--) {
      const fr = stack[i]!;
      if (fr.classLi) break;
      if (fr.classCount) {
        for (let j = i - 1; j >= 0; j--)
          if (stack[j]!.classLi) {
            stack[j]!.classLi!.buf += s;
            break;
          }
        break;
      }
    }
  };
  for (let m = re.exec(body); m; m = re.exec(body)) {
    text(decode(body.slice(last, m.index)));
    last = re.lastIndex;
    const tag = m[2]!.toLowerCase();
    if (m[1]) {
      // end tag: close the nearest open element of that name
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i]!.tag === tag) {
          close(i);
          break;
        }
        if (SCOPE.has(stack[i]!.tag) && tag !== 'details' && tag !== 'nav' && !SCOPE.has(tag)) break;
      }
      continue;
    }
    const implied = IMPLIED[tag];
    if (implied) {
      for (let i = stack.length - 1; i > 0; i--) {
        const t = stack[i]!.tag;
        if (implied.includes(t)) {
          close(i);
          break;
        }
        if (SCOPE.has(t)) break;
      }
    }
    const a = attrs(m[3] ?? '');
    const parent = stack[stack.length - 1]!;
    if (tag === 'body') f.bodyClass = a.get('class') ?? '';
    const id = a.get('id');
    if (id) {
      f.ids.add(id);
      for (const s of stack)
        if (s.group >= 0) {
          f.idTop.set(id, s.group);
          break;
        }
    }
    if (labelWanted.has(id ?? '\0') && !labelCapture) labelCapture = { id: id!, buf: '', depth: stack.length };
    const selfClosing = VOID.has(tag) || /\/\s*$/.test(m[3] ?? '');
    const hidden = parent.hiddenKids || a.has('hidden');
    const fr: Frame = {
      tag,
      selfHidden: hidden,
      hiddenKids: hidden,
      compact: parent.compact || hasClass(a, 'ms-list-c'),
      inline: parent.inline,
      inRow: parent.inRow,
      inMain: parent.inMain || tag === 'main',
      group: parent.group,
      index: parent.index,
      crumb: parent.crumb,
      headerNav: parent.headerNav,
      grid: parent.grid,
      gridLevel: parent.gridLevel,
      pair: parent.pair || hasClass(a, 'ms-secs-grid'),
    };
    if (tag === 'main') {
      sawMain = true;
      // `text` (one continuous text) keeps the same limits here: the weight counts rows and groups, not running text.
      if (a.get('data-long') === 'ordered' || a.get('data-long') === 'text') f.long = true;
      if (a.has('data-module')) f.module = a.get('data-module') ?? null;
    }
    if (a.has('data-paged-why')) f.pagedWhy = true;

    if (tag === 'nav') {
      const label = a.get('aria-label') ?? '';
      const labelled = a.get('aria-labelledby') ?? null;
      if (/breadcrumb/i.test(label) || labelled) {
        const cand: Crumb = { items: 0, current: false, hrefs: [], label };
        crumbCandidates.push(cand);
        if (labelled) labelWanted.set(labelled, cand);
        fr.crumb = cand;
        fr.inline = true;
      }
      if (!headerNavDone && site === 'mini' && hasClass(a, 'ms-nav')) {
        f.headerNav = { hrefs: [], current: false };
        fr.headerNav = true;
        headerNavDone = true;
      }
    }
    if (fr.crumb) {
      const cand = fr.crumb;
      if (tag === 'li' && (parent.tag === 'ol' || parent.tag === 'ul')) cand.items++;
      if (a.get('aria-current') === 'page') cand.current = true;
      if (tag === 'a' && a.has('href')) cand.hrefs.push(a.get('href')!);
    }
    if (fr.headerNav && f.headerNav) {
      if (a.has('aria-current')) f.headerNav.current = true;
      if (tag === 'a' && a.has('href')) f.headerNav.hrefs.push(a.get('href')!);
    }

    // Sections and their index
    if (a.has('data-sec-index')) {
      f.indexes++;
      if (a.has('data-grid')) {
        f.grids++;
        if (!fr.grid) {
          fr.grid = { rows: 0, flat: 0, visible: fr.inMain && !fr.selfHidden };
          fr.gridLevel = 0;
          fr.gridOwner = true;
        }
      }
      fr.index = true;
      fr.inline = true;
      if (fr.inMain && !fr.selfHidden) f.weight += W_INDEX;
    }
    if (tag === 'details' && a.has('data-sec')) {
      const depth = f.groups.reduce((d, g, i) => (stackHasGroup(stack, i) ? Math.max(d, g.depth) : d), 0) + 1;
      f.groups.push({ id: id ?? null, depth, rows: 0, open: a.has('open') });
      fr.group = f.groups.length - 1;
      f.maxDepth = Math.max(f.maxDepth, depth);
    }
    if (tag === 'details' && !a.has('open')) fr.hiddenKids = true; // summary undoes this below
    if (tag === 'summary' && parent.tag === 'details') {
      // a summary shows whenever its details does, open or not
      fr.selfHidden = fr.hiddenKids = parent.selfHidden || a.has('hidden');
      fr.summary = { heading: false, visible: !fr.selfHidden && fr.inMain };
    }
    if (fr.index && (tag === 'li' || tag === 'tr')) fr.entry = { counts: [], anchors: [] };
    if (fr.index && tag === 'a' && a.has('href')) {
      f.entries.push({ href: a.get('href')!, count: null });
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i]!.entry) {
          stack[i]!.entry!.anchors.push(f.entries.length - 1);
          break;
        }
        if (stack[i]!.index && stack[i]!.tag !== 'a' && SCOPE.has(stack[i]!.tag)) {
          // an anchor straight in the index container (no li): its own entry
          fr.entry = { counts: [], anchors: [f.entries.length - 1] };
          break;
        }
      }
    }
    if (fr.index && hasClass(a, 'n')) {
      for (let i = stack.length; i >= 0; i--) {
        const e = i === stack.length ? fr.entry : stack[i]!.entry;
        if (e) {
          fr.nText = { buf: '', entry: e };
          break;
        }
      }
    }

    // Weight
    const visible = fr.inMain && !fr.selfHidden;
    const isRow = site === 'archive' ? tag === 'li' && hasClass(a, 'rec') : hasClass(a, 'ms-row');
    if (tag === 'ul' && hasClass(a, 'classes')) fr.classes = true;
    if (tag === 'li' && parent.classes) {
      const groups = new Set<number>();
      for (const s of stack) if (s.group >= 0) groups.add(s.group);
      fr.classLi = { buf: '', groups: [...groups] };
    }
    if (hasClass(a, 'count') && stack.some((s) => s.classLi)) fr.classCount = true;
    if (fr.grid && (tag === 'ul' || tag === 'ol')) {
      fr.gridLevel = (parent.gridLevel ?? 0) + 1;
      if (fr.gridLevel === 2)
        for (let i = stack.length - 1; i >= 0; i--)
          if (stack[i]!.gridItem) {
            const it = stack[i]!.gridItem!;
            if (!it.row) {
              it.row = true;
              fr.grid.flat--;
              fr.grid.rows++;
            }
            break;
          }
    }
    if (fr.grid && tag === 'li') {
      // a grid is weighed by its lines (GRID_CELLS cells, or one month row, to a line), not its items
      if (parent.gridLevel === 1) {
        fr.gridItem = { row: false };
        fr.grid.flat++;
      }
    } else if (isRow && !parent.inRow) {
      fr.inRow = true;
      // every enclosing group counts this row
      const seen = new Set<number>();
      for (const s of stack) if (s.group >= 0 && !seen.has(s.group)) seen.add(s.group);
      for (const g of seen) f.groups[g]!.rows++;
      if (visible) f.weight += fr.compact ? w.rowCompact : w.row;
    } else if (!parent.inRow && visible) {
      if (/^h[2-4]$/.test(tag)) {
        // a group's heading in a two-column grid of groups takes half a line
        const inSummary = stack.some((x) => x.summary);
        const h = inSummary ? w.closedHeading : W_HEADING;
        f.weight += inSummary && fr.pair ? h / 2 : h;
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i]!.summary) {
          stack[i]!.summary!.heading = true;
          break;
        }
      } else if (tag === 'tr' && !fr.index) f.weight += W_TR;
      else if (tag === 'li') {
        if (fr.inline || parent.inlineList) {
          const list = parent.inlineList;
          if (list) list.n++;
        } else {
          f.weight += W_LI;
          fr.charged = true;
        }
      } else if (tag === 'a' && parent.charged && (hasClass(a, 'ms-chip') || hasClass(a, 'chip'))) {
        // a list of chips laid out as a flowing line: count it as inline after all
        f.weight -= W_LI;
        parent.charged = false;
        const list = stack[stack.length - 2];
        if (list && (list.tag === 'ul' || list.tag === 'ol')) (list.inlineList ??= { n: 0, visible: true }).n++;
      }
    }
    if ((tag === 'ul' || tag === 'ol') && (fr.inline || INLINE_LISTS.some((c) => hasClass(a, c)) || THEME_CHIPS.test(a.get('class') ?? ''))) {
      fr.inlineList = { n: 0, visible };
      fr.inline = true;
    }
    if (fr.inMain && /^h[23]$/.test(tag)) f.headings++;

    if (selfClosing) {
      continue;
    }
    stack.push(fr);
  }
  text(decode(body.slice(last)));
  close(1);
  if (!sawMain) f.weight = 0;

  const crumb = crumbCandidates.find((c) => /breadcrumb|פירורי|נתיב/i.test(c.label));
  if (crumb) f.crumbs = { items: crumb.items, current: crumb.current, hrefs: crumb.hrefs };
  return f;
}

function stackHasGroup(stack: Frame[], g: number): boolean {
  for (const s of stack) if (s.group === g) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------
// Rules

export interface PageCtx {
  site: SiteKind;
  rel: string; // path in the build, e.g. "series/1001575.html" or "maamarim/m/x/index.html"
  url: string; // the page's URL path, e.g. "/series/1001575" or "/maamarim/m/x/"
  home: boolean;
  recording: boolean;
  exists: (url: string) => boolean; // whether a site-absolute URL resolves to a page in the build
}

export interface Hit {
  rule: Rule;
  why: string;
}

export function triggers(f: PageFacts): boolean {
  return f.groups.length >= 3 || f.headings >= 3;
}

/** Page-level rules R1–R7 and R9 (R8 and R10 need the whole build). */
export function pageRules(f: PageFacts, c: PageCtx): Hit[] {
  const out: Hit[] = [];
  if (f.weight > LIMIT && triggers(f)) out.push({ rule: 'R1', why: `weight ${f.weight}` });
  const ceiling = c.recording ? RECORDING_CEILING : f.long ? CEILING_ORDERED : CEILING;
  if (f.weight > ceiling) out.push({ rule: 'R2', why: `weight ${f.weight} > ${ceiling}` });
  else if (f.long && !f.grids) out.push({ rule: 'R2', why: 'data-long without a [data-grid] index' });
  if (f.groups.length > 8 && !f.indexes) out.push({ rule: 'R3', why: `${f.groups.length} groups, no index` });

  const r4: string[] = [];
  for (const g of f.groups) if (!g.id) r4.push('a [data-sec] without id');
  if (f.indexes) {
    const byId = new Map<string, Group>();
    for (const g of f.groups) if (g.id) byId.set(g.id, g);
    const linked = new Set<string>();
    for (const e of f.entries) {
      let href = e.href;
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      // a link to this very page with a fragment (`/moadim/month/01/#d-01-03`) is an on-page entry
      const hash = href.indexOf('#');
      if (hash > 0 && resolveUrl(c.url, href.slice(0, hash)) === c.url) href = href.slice(hash);
      if (href.startsWith('#')) {
        const id = decodeURIComponent(href.slice(1));
        linked.add(id);
        // an entry to something inside a group (a grid's day inside a range of days) reaches it
        const top = f.idTop.get(id);
        if (top !== undefined && f.groups[top]?.id) linked.add(f.groups[top]!.id!);
        if (!f.ids.has(id)) r4.push(`${href} not on the page`);
        else {
          const g = byId.get(id);
          if (g && e.count != null && g.rows > 0 && e.count !== g.rows) r4.push(`${href} says ${e.count}, group has ${g.rows}`);
        }
      } else {
        const abs = resolveUrl(c.url, href);
        if (!c.exists(abs)) r4.push(`${href} not in the build`);
      }
    }
    for (const g of f.groups) if (g.id && g.depth === 1 && !linked.has(g.id)) r4.push(`#${g.id} not in the index`);
  }
  if (r4.length) out.push({ rule: 'R4', why: r4.slice(0, 3).join('; ') + (r4.length > 3 ? ` (+${r4.length - 3})` : '') });

  if (f.groups.length >= 12 && f.groups.filter((g) => g.rows === 1).length >= 0.8 * f.groups.length)
    out.push({ rule: 'R5', why: `${f.groups.length} groups, mostly of one row` });
  if (f.maxDepth > 2) out.push({ rule: 'R6', why: `groups nested ${f.maxDepth} deep` });

  if (!c.home) {
    const cr = f.crumbs;
    if (!cr || cr.items < 2 || !cr.current) out.push({ rule: 'R7', why: cr ? `breadcrumb with ${cr.items} items${cr.current ? '' : ', no aria-current'}` : 'no breadcrumb' });
    else {
      const bad = cr.hrefs.filter((h) => !/^[a-z][a-z0-9+.-]*:/i.test(h) && !h.startsWith('#') && !c.exists(resolveUrl(c.url, h)));
      if (bad.length) out.push({ rule: 'R7', why: `crumb links to missing ${bad.join(', ')}` });
    }
  }

  if (c.site === 'mini' && f.headerNav && !f.headerNav.current) {
    const site = '/' + c.url.split('/')[1] + '/';
    const under = f.headerNav.hrefs.some((h) => {
      const p = resolveUrl(c.url, h).split(/[?#]/)[0]!;
      return p !== site && p.length > 1 && (c.url === p || c.url.startsWith(p.endsWith('/') ? p : p + '/'));
    });
    if (under) out.push({ rule: 'R9', why: 'header nav marks nothing current' });
  }
  return out;
}

export function resolveUrl(from: string, href: string): string {
  try {
    return new URL(href, 'http://x' + from).pathname;
  } catch {
    return href;
  }
}

// ---------------------------------------------------------------------------------------------
// Walking a build

const EXEMPT = /(^|\/)(search(\.html|\/)|data\/|assets\/|_shared\/|_index\/|404(\.html|\/))/;

export interface SiteScan {
  kind: SiteKind;
  root: string;
  files: Set<string>; // every rel path in the build (html only)
}

function listHtml(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      if (d.isDirectory()) walk(p);
      else if (d.name.endsWith('.html')) out.push(relative(root, p).split('\\').join('/'));
    }
  };
  walk(root);
  return out;
}

export function urlOf(rel: string): string {
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel.replace(/\.html$/, '');
}

export function makeExists(files: Set<string>): (url: string) => boolean {
  return (url: string) => {
    let p = url.split(/[?#]/)[0]!;
    try {
      p = decodeURIComponent(p);
    } catch {
      /* keep */
    }
    p = p.replace(/^\/+/, '');
    if (p === '' || p === '/') return files.has('index.html');
    if (p.endsWith('/')) return files.has(p + 'index.html') || files.has(p.slice(0, -1) + '.html');
    return files.has(p) || files.has(p + '.html') || files.has(p + '/index.html');
  };
}

export interface Failure {
  rule: Rule;
  site: string; // "archive" or "mini/<site>"
  family: string;
  page: string;
  why: string;
}

function familyOf(kind: SiteKind, rel: string, f: PageFacts): string {
  if (kind === 'archive') return f.bodyClass.split(/\s+/).filter((c) => c && c !== 'shiurim-archive-page').join(' ') || '(none)';
  return f.module ?? (rel.split('/').length <= 2 ? 'home' : '(none)');
}
function siteOf(kind: SiteKind, rel: string): string {
  if (kind === 'archive') return 'archive';
  const seg = rel.split('/');
  return seg.length > 1 ? `mini/${seg[0]}` : 'mini/_root';
}

export function scanSite(kind: SiteKind, root: string, onPage?: (rel: string, f: PageFacts) => void): { failures: Failure[]; pages: number } {
  const all = listHtml(root);
  const files = new Set(all);
  const exists = makeExists(files);
  const failures: Failure[] = [];
  let pages = 0;
  const factsOf = new Map<string, { pagedWhy: boolean; family: string }>();
  for (const rel of all) {
    if (EXEMPT.test(rel)) continue;
    const html = readFileSync(join(root, rel), 'utf8');
    const f = analyze(html, kind);
    if (f.redirect) continue;
    pages++;
    onPage?.(rel, f);
    const url = urlOf(rel);
    const home = kind === 'archive' ? rel === 'index.html' : rel === 'index.html' || /^[^/]+\/index\.html$/.test(rel);
    const family = familyOf(kind, rel, f);
    factsOf.set(rel, { pagedWhy: f.pagedWhy, family });
    const recording = kind === 'archive' && /\bpage-recording\b/.test(f.bodyClass);
    for (const h of pageRules(f, { site: kind, rel, url, home, recording, exists }))
      failures.push({ rule: h.rule, site: siteOf(kind, rel), family, page: url, why: h.why });
  }

  // R8: every ancestor folder of a page resolves to a page or a redirect stub
  const folders = new Map<string, string>(); // folder url -> one page under it
  for (const rel of all) {
    if (EXEMPT.test(rel)) continue;
    const seg = urlOf(rel).split('/').filter(Boolean);
    const isDirPage = rel.endsWith('/index.html');
    const upto = isDirPage ? seg.length - 1 : seg.length - 1;
    for (let i = 1; i <= upto; i++) {
      const parts = seg.slice(0, i);
      if (parts.includes('page')) break; // pager folders: page/2 is reached from page 1
      const f = '/' + parts.join('/') + (kind === 'mini' ? '/' : '');
      if (!folders.has(f)) folders.set(f, urlOf(rel));
    }
  }
  for (const [f, under] of folders) {
    if (!exists(f)) failures.push({ rule: 'R8', site: siteOf(kind, f.slice(1) + 'x/index.html'), family: '(folder)', page: f, why: `ancestor of ${under}` });
  }

  // R10: a list with a page 2 says on page 1 why it is paged
  for (const rel of all) {
    const m = rel.match(/^(.*?)\/page\/2(?:\.html|\/index\.html)$/);
    if (!m) continue;
    const base = m[1]!;
    const first = [`${base}.html`, `${base}/index.html`].find((p) => files.has(p));
    if (!first) continue;
    const info = factsOf.get(first);
    if (info && !info.pagedWhy) failures.push({ rule: 'R10', site: siteOf(kind, first), family: info.family, page: urlOf(first), why: 'paged without [data-paged-why]' });
  }
  return { failures, pages };
}

// ---------------------------------------------------------------------------------------------
// Baseline

/** rule -> site -> family -> allowed failures */
export type Counts = Record<string, Record<string, Record<string, number>>>;

export function tally(failures: readonly Failure[]): Counts {
  const out: Counts = {};
  for (const x of failures) {
    const s = ((out[x.rule] ??= {})[x.site] ??= {});
    s[x.family] = (s[x.family] ?? 0) + 1;
  }
  return out;
}

/** Cells where `now` is above `base`, restricted to the sites that were scanned. */
export function rises(now: Counts, base: Counts): { rule: string; site: string; family: string; was: number; now: number }[] {
  const out: { rule: string; site: string; family: string; was: number; now: number }[] = [];
  for (const [rule, sites] of Object.entries(now))
    for (const [site, fams] of Object.entries(sites))
      for (const [family, n] of Object.entries(fams)) {
        const was = base[rule]?.[site]?.[family] ?? 0;
        if (n > was) out.push({ rule, site, family, was, now: n });
      }
  return out;
}

/** The baseline lowered to `now` wherever `now` is lower, for the scanned sites only. Never raises. */
export function lower(base: Counts, now: Counts, scanned: (site: string) => boolean): Counts {
  const out: Counts = {};
  for (const [rule, sites] of Object.entries(base))
    for (const [site, fams] of Object.entries(sites))
      for (const [family, was] of Object.entries(fams)) {
        const n = scanned(site) ? Math.min(was, now[rule]?.[site]?.[family] ?? 0) : was;
        if (n > 0) ((out[rule] ??= {})[site] ??= {})[family] = n;
      }
  return sortCounts(out);
}

function sortCounts(c: Counts): Counts {
  const out: Counts = {};
  for (const r of Object.keys(c).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    out[r] = {};
    for (const s of Object.keys(c[r]!).sort()) {
      out[r]![s] = {};
      for (const fam of Object.keys(c[r]![s]!).sort()) out[r]![s]![fam] = c[r]![s]![fam]!;
    }
  }
  return out;
}

export function total(c: Counts, rule?: string): number {
  let n = 0;
  for (const [r, sites] of Object.entries(c)) if (!rule || r === rule) for (const fams of Object.values(sites)) for (const v of Object.values(fams)) n += v;
  return n;
}

// ---------------------------------------------------------------------------------------------
// CLI

interface Args {
  archive: string | null;
  mini: string | null;
  update: boolean;
  list: Set<string>;
  baseline: string;
}

export function parseArgs(argv: readonly string[]): Args {
  let archive: string | null = join(ROOT, 'dist/archive');
  let mini: string | null = join(ROOT, 'dist/mini');
  let only: string | null = null;
  let update = false;
  let baseline = BASELINE;
  const list = new Set<string>();
  const val = (i: number, a: string) => {
    const v = argv[i];
    if (!v) throw new Error(`${a} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const [k, inline] = a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, null];
    const v = () => inline ?? val(++i, k);
    if (k === '--archive') archive = resolve(v());
    else if (k === '--mini') mini = resolve(v());
    else if (k === '--only') only = v();
    else if (k === '--update') update = true;
    else if (k === '--baseline') baseline = resolve(v());
    else if (k === '--list') for (const r of (inline ?? (argv[i + 1] && !argv[i + 1]!.startsWith('--') ? argv[++i]! : 'all')).split(',')) list.add(r.trim().toUpperCase());
    else throw new Error(`unknown argument ${a}`);
  }
  if (only === 'archive') mini = null;
  else if (only === 'mini') archive = null;
  else if (only) throw new Error('--only takes archive or mini');
  return { archive, mini, update, list, baseline };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const failures: Failure[] = [];
  const scanned: string[] = [];
  let pages = 0;
  for (const [kind, dir] of [['archive', args.archive], ['mini', args.mini]] as const) {
    if (!dir) continue;
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      console.error(`check:consumable: ${dir} is not a built folder; build it first or pass --${kind} <dir>`);
      process.exit(2);
    }
    const t = Date.now();
    const r = scanSite(kind, dir);
    failures.push(...r.failures);
    pages += r.pages;
    scanned.push(kind);
    console.log(`${kind}: ${r.pages} pages in ${relative(process.cwd(), dir) || '.'}, ${r.failures.length} failures (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
  const now = tally(failures);
  const isScanned = (site: string) => scanned.includes(site === 'archive' ? 'archive' : 'mini');
  let base: Counts = existsSync(args.baseline) ? JSON.parse(readFileSync(args.baseline, 'utf8')) : {};
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify({ pages, scanned, counts: sortCounts(now), failures }, null, 1) + '\n');

  for (const x of failures) if (args.list.has('ALL') || args.list.has(x.rule)) console.log(`${x.rule}\t${x.site}\t${x.family}\t${x.page}\t${x.why}`);
  for (const r of RULES) {
    const n = total(now, r);
    const b = Object.entries(base[r] ?? {}).filter(([s]) => isScanned(s)).reduce((s, [, f]) => s + Object.values(f).reduce((x, y) => x + y, 0), 0);
    console.log(`${r}\t${n}\t(baseline ${b})`);
  }

  if (args.update) {
    const had = existsSync(args.baseline);
    const next = had ? lower(base, now, isScanned) : sortCounts(now);
    writeFileSync(args.baseline, JSON.stringify(next, null, 1) + '\n');
    base = next;
    console.log(`check:consumable: baseline ${had ? 'lowered' : 'written'}: ${total(next)} allowed failures (${relative(process.cwd(), args.baseline)})`);
  }
  const up = rises(now, base);
  for (const u of up) console.log(`ROSE\t${u.rule}\t${u.site}\t${u.family}\t${u.was} -> ${u.now}`);
  console.log(`check:consumable: ${pages} pages, ${failures.length} failures, ${up.length} cells above the baseline; full list in ${relative(process.cwd(), REPORT)}`);
  if (up.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main();
