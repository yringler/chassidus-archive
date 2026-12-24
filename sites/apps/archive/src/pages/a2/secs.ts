/**
 * The archive's navigation components (the design's C1–C8, markup contract shared with the
 * collections and the `check:consumable` scan):
 *
 * - C1 `sectionIndex`: "On this page", one entry per group with its count (`nav[data-sec-index]`).
 * - C2 `secs`: collapsible groups, `<details data-sec id>` with the heading and count in `<summary>`,
 *   links as the first line inside; closed when the page would be over two screens (`closed`).
 * - C3 `whoTable`: who teaches this, a table of teachers (`table[data-sec-index]`).
 * - C4 `calGrid`: a month (or a year of months) as a grid of day cells (`data-grid="month|year"`).
 * - C5 `yearGrid`: decades as rows of ten year cells (`data-grid="years"`).
 * - C6 `partStrip`: ranges of an ordered list ("1–25", "26–50" …) (`data-grid="parts"`).
 * - C8 `sibs`: previous / next among siblings with the position ("12 of 53"), arrows drawn in CSS.
 *
 * Pure string builders; every data string reaches them already escaped (labels are ctx HTML).
 * Works without JavaScript: native `<details>` and plain anchors. `client/sections.ts` only opens
 * the group a link points at and adds "Expand all".
 */
import type { Ctx } from '../../build/contract';

/** Visible recording rows a page may show before its groups start closed (about 1,600 px at 33 px a row). */
export const TRIGGER = 36;
/** More groups than this get an index (C1, or the grid or table that replaces it). */
export const INDEX_OVER = 8;

/** One group of a sectioned list (C2). */
export interface Sec {
  /** Anchor id, stable from the group key (`g-…`, `t-<speaker>`, `y-<year>`, `d-<mm>-<dd>`, `p-<from>`). */
  id: string;
  /** Heading HTML (no links: interactive content does not belong in a `<summary>`). */
  label: string;
  /** Rows in the group (shown, and what an index entry counts). */
  n: number;
  /** Summary text after the heading (default "N recordings"). */
  meta?: string;
  /** Links shown as the group's first line (its own page, the heading's target). */
  links?: string;
  /** The rows. */
  body: string;
  /** Nested groups (one more level at most), rendered after `body`. */
  kids?: Sec[];
  /** Open whatever the page decides (the only group, the reader's current one). */
  open?: boolean;
}

/** "25 recordings" / "1 recording" (summary text). */
export const recCount = (ctx: Ctx, n: number): string =>
  n === 1 ? ctx.ui('1 recording', 'הקלטה אחת') : ctx.ui(`${ctx.count(n)} recordings`, `${ctx.count(n)} הקלטות`);

/** Strips `<a …>`/`</a>` from heading HTML, keeping the text (for a summary). */
export const unlink = (html: string): string => html.replace(/<a\b[^>]*>|<\/a>/g, '');

/** Groups as `<details data-sec>` (C2), closed or open; nested groups one heading level down. */
export function secs(ctx: Ctx, list: readonly Sec[], o: { closed: boolean; level?: 2 | 3 | 4 }): string {
  const level = o.level ?? 3;
  return list
    .map((s) => {
      const open = !o.closed || s.open;
      return (
        `<details data-sec data-group id="${s.id}"${open ? ' open' : ''}>` +
        `<summary><h${level} class="group-h">${unlink(s.label)}</h${level}> <span class="n">${s.meta ?? recCount(ctx, s.n)}</span></summary>` +
        (s.links ? `<p class="sec-links">${s.links}</p>` : '') +
        s.body +
        // the nested groups in a div of their own, so three or more closed ones sit side by side
        // like top-level groups (page.css; a <details> is not a grid container there)
        (s.kids?.length ? `<div class="sec-kids">${secs(ctx, s.kids, { closed: o.closed, level: Math.min(4, level + 1) as 3 | 4 })}</div>` : '') +
        `</details>`
      );
    })
    .join('');
}

/** The "Expand all" / "Collapse all" button (shown by the script; nothing to do without it). */
export const expandAll = (ctx: Ctx): string =>
  `<button type="button" class="sec-all" data-sec-all hidden><span class="x-o">${ctx.ui('Expand all', 'פתח הכל')}</span><span class="x-c">${ctx.ui('Collapse all', 'סגור הכל')}</span></button>`;

/** An index entry: a label (HTML, no links) with a count, pointing at `href` (`#id` on the page, or a narrower page). */
export interface Entry {
  href: string;
  label: string;
  n: number;
  /** Nested entries (the inner groups of a two-level list). */
  kids?: Entry[];
}

