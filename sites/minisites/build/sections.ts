/**
 * The build's pass over every page's `<main>` HTML (DESIGN C1, C2): groups made by `group()`
 * without an explicit `open` (`data-sec-auto`) start closed when the page triggers, headings
 * left to the build (`data-lv`) get h2 at the top and h3 nested, every `[data-sec]` gets a stable
 * id, and a page with more than 8 top-level groups and no index of its own gets one. So every
 * module and site module that renders `group()` follows the rule without changing.
 */
import { COMPACT_ROWS, type SiteCtx } from './context';
import { INDEX_MIN, rowsWeight, secAllButton, secId, sectionIndex, TRIGGER_ROWS, TRIGGER_WEIGHT, type Sec } from '../framework/modules/util';

interface Node {
  start: number;
  tagEnd: number;
  end: number;
  tag: string;
  parent: Node | null;
  kids: Node[];
  sec: boolean;
}

const ROW = /<li class="ms-row[ "]/g;

function count(re: RegExp, s: string): number {
  re.lastIndex = 0;
  let n = 0;
  while (re.exec(s)) n++;
  return n;
}

/** The `<details>` tree of an HTML string (positions; tags are not otherwise parsed). */
function tree(html: string): Node[] {
  const re = /<details\b[^>]*>|<\/details>/g;
  const roots: Node[] = [];
  const stack: Node[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('</')) {
      const n = stack.pop();
      if (n) n.end = m.index + m[0].length;
      continue;
    }
    const parent = stack[stack.length - 1] ?? null;
    const n: Node = { start: m.index, tagEnd: m.index + m[0].length, end: html.length, tag: m[0], parent, kids: [], sec: /\sdata-sec[\s>]/.test(m[0]) };
    (parent ? parent.kids : roots).push(n);
    stack.push(n);
  }
  return roots;
}

function walk(ns: Node[], f: (n: Node) => void): void {
  for (const n of ns) {
    f(n);
    walk(n.kids, f);
  }
}

/** Nearest `[data-sec]` ancestor (null at the top). */
function secParent(n: Node): Node | null {
  let p = n.parent;
  while (p && !p.sec) p = p.parent;
  return p;
}

const isOpen = (tag: string) => /\sopen[\s>]/.test(tag);
const isAuto = (tag: string) => /\sdata-sec-auto[\s>]/.test(tag);

