/**
 * Shared client hooks (REQUESTS.md batch 2), so a site needs no JS of its own. Each is driven by
 * markup a module writes; everything reads and writes only the framework store's keys
 * (`tlt:ms:<slug>:done:<id>`, `…:pos:<id>`), so every counter on the site agrees.
 *
 *   data-ms-chips="d"            duration chips; a chip's data-v is "lo-hi" in seconds (either end may be
 *                                empty). Filters like the language chips (Play all skips hidden rows;
 *                                paged lists filter through their shard). util.durChips writes them.
 *   data-ms-run="<key>"          on rows: a shuffled queue keeps rows sharing a key together, in page order
 *   data-ms-random               a container of items (`[data-ms-random-item]`, else its `li`s) with a
 *                                trigger `[data-ms-random-go]`: picks one visible item; plays its rows when it
 *                                has playable rows, else follows its first link
 *   data-ms-random="<url>"       the same over a shard of links (string[]) instead of items on the page: opens
 *                                a random one and starts it, the row its `#r<id>` names, else the page's
 *                                first "Play all" (client/main.ts)
 *   <time data-ms-countdown datetime="YYYY-MM-DD">  filled with "today" / "tomorrow" / "in 12 days"
 *   data-ms-ids="<url>"          (on a [data-ms-course] progress) a shard of ids: string[], or
 *                                {ids, d} with seconds per id; with data-ms-hours the bar is weighted by d
 *   data-ms-ids-groups="<url>"   a shard of id groups (string[][]); the block's <progress> and
 *                                [data-ms-heard] count groups with any heard id (Rambam chapters)
 *   data-ms-marks                on a container: a "mark heard" toggle on each of its rows
 *   data-ms-next="<url>"         a next-up link over a course shard {p: string[][] ids per page, d?: seconds,
 *                                u?: string[] the URL of each page}; without `u`, data-ms-base is the course's
 *                                first page and page n is <base>page/<n>/; [data-ms-left] gets hours left
 *   data-ms-io                   export/import of the progress file: [data-ms-export] button,
 *                                input[type=file][data-ms-import], [data-ms-io-n], [data-ms-io-msg]
 *   data-ms-seek="<seconds>"    with data-ms-for="<recording id>": plays that row (`#r<id>`) from there, or
 *                                seeks when it is already playing (a recording's chapters; client/main.ts)
 *   table[data-ms-table]         sortable: header buttons [data-ms-sort="<key>"] sort rows by data-<key>
 *                                (numeric unless the button has data-ms-text)
 * Every block that shows a share also gets `--p` (0…1) for CSS rings and bars.
 */
import { STRINGS, type StringKey } from '../shared/i18n';
import { ns, slug, store } from './store';

// --- small helpers -------------------------------------------------------------------

/** Both chrome strings in spans (CSS shows one); `{a}`-style slots filled from `vars`. */
export function biNode(k: StringKey | readonly [string, string], vars: Record<string, string | number> = {}, doc: Document = document): DocumentFragment {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, x: string) => String(vars[x] ?? ''));
  const [en, he] = typeof k === 'string' ? STRINGS[k] : k;
  const f = doc.createDocumentFragment();
  const a = doc.createElement('span');
  a.className = 'ui-en';
  a.textContent = fill(en);
  const b = doc.createElement('span');
  b.className = 'ui-he';
  b.lang = 'he';
  b.dir = 'rtl';
  b.textContent = fill(he);
  f.append(a, b);
  return f;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** Hours as the build rounds them (one decimal under ten). */
export function hrs(s: number): number {
  const h = s / 3600;
  return h >= 10 ? Math.round(h) : Math.round(h * 10) / 10;
}

const shardCache = new Map<string, Promise<unknown>>();
export function shard<T>(url: string): Promise<T | null> {
  let p = shardCache.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    shardCache.set(url, p);
  }
  return p as Promise<T | null>;
}