/** C1: "On this page" with one entry per group. `id` names the heading (one index per page normally). */
export function sectionIndex(ctx: Ctx, entries: readonly Entry[], o: { head?: string; id?: string; all?: boolean } = {}): string {
  if (!entries.length) return '';
  const id = o.id ?? 'secs-h';
  const li = (e: Entry): string =>
    `<li><a href="${ctx.esc(e.href)}"${e.href.startsWith('#') ? '' : ' data-sec-out'}>${unlink(e.label)}</a> <span class="n">${ctx.count(e.n)}</span>` +
    (e.kids?.length ? `<ol>${e.kids.map(li).join('')}</ol>` : '') +
    `</li>`;
  const many = entries.reduce((n, e) => n + 1 + (e.kids?.length ?? 0), 0);
  return (
    `<nav class="secs${many > 24 ? ' secs-cols' : ''}" data-sec-index aria-labelledby="${id}">` +
    `<h2 id="${id}">${o.head ?? ctx.ui('On this page', 'בעמוד זה')}</h2>` +
    `<ol>${entries.map(li).join('')}</ol>` +
    (o.all ? expandAll(ctx) : '') +
    `</nav>`
  );
}

/** A grid cell (C4, C5): a link with its count, or plain quiet text when empty. */
export interface Cell {
  /** Text in the cell (day number, year), both interface languages. */
  text: string;
  /** Spoken label (bilingual HTML), e.g. "19 Kislev". */
  name: string;
  n: number;
  href?: string | null;
}

function cell(ctx: Ctx, c: Cell): string {
  if (!c.n || !c.href) return `<li><span class="c0">${c.text}<span class="vh"> ${c.name}</span></span></li>`;
  const tint = c.n >= 20 ? 3 : c.n >= 5 ? 2 : 1;
  return (
    `<li><a class="t${tint}" href="${ctx.esc(c.href)}"${c.href.startsWith('#') ? '' : ' data-sec-out'}>${c.text}` +
    // A count of 1 is left to the spoken label: a grid of ones (one recording a day) reads as noise.
    `<span class="vh"> ${c.name}, ${c.n === 1 ? ctx.ui('1 recording', 'הקלטה אחת') : ''}</span>${c.n > 1 ? `<span class="n">${ctx.count(c.n)}</span>` : ''}</a></li>`
  );
}

/** C4, one month: up to 30 cells (rows of 10). `days`: day number → count and target. */
export function monthGrid(ctx: Ctx, o: { label: string; days: ReadonlyMap<number, { n: number; href: string | null; name: string; text: string }>; length?: number }): string {
  const len = Math.max(o.length ?? 30, ...o.days.keys());
  const cells: string[] = [];
  for (let d = 1; d <= len; d++) {
    const x = o.days.get(d);
    cells.push(cell(ctx, x ? { text: x.text, name: x.name, n: x.n, href: x.href } : { text: dayText(ctx, d), name: '', n: 0 }));
  }
  return `<nav class="cal" data-sec-index data-grid="month" aria-label="${ctx.esc(plainText(o.label))}"><ol class="cells">${cells.join('')}</ol></nav>`;
}

/** C4, year mode: an outer list of months, each its label (with count, linking to `href`) and its 30 cells. */
export function yearCalGrid(
  ctx: Ctx,
  months: readonly { label: string; n: number; href: string | null; days: ReadonlyMap<number, { n: number; href: string | null; name: string; text: string }> }[],
  o: { label: string },
): string {
  return (
    `<nav class="cal cal-y" data-sec-index data-grid="year" aria-label="${ctx.esc(plainText(o.label))}"><ol>` +
    months
      .map((m) => {
        const cells: string[] = [];
        for (let d = 1; d <= 30; d++) {
          const x = m.days.get(d);
          cells.push(cell(ctx, x ? { text: x.text, name: x.name, n: x.n, href: x.href } : { text: dayText(ctx, d), name: '', n: 0 }));
        }
        const head = m.href ? `<a href="${ctx.esc(m.href)}"${m.href.startsWith('#') ? '' : ' data-sec-out'}>${unlink(m.label)}</a>` : unlink(m.label);
        return `<li><span class="m">${head} <span class="n">${ctx.count(m.n)}</span></span><ol class="cells">${cells.join('')}</ol></li>`;
      })
      .join('') +
    `</ol></nav>`
  );
}