/** Fragment ids linked from inside every `[data-sec-index]` element of the page. */
function indexLinks(html: string): Set<string> {
  const out = new Set<string>();
  const re = /<([a-z]+)\b[^>]*\sdata-sec-index[\s>=]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const tag = m[1] as string;
    const open = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
    open.lastIndex = m.index + 1;
    let depth = 1;
    let end = html.length;
    let x: RegExpExecArray | null;
    while ((x = open.exec(html))) {
      depth += x[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        end = x.index;
        break;
      }
    }
    for (const h of html.slice(m.index, end).matchAll(/href="[^"#]*#([^"]+)"/g)) out.add(decodeURIComponent(h[1] as string));
  }
  return out;
}

/** Whether position `at` is inside a `<div class="ms-secs-grid">` (divs counted back from `at`). */
function inGrid(html: string, at: number): boolean {
  const re = /<div\b[^>]*>|<\/div>/g;
  const open: boolean[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && m.index < at) {
    if (m[0].startsWith('</')) open.pop();
    else open.push(m[0].includes('class="ms-secs-grid"'));
  }
  return open.includes(true);
}

export function finishMain(ctx: SiteCtx, html: string): string {
  if (!html.includes('data-sec')) return html;
  const roots = tree(html);
  const secs: Node[] = [];
  walk(roots, (n) => {
    if (n.sec) secs.push(n);
  });
  if (!secs.length) return html;
  const edits: { at: number; del: number; ins: string; ord?: number }[] = [];
  // Grids this pass adds (start, end), so an index is put before a grid, never inside it.
  const wraps: [number, number][] = [];
  const rowsIn = (n: Node) => count(ROW, html.slice(n.tagEnd, n.end));

  // Rows a reader sees: all rows less those inside details closed by the module.
  let hidden = 0;
  const shut = (ns: Node[]) => {
    for (const n of ns) {
      if (!isOpen(n.tag)) hidden += rowsIn(n);
      else shut(n.kids);
    }
  };
  shut(roots);
  const visible = count(ROW, html) - hidden;

  // Close sibling sets of auto groups (2+ groups) when the page triggers.
  const closed = new Set<Node>();
  // The page triggers on rows (DESIGN: more than TRIGGER_ROWS compact rows) or on their weight
  // with group chrome and series subheadings (about 44, 100 and 40 px) over 900 px.
  const weight = rowsWeight(visible, secs.length, count(/class="ms-subhead"/g, html));
  if (visible > TRIGGER_ROWS || (visible > 4 && weight > TRIGGER_WEIGHT)) {
    const sets = new Map<Node | null, Node[]>();
    for (const n of secs) if (isAuto(n.tag)) sets.set(secParent(n), [...(sets.get(secParent(n)) ?? []), n]);
    for (const [, set] of sets) {
      if (set.length < 2) continue;
      for (const n of set) closed.add(n);
      // Closed summaries side by side when they follow each other.
      const last = set[set.length - 1] as Node;
      if (set.length >= 3 && set.every((n, i) => i === 0 || !html.slice((set[i - 1] as Node).end, n.start).trim()))
      {
        edits.push({ at: (set[0] as Node).start, del: 0, ins: '<div class="ms-secs-grid">', ord: 1 }, { at: last.end, del: 0, ins: '</div>', ord: 1 });
        wraps.push([(set[0] as Node).start, last.end]);
      }
    }
  }

  // Groups a module closed itself (no data-sec-auto) side by side too: 3+ closed `ms-group`s in a
  // row with nothing between them, not already in a grid (check:heights, 2026-12-14).
  {
    const sets = new Map<Node | null, Node[][]>();
    for (const n of secs) {
      if (isAuto(n.tag) || isOpen(n.tag) || !/class="ms-group[ "]/.test(n.tag)) continue;
      const runs = sets.get(n.parent) ?? [];
      const run = runs[runs.length - 1];
      const prev = run?.[run.length - 1];
      if (run && prev && !html.slice(prev.end, n.start).trim()) run.push(n);
      else runs.push([n]);
      sets.set(n.parent, runs);
    }
    for (const runs of sets.values()) {
      for (const run of runs) {
        const first = run[0] as Node;
        if (run.length < 3 || inGrid(html, first.start)) continue;
        edits.push({ at: first.start, del: 0, ins: '<div class="ms-secs-grid">', ord: 1 }, { at: (run[run.length - 1] as Node).end, del: 0, ins: '</div>', ord: 1 });
        wraps.push([first.start, (run[run.length - 1] as Node).end]);
      }
    }
  }

  // Ids: keep the module's, derive the rest from the heading text, never twice on a page.
  const used = new Set<string>([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1] as string));
  const ids = new Map<Node, string>();
  for (const n of secs) {
    const own = /\sid="([^"]+)"/.exec(n.tag);
    if (own) {
      ids.set(n, own[1] as string);
      continue;
    }
    const sp = /\sdata-sp="(\d+)"/.exec(n.tag);
    if (sp && !used.has(`t-${sp[1]}`)) {
      used.add(`t-${sp[1]}`);
      ids.set(n, `t-${sp[1]}`);
      continue;
    }
    const head = /<h[23] class="ms-group-t"[^>]*>([\s\S]*?)<\/h[23]>/.exec(html.slice(n.tagEnd, n.end));
    const en = head ? (/<span class="ui-en">([^<]*)<\/span>/.exec(head[1] as string)?.[1] ?? (head[1] as string).replace(/<[^>]+>/g, '')) : '';
    let id = secId('g-', en.replace(/&[a-z#0-9]+;/g, ' ').slice(0, 40));
    for (let i = 2; used.has(id); i++) id = `${secId('g-', en.slice(0, 40))}-${i}`;
    used.add(id);
    ids.set(n, id);
  }

  // Tags and heading levels.
  for (const n of secs) {
    let tag = n.tag;
    if (closed.has(n)) tag = tag.replace(/ data-sec-auto open/, '').replace(/ data-sec-auto/, '');
    else tag = tag.replace(/ data-sec-auto/, '');
    if (!/\sid="/.test(tag)) tag = tag.replace(/ data-sec/, ` data-sec id="${ids.get(n)}"`);
    if (tag !== n.tag) edits.push({ at: n.start, del: n.tag.length, ins: tag });
    const inner = html.slice(n.tagEnd, Math.min(n.end, n.tagEnd + 4000));
    const hm = /<h([23]) class="ms-group-t" data-lv>/.exec(inner);
    if (hm && inner.indexOf('</summary>') > hm.index) {
      const want = secParent(n) ? '3' : '2';
      const at = n.tagEnd + hm.index;
      const close = html.indexOf(`</h${hm[1]}>`, at);
      edits.push({ at, del: hm[0].length, ins: `<h${want} class="ms-group-t">` });
      if (close > 0) edits.push({ at: close, del: 5, ins: `</h${want}>` });
    }
  }

  // An index when there are more than 8 groups (any depth, as the check counts them) listing the
  // top-level groups; where the page has an index of its own, one for the groups it leaves out.
  const top = secs.filter((n) => !secParent(n));
  const first = top[0];
  const hasIndex = html.includes('data-sec-index');
  const linked = indexLinks(html);
  // A group that an index reaches inside (a calendar grid linking its days `#d-…`) is indexed already.
  const reachedInside = (n: Node) => {
    const inner = html.slice(n.tagEnd, n.end);
    for (const m of inner.matchAll(/\sid="([^"]+)"/g)) if (linked.has(m[1] as string)) return true;
    return false;
  };
  const missing = top.filter((n) => !linked.has(ids.get(n) as string) && !reachedInside(n));
  if (first && missing.length && (hasIndex || secs.length > INDEX_MIN)) {
    const entries: Sec[] = missing.map((n) => {
      const inner = html.slice(n.tagEnd, n.end);
      const head = /<h[23] class="ms-group-t"[^>]*>([\s\S]*?)<\/h[23]>/.exec(inner);
      const r = rowsIn(n);
      const dn = /<\/h[23]> <span class="ms-n" data-n="(\d+)"/.exec(inner);
      return { id: ids.get(n) as string, label: head ? (head[1] as string) : (ids.get(n) as string), count: r || Number(dn?.[1] ?? 0), body: 'x' };
    });
    let at = (missing[0] as Node).start;
    // Inside a grid (the module's or one added above) the index goes before the grid.
    const w = wraps.find(([a, b]) => at > a && at < b);
    if (w) at = w[0];
    else if (inGrid(html, at)) at = html.lastIndexOf('<div class="ms-secs-grid">', at);
    edits.push({ at, del: 0, ins: sectionIndex(ctx, entries, { all: closed.size > 0 && !html.includes('data-sec-all'), id: hasIndex ? `secs-h-${ids.get(missing[0] as Node)}` : 'secs-h' }), ord: 2 });
  } else if (first && closed.size && !html.includes('data-sec-all')) {
    // Beside "Play all" when the list has that bar, else on its own line.
    const bar = html.lastIndexOf('<div class="ms-listbar">', first.start);
    const end = bar >= 0 ? html.indexOf('</div>', bar) : -1;
    if (end > 0 && end < first.start) edits.push({ at: end, del: 0, ins: secAllButton(ctx), ord: 2 });
    else edits.push({ at: first.start, del: 0, ins: `<p class="ms-secs-bar">${secAllButton(ctx)}</p>`, ord: 2 });
  }

  edits.sort((a, b) => b.at - a.at || b.del - a.del || (a.ord ?? 0) - (b.ord ?? 0));
  let out = html;
  for (const e of edits) out = out.slice(0, e.at) + e.ins + out.slice(e.at + e.del);
  return out;
}

/** C9: every list on a page of more than COMPACT_ROWS rows gets compact rows (`ms-list-c`). */
export function compactLists(html: string): string {
  if (count(ROW, html) <= COMPACT_ROWS) return html;
  // `<ul>` and `<ol>` lists alike (niggunim's numbered tracks are an `<ol>`), once each.
  return html.replace(/<(ul|ol) class="ms-list(?![\w-])([^"]*)"/g, (m, tag: string, rest: string) => (/(^| )ms-list-c( |$)/.test(rest) ? m : `<${tag} class="ms-list ms-list-c${rest}"`));
}