// --- durations -------------------------------------------------------------------------

/** Does a duration (seconds, from data-d) fall in a chip's "lo-hi" range? An empty range passes all. */
export function inRange(d: string | undefined, range: string): boolean {
  if (!range) return true;
  const [lo, hi] = range.split('-');
  const n = Number(d);
  if (!d || !Number.isFinite(n) || n <= 0) return false;
  if (lo && n < Number(lo)) return false;
  if (hi && n >= Number(hi)) return false;
  return true;
}

// --- shuffle ---------------------------------------------------------------------------

/**
 * Shuffles a queue, keeping rows that share `data-ms-run` together as one block in their page
 * order (a story and its next parts). `rnd` is injectable for tests.
 */
export function shuffleRuns<T extends Element>(rows: T[], rnd: () => number = Math.random): T[] {
  const blocks: T[][] = [];
  const byKey = new Map<string, T[]>();
  for (const r of rows) {
    const k = r.getAttribute('data-ms-run');
    if (!k) {
      blocks.push([r]);
      continue;
    }
    let b = byKey.get(k);
    if (!b) {
      b = [];
      byKey.set(k, b);
      blocks.push(b);
    }
    b.push(r);
  }
  for (let i = blocks.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [blocks[i], blocks[j]] = [blocks[j] as T[], blocks[i] as T[]];
  }
  return blocks.flat();
}

// --- countdowns --------------------------------------------------------------------------