/** C5: decades as rows of ten cells, only decades with content. `decadeHref`: the decade's group or page. */
export function yearGrid(
  ctx: Ctx,
  years: ReadonlyMap<number, { n: number; href: string | null; text: string }>,
  o: { decadeHref?: (d: number) => string | null; decade?: (d: number) => { href: string; n: number } | null; label?: string } = {},
): string {
  const decades = [...new Set([...years.keys()].map((y) => Math.floor(y / 10) * 10))].sort((a, b) => a - b);
  if (!decades.length) return '';
  return (
    `<nav class="cal cal-yrs" data-sec-index data-grid="years" aria-label="${ctx.esc(o.label ?? 'Years')}"><ol>` +
    decades
      .map((d) => {
        const cells: string[] = [];
        let total = 0;
        for (let y = d; y < d + 10; y++) {
          const x = years.get(y);
          total += x?.n ?? 0;
          cells.push(cell(ctx, x ? { text: x.text, name: '', n: x.n, href: x.href } : { text: ctx.ui(String(y), hebYear(y)), name: '', n: 0 }));
        }
        // A decade's own group (its count as the group has it: a decade can run over two pages).
        const dg = o.decade?.(d) ?? null;
        if (dg) total = dg.n;
        const href = dg?.href ?? o.decadeHref?.(d) ?? null;
        const lab = ctx.ui(`${d}s`, `${hebYear(d).replace(/["״]/g, '')}…`);
        return `<li><span class="m">${href ? `<a href="${ctx.esc(href)}"${href.startsWith('#') ? '' : ' data-sec-out'}>${lab}</a>` : lab} <span class="n">${ctx.count(total)}</span></span><ol class="cells">${cells.join('')}</ol></li>`;
      })
      .join('') +
    `</ol></nav>`
  );
}

/** C6: range links of an ordered list ("1–25" …), each to `#p-<from>` (or `href(from)`). */
export function partStrip(ctx: Ctx, ranges: readonly { from: number; to: number; href?: string }[]): string {
  if (ranges.length < 2) return '';
  return (
    `<nav class="secs strip" data-sec-index data-grid="parts" aria-label="${ctx.esc('Parts')}"><ol>` +
    ranges.map((r) => `<li><a href="${ctx.esc(r.href ?? `#p-${r.from}`)}">${r.from === r.to ? r.from : `${r.from}–${r.to}`}</a> <span class="n">${r.to - r.from + 1}</span></li>`).join('') +
    `</ol>${expandAll(ctx)}</nav>`
  );
}

/** Ranges of `size` over `n` ordered rows (1-based, inclusive). */
export function ranges(n: number, size = 25): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (let k = 1; k <= n; k += size) out.push({ from: k, to: Math.min(n, k + size - 1) });
  return out;
}

/** C3: who teaches this. `rows` are sorted by the caller (classes, descending); `singles` is the shared last row. */
export interface Teach {
  /** Name HTML (no link). */
  name: string;
  href: string | null;
  langs: string;
  /** "17 in 8 series" or "17". */
  classes: string;
  n: number;
  hours: number;
  /** The Rebbe's own recordings: a body of their own above the teachers. */
  rebbe?: boolean;
}
export function whoTable(ctx: Ctx, all: readonly Teach[], o: { caption?: string; index?: boolean } = {}): string {
  if (!all.length) return '';
  const his = all.filter((r) => r.rebbe);
  const rows = all.filter((r) => !r.rebbe);
  const head =
    `<thead><tr><th scope="col">${ctx.ui('Teacher', 'מגיד שיעור')}</th><th scope="col" class="w-l">${ctx.ui('Language', 'שפה')}</th>` +
    `<th scope="col">${ctx.ui('Recordings', 'הקלטות')}</th><th scope="col" class="w-h">${ctx.ui('Hours', 'שעות')}</th></tr></thead>`;
  const tr = (r: Teach) =>
    `<tr><th scope="row">${r.href ? `<a href="${ctx.esc(r.href)}"${r.href.startsWith('#') ? '' : ' data-sec-out'}>${unlink(r.name)}</a>` : unlink(r.name)}</th>` +
    `<td class="w-l">${r.langs}</td><td data-v="${r.n}"><span class="n">${r.classes}</span></td><td class="w-h" data-v="${r.hours}">${r.hours ? r.hours.toLocaleString('en-US') : ''}</td></tr>`;
  const idx = o.index === false ? '' : ' data-sec-index';
  // Up to 10 rows; over that the first 6, and the rest in a closed block under them.
  const shown = rows.length > 10 ? rows.slice(0, 6) : rows;
  const rest = rows.length > 10 ? rows.slice(6) : [];
  return (
    `<table class="who"${idx}><caption>${o.caption ?? ctx.ui('Who teaches this', 'מי מלמד את זה')}</caption>${head}${his.length ? `<tbody class="who-rebbe">${his.map(tr).join('')}</tbody>` : ''}${shown.length ? `<tbody>${shown.map(tr).join('')}</tbody>` : ''}</table>` +
    (rest.length
      ? `<details class="fold sub-fold"><summary><h3>${ctx.ui(`${rest.length} more teachers, with fewer recordings`, `עוד ${rest.length} מגידי שיעור, עם פחות הקלטות`)}</h3></summary><table class="who"${idx}>${head}<tbody>${rest.map(tr).join('')}</tbody></table></details>`
      : '')
  );
}