/** Days from `today` to `target` (both YYYY-MM-DD). */
export function daysBetween(today: string, target: string): number {
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

/** The string key and count for a countdown, or null for an unreadable date. */
export function countdown(today: string, target: string): { k: StringKey; n: number } | null {
  if (!/^\d{4}-\d\d-\d\d/.test(target)) return null;
  const n = daysBetween(today, target.slice(0, 10));
  if (!Number.isFinite(n)) return null;
  if (n === 0) return { k: 'cdToday', n };
  if (n === 1) return { k: 'cdTomorrow', n };
  return n > 0 ? { k: 'cdIn', n } : { k: 'cdAgo', n: -n };
}

export function initCountdowns(root: ParentNode, today: string): void {
  for (const t of Array.from(root.querySelectorAll<HTMLTimeElement>('time[data-ms-countdown]'))) {
    const c = countdown(today, t.getAttribute('datetime') ?? '');
    if (!c) continue;
    if (!t.title && t.textContent?.trim()) t.title = t.textContent.trim();
    t.replaceChildren(biNode(c.k, { n: fmt(c.n) }));
    t.classList.add('is-counted');
  }
}

// --- random pick ---------------------------------------------------------------------------

export type Starter = (rows: Element[]) => void;

function randomItems(box: Element): HTMLElement[] {
  const marked = Array.from(box.querySelectorAll<HTMLElement>('[data-ms-random-item]'));
  const items = marked.length ? marked : Array.from(box.querySelectorAll<HTMLElement>('li'));
  return items.filter((x) => !x.hidden && !x.closest('[hidden]') && !x.closest('[data-ms-random-go]'));
}

/** Picks a random item of a [data-ms-random] box: plays its rows, or follows its first link. */
export function pickRandom(box: Element, play: Starter, rnd: () => number = Math.random): HTMLElement | null {
  const items = randomItems(box);
  if (!items.length) return null;
  const it = items[Math.floor(rnd() * items.length)] as HTMLElement;
  const rows = (it.matches('.ms-row') ? [it] : Array.from(it.querySelectorAll('.ms-row'))).filter((r) => !r.classList.contains('ms-row-linkonly'));
  if (rows.length) play(rows);
  else it.querySelector<HTMLAnchorElement>('a[href]')?.click();
  return it;
}

/** A random link of a `data-ms-random="<url>"` shard. */
export async function randomHref(url: string, rnd: () => number = Math.random): Promise<string | null> {
  const list = await shard<string[]>(url);
  return Array.isArray(list) ? (list[Math.floor(rnd() * list.length)] ?? null) : null;
}

// --- progress ---------------------------------------------------------------------------------

type IdShard = string[] | { ids: string[]; d?: number[] } | { p: string[][]; d?: number[] };

/** Ids (flat) and seconds per id from any of the shard shapes. */
export function readIds(s: IdShard | null): { ids: string[]; d: number[] | null } {
  if (!s) return { ids: [], d: null };
  if (Array.isArray(s)) return { ids: s, d: null };
  const ids = 'ids' in s ? s.ids : s.p.flat();
  return { ids, d: Array.isArray(s.d) && s.d.length === ids.length ? s.d : null };
}

/** Heard share: count of ids, or seconds when `d` is given. */
export function heardOf(ids: string[], d: number[] | null, isDone: (id: string) => boolean): { have: number; total: number } {
  let have = 0;
  let total = 0;
  ids.forEach((id, i) => {
    const w = d ? (d[i] ?? 0) : 1;
    total += w;
    if (isDone(id)) have += w;
  });
  return { have, total };
}

/** Groups with any heard id. */
export function groupsHeard(groups: string[][], isDone: (id: string) => boolean): number {
  return groups.filter((g) => g.some(isDone)).length;
}

function setBlock(c: Element, have: number, total: number, text: string): void {
  const p = c.querySelector('progress');
  if (p) {
    if (total > 0 && Number(p.max) !== total) p.max = total;
    p.value = have;
  }
  const t = c.querySelector('[data-ms-heard]');
  if (t) t.textContent = text;
  (c as HTMLElement).style?.setProperty('--p', String(total > 0 ? have / total : 0));
}

/** Course progress blocks ([data-ms-course]) and id-group blocks ([data-ms-ids-groups]). */
export function updateCounters(root: ParentNode): void {
  const done = (id: string) => store.isDone(id);
  for (const c of Array.from(root.querySelectorAll('[data-ms-course]'))) {
    const holder = c.querySelector('[data-ms-ids]');
    const url = holder?.getAttribute('data-ms-ids');
    const hoursMode = !!c.querySelector('[data-ms-hours]');
    if (url) {
      void shard<IdShard>(url).then((s) => {
        const { ids, d } = readIds(s);
        const h = heardOf(ids, hoursMode ? d : null, done);
        setBlock(holder ?? c, h.have, h.total, hoursMode ? fmt(hrs(h.have)) : String(h.have));
      });
    } else {
      const rows = Array.from(c.querySelectorAll('.ms-row[data-id]'));
      const ids = rows.map((r) => r.getAttribute('data-id') ?? '');
      const d = hoursMode ? rows.map((r) => Number(r.getAttribute('data-d')) || 0) : null;
      const h = heardOf(ids, d, done);
      setBlock(c.querySelector('[data-ms-progress]') ?? c, h.have, h.total, hoursMode ? fmt(hrs(h.have)) : String(h.have));
    }
  }
  for (const g of Array.from(root.querySelectorAll('[data-ms-ids-groups]'))) {
    const url = g.getAttribute('data-ms-ids-groups');
    if (!url) continue;
    void shard<string[][]>(url).then((groups) => {
      if (!Array.isArray(groups)) return;
      const n = groupsHeard(groups, done);
      setBlock(g, n, groups.length, String(n));
    });
  }
}

// --- mark heard ------------------------------------------------------------------------------

export function initMarks(root: ParentNode, after: () => void): void {
  for (const box of Array.from(root.querySelectorAll('[data-ms-marks]'))) {
    for (const li of Array.from(box.querySelectorAll<HTMLElement>('.ms-row[data-id]'))) {
      if (li.querySelector('.ms-mark')) continue;
      const id = li.getAttribute('data-id') as string;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ms-mark';
      const paint = () => {
        const on = store.isDone(id);
        li.classList.toggle('is-heard', on);
        b.setAttribute('aria-pressed', String(on));
        b.replaceChildren(biNode(on ? 'markedHeard' : 'markHeard'));
      };
      paint();
      b.addEventListener('click', () => {
        store.setDone(id, !store.isDone(id));
        paint();
        after();
      });
      (li.querySelector('.ms-row-links') ?? li).append(b);
    }
  }
}

// --- next up --------------------------------------------------------------------------------

export function pageUrl(base: string, n: number): string {
  return n <= 1 ? base : `${base}page/${n}/`;
}

/** The first id not heard, its page (1-based) and position (1-based), or null when all are heard. */
export function nextUp(pages: string[][], isDone: (id: string) => boolean): { id: string; page: number; at: number } | null {
  let at = 0;
  for (let i = 0; i < pages.length; i++) {
    for (const id of pages[i] as string[]) {
      at++;
      if (!isDone(id)) return { id, page: i + 1, at };
    }
  }
  return null;
}

export async function initNext(root: ParentNode): Promise<void> {
  for (const box of Array.from(root.querySelectorAll<HTMLElement>('[data-ms-next]'))) {
    const data = await shard<{ p: string[][]; d?: number[]; u?: string[] }>(box.getAttribute('data-ms-next') as string);
    if (!data || !Array.isArray(data.p)) continue;
    const base = box.getAttribute('data-ms-base') ?? location.pathname;
    const flat = data.p.flat();
    const done = (id: string) => store.isDone(id);
    const n = nextUp(data.p, done);
    const heard = flat.filter(done).length;
    for (const li of Array.from(document.querySelectorAll('.ms-row.is-next'))) li.classList.remove('is-next');
    box.replaceChildren();
    if (!n) box.append(biNode('courseDone'));
    else {
      const a = document.createElement('a');
      a.className = 'ms-nextup-a';
      // `u`: a course whose pages are not <base>page/<n>/ (jacobson's chapters) names each page's URL.
      a.href = `${data.u?.[n.page - 1] ?? pageUrl(base, n.page)}#r${encodeURIComponent(n.id)}`;
      a.append(heard === 0 ? biNode('nextUpStart') : biNode('nextUp', { n: fmt(n.at), t: fmt(flat.length) }));
      const row = document.querySelector(`.ms-row[data-id="${CSS.escape(n.id)}"]`);
      if (row) {
        row.classList.add('is-next');
        // C6: the range holding the next part opens, and the strip marks it.
        const g = row.closest('details');
        if (g) {
          g.open = true;
          if (g.id) document.querySelector(`[data-grid="parts"] a[href="#${g.id}"]`)?.setAttribute('aria-current', 'true');
        }
        const t = row.querySelector('.ms-row-t')?.textContent;
        if (t) {
          const s = document.createElement('span');
          s.className = 'ms-nextup-t';
          s.dir = 'auto';
          s.textContent = t;
          a.append(' · ', s);
        }
      }
      box.append(a);
    }
    if (Array.isArray(data.d) && heard > 0) {
      const left = flat.reduce((acc, id, i) => acc + (done(id) ? 0 : (data.d?.[i] ?? 0)), 0);
      const all = data.d.reduce((x, y) => x + y, 0);
      const span = document.createElement('span');
      span.className = 'ms-left';
      span.setAttribute('data-ms-left', String(left));
      span.append(' · ', biNode('hoursLeft', { a: fmt(hrs(left)), b: fmt(hrs(all)) }));
      box.append(span);
    }
    box.hidden = false;
  }
}

// --- progress file ----------------------------------------------------------------------------

export const PROGRESS_FORMAT = 'tlt-minisite-progress';
const ID_RE = /^[\w.-]{1,64}$/;

function lsKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(ns)) out.push(k.slice(ns.length));
    }
  } catch {
    /* none */
  }
  return out;
}