/** C8: previous / next among siblings, with the position. Labels are HTML (no links). */
export interface Sib {
  href: string;
  label: string;
}
export function sibs(ctx: Ctx, o: { label: string; prev?: Sib | null; next?: Sib | null; at?: [number, number]; what?: readonly [string, string] }): string {
  if (!o.prev && !o.next) return '';
  const pos = o.at ? `<span class="pos">${ctx.ui(`${o.what ? `${o.what[0]} ` : ''}${o.at[0]} of ${o.at[1]}`, `${o.what ? `${o.what[1]} ` : ''}${o.at[0]} מתוך ${o.at[1]}`)}</span>` : '';
  return (
    `<nav class="sibs" aria-label="${ctx.esc(o.label)}">` +
    (o.prev ? `<a rel="prev" href="${ctx.esc(o.prev.href)}"><span class="vh">${ctx.ui('Previous: ', 'הקודם: ')}</span>${unlink(o.prev.label)}</a>` : '<span></span>') +
    pos +
    (o.next ? `<a rel="next" href="${ctx.esc(o.next.href)}"><span class="vh">${ctx.ui('Next: ', 'הבא: ')}</span>${unlink(o.next.label)}</a>` : '<span></span>') +
    `</nav>`
  );
}

// ---------------------------------------------------------------------------
// Hebrew numerals (day cells, year cells)
// ---------------------------------------------------------------------------

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** 1–999 as Hebrew letters (15 = טו, 16 = טז), no punctuation. */
export function hebNum(n: number): string {
  let s = HUNDREDS[Math.floor(n / 100) % 10]!;
  const r = n % 100;
  if (r === 15) s += 'טו';
  else if (r === 16) s += 'טז';
  else s += TENS[Math.floor(r / 10)]! + ONES[r % 10]!;
  return s;
}
/** 5739 → תשל"ט (the thousands left out). */
export function hebYear(y: number): string {
  const s = hebNum(y % 1000);
  return s.length > 1 ? `${s.slice(0, -1)}"${s.slice(-1)}` : `${s}'`;
}
/** A day number in both interface languages. */
export const dayText = (ctx: Ctx, d: number): string => ctx.ui(String(d), hebNum(d));

/** Text of bilingual HTML in English (for an attribute). */
export const plainText = (html: string): string =>
  html
    .replace(/<t-h>.*?<\/t-h>/g, '')
    .replace(/(<span class="nm"><bdi>.*?<\/bdi>)<bdi lang="he">.*?<\/bdi>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();

/** Closed blocks (not list groups: outline levels, chip lists): `<details class="fold">` with the
 * heading and its count in the summary and the heading's links as the first line inside. All open
 * when they hold 15 items (`<li>`) or fewer together; else only the first, when it holds at most `budget`. */
export function folds(ctx: Ctx, blocks: readonly { head: string; n?: number | null; meta?: string; body: string; id?: string; closed?: boolean }[], o: { level?: 2 | 3; budget?: number } = {}): string {
  const lv = o.level ?? 3;
  const items = (h: string) => (h.match(/<li\b/g) ?? []).length;
  const live = blocks.filter((b) => b.body);
  const all = live.reduce((t, b) => t + items(b.body), 0) <= 15;
  return live
    .map((b, k) => {
      const open = !b.closed && (all || (k === 0 && items(b.body) <= (o.budget ?? 30)));
      const links = (b.head.match(/<a\b[^>]*>.*?<\/a>/g) ?? []).join(' ');
      const meta = b.meta ?? (b.n !== undefined && b.n !== null ? ctx.count(b.n) : '');
      return (
        `<details class="fold sub-fold"${open ? ' open' : ''}${b.id ? ` id="${b.id}"` : ''}><summary><h${lv}>${unlink(b.head)}</h${lv}>${meta ? ` <span class="count">${meta}</span>` : ''}</summary>` +
        (links && links !== b.head ? `<p class="sec-links">${links}</p>` : '') +
        b.body +
        `</details>`
      );
    })
    .join('');
}