export function doneIds(): string[] {
  return lsKeys().filter((k) => k.startsWith('done:')).map((k) => k.slice(5));
}

export interface ProgressFile { format: string; version: 1; site: string; exported: string; done: string[]; pos: Record<string, number> }

export function exportProgress(now = new Date()): ProgressFile {
  const pos: Record<string, number> = {};
  for (const k of lsKeys()) if (k.startsWith('pos:')) pos[k.slice(4)] = store.position(k.slice(4));
  return { format: PROGRESS_FORMAT, version: 1, site: slug, exported: now.toISOString(), done: doneIds().sort(), pos };
}

/** Merges a progress file: marks its heard ids (never unmarks), keeps a position only where none is. Returns ids added; throws on a foreign file. */
export function importProgress(d: unknown): number {
  const f = d as Partial<ProgressFile> | null;
  if (!f || f.format !== PROGRESS_FORMAT || !Array.isArray(f.done)) throw new Error('format');
  let added = 0;
  for (const id of f.done) {
    if (typeof id !== 'string' || !ID_RE.test(id) || store.isDone(id)) continue;
    store.setDone(id, true);
    added++;
  }
  if (f.pos && typeof f.pos === 'object') {
    for (const [id, s] of Object.entries(f.pos)) {
      if (!ID_RE.test(id) || store.isDone(id) || !(Number(s) > 0)) continue;
      if (!(store.position(id) > 0)) store.setPosition(id, Number(s));
    }
  }
  return added;
}

export function initIO(root: ParentNode): void {
  const box = root.querySelector<HTMLElement>('[data-ms-io]');
  if (!box || box.dataset['bound']) return;
  box.dataset['bound'] = '1';
  const n = box.querySelector('[data-ms-io-n]');
  const msg = box.querySelector('[data-ms-io-msg]');
  if (n) n.textContent = fmt(doneIds().length);
  const flash = sessionStorage.getItem('ms-imported');
  if (flash && msg) {
    sessionStorage.removeItem('ms-imported');
    msg.replaceChildren(biNode('imported', { n: flash }));
  }
  box.querySelector('[data-ms-export]')?.addEventListener('click', () => {
    const data = exportProgress();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}-progress-${data.exported.slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    msg?.replaceChildren(biNode('exported', { n: fmt(data.done.length) }));
  });
  box.querySelector<HTMLInputElement>('[data-ms-import]')?.addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      const added = importProgress(JSON.parse(await f.text()));
      sessionStorage.setItem('ms-imported', fmt(added));
      location.reload();
    } catch {
      msg?.replaceChildren(biNode('badFile'));
    }
    input.value = '';
  });
}

// --- sortable tables ------------------------------------------------------------------------

export function initTables(root: ParentNode): void {
  for (const t of Array.from(root.querySelectorAll<HTMLTableElement>('table[data-ms-table]'))) {
    for (const b of Array.from(t.querySelectorAll<HTMLButtonElement>('[data-ms-sort]'))) {
      if (b.dataset['bound']) continue;
      b.dataset['bound'] = '1';
      b.addEventListener('click', () => sortTable(t, b));
    }
  }
}

export function sortTable(t: HTMLTableElement, b: HTMLElement): void {
  const key = b.getAttribute('data-ms-sort') ?? '';
  const th = b.closest('th');
  const text = b.hasAttribute('data-ms-text');
  const cur = th?.getAttribute('aria-sort');
  const asc = cur === 'descending' || (cur !== 'ascending' && text);
  for (const x of Array.from(t.querySelectorAll('thead th'))) x.removeAttribute('aria-sort');
  th?.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
  const tb = t.tBodies[0];
  if (!tb) return;
  const rows = Array.from(tb.rows);
  rows.sort((x, y) => {
    const a = x.getAttribute(`data-${key}`) ?? '';
    const z = y.getAttribute(`data-${key}`) ?? '';
    const r = text ? a.localeCompare(z) : Number(a) - Number(z);
    return asc ? r : -r;
  });
  tb.append(...rows);
}
