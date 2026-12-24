/**
 * filter.js (concept-static.md, "JavaScript on the page"): narrows the rows a list page has
 * already rendered, and sorts tables. Nothing is fetched.
 *
 * Lists: a `[data-filter]` element holds recording rows `.rec` (A1's `recordingRow`) that
 * carry `data-sp` (speaker id, empty for none), `data-l` (`he`/`yi`/`en`, or empty) and
 * `data-d` (seconds, or empty); `data-rebbe` marks the Rebbe's own recordings, first in the speaker menu. The speaker's name is read from the row's
 * `a[href^="/speakers/"]`. Rows may sit in `[data-group]` wrappers (by speaker, by work…); a
 * wrapper whose rows are all hidden is hidden too; a collapsible one (`details[data-sec]`) with
 * a match opens while the filter is on. Above the list come a text filter (the
 * shared Hebrew normalizer, so nikud, gershayim and final letters do not matter) and selects
 * for speaker, language and duration, each shown only when the list has more than one value.
 * On a narrow screen the selects move into a Web Awesome drawer, loaded on demand.
 *
 * Tables: every `<th>` of a `table[data-sort]` becomes a sort button; a cell's `data-v`
 * (a number) is its sort key, else its text.
 */
import { normalize } from '@tlt/data-client';
import { DUR_LABELS, LANGS, h, select, tr } from './util';

const BOUNDS = [600, 1200, 1800, 2700, 3600];
const bucket = (s: number) => BOUNDS.filter((b) => s >= b).length;

export function init(root: ParentNode): void {
  for (const t of root.querySelectorAll<HTMLTableElement>('table[data-sort]')) sortable(t);
  for (const l of root.querySelectorAll<HTMLElement>('[data-filter]')) filterable(l);
}

function filterable(list: HTMLElement): void {
  if (list.dataset['ready']) return;
  list.dataset['ready'] = '1';
  const rows = [...list.querySelectorAll<HTMLElement>('.rec')].map((el) => {
    const d = el.dataset['d'];
    return {
      el,
      sp: el.dataset['sp'] ?? '',
      l: el.dataset['l'] ?? '',
      b: d ? String(bucket(+d)) : '',
      text: normalize(el.textContent ?? ''),
    };
  });
  const groups = [...list.querySelectorAll<HTMLElement>('[data-group]')];
  const names = new Map<string, string>();
  // The Rebbe first, then the speakers by count (owner decision 23).
  const his = new Set(rows.filter((r) => r.el.dataset['rebbe'] !== undefined).map((r) => r.sp));
  const tally = (k: 'sp' | 'l' | 'b') => {
    const m = new Map<string, number>();
    for (const r of rows) if (r[k] || k === 'sp') m.set(r[k], (m.get(r[k]) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  for (const r of rows)
    if (!names.has(r.sp)) {
      const a = r.el.querySelector('a[href^="/speakers/"]');
      if (a) names.set(r.sp, a.textContent!.trim());
    }

  const text = h('input', { type: 'search', 'aria-label': tr('Filter this list', 'סינון הרשימה'), placeholder: tr('Filter this list', 'סינון הרשימה') });
  const sels: [HTMLSelectElement, 'sp' | 'l' | 'b'][] = [];
  const fx = h('span', { class: 'tlt-fx' });
  const add = (k: 'sp' | 'l' | 'b', label: string, all: string, opts: [string, string][]) => {
    if (opts.length < 2) return;
    const s = select(label, all, opts);
    sels.push([s, k]);
    fx.append(s);
  };
  add('sp', tr('Speaker', 'מגיד שיעור'), tr('All speakers', 'כל המגידים'),
    tally('sp').sort((a, b) => +his.has(b[0]) - +his.has(a[0])).map(([v, n]) => [v, `${names.get(v) ?? (v ? '#' + v : tr('Speaker not listed', 'ללא שם מגיד'))} (${n})`]));
  add('l', tr('Language', 'שפה'), tr('All languages', 'כל השפות'),
    tally('l').map(([v, n]) => [v, `${LANGS[v] ? tr(...LANGS[v]) : v} (${n})`]));
  add('b', tr('Length', 'אורך'), tr('Any length', 'כל אורך'),
    tally('b').sort((a, b) => +a[0] - +b[0]).map(([v, n]) => [v, `${tr(...DUR_LABELS[+v]!)} (${n})`]));
  const out = h('output', { 'aria-live': 'polite' });
  const bar = h('div', { class: 'tlt-filter', role: 'search', 'aria-label': tr('Filter this list', 'סינון הרשימה') }, text, fx, out);
  list.before(bar);

  if (sels.length && matchMedia('(max-width: 40rem)').matches) {
    const btn = h('button', { type: 'button' }, tr('Filters', 'סינון'));
    fx.replaceWith(btn);
    let open: (() => void) | undefined;
    btn.onclick = async () => {
      open ??= (await import('./wa')).drawer(tr('Filters', 'סינון'), fx);
      open();
    };
  }

  const apply = () => {
    const words = normalize(text.value).split(' ').filter(Boolean);
    let shown = 0;
    for (const r of rows) {
      const ok = sels.every(([s, k]) => !s.value || s.value === r[k]) && words.every((w) => r.text.includes(w));
      r.el.hidden = !ok;
      if (ok) shown++;
    }
    const on = words.length > 0 || sels.some(([s]) => s.value);
    for (const g of groups) {
      const has = !!g.querySelector('.rec:not([hidden])');
      g.hidden = !has;
      // A collapsible group with a match opens while the filter is on, and goes back to how it was after.
      if (g instanceof HTMLDetailsElement) {
        if (on) {
          g.dataset['o'] ??= g.open ? '1' : '';
          g.open = has;
        } else if (g.dataset['o'] !== undefined) {
          g.open = g.dataset['o'] === '1';
          delete g.dataset['o'];
        }
      }
    }
    out.value =
      shown === rows.length ? '' : tr(`Showing ${shown} of ${rows.length}`, `מוצגות ${shown} מתוך ${rows.length}`);
  };
  text.oninput = apply;
  for (const [s] of sels) s.onchange = apply;
}

function sortable(t: HTMLTableElement): void {
  if (t.dataset['ready']) return;
  t.dataset['ready'] = '1';
  const body = t.tBodies[0];
  const head = t.tHead?.rows[0];
  if (!body || !head) return;
  const coll = new Intl.Collator(document.documentElement.lang || undefined, { numeric: true });
  [...head.cells].forEach((th, i) => {
    const b = h('button', { type: 'button', class: 'tlt-sort' }, ...th.childNodes);
    th.append(b);
    b.onclick = () => {
      const asc = th.getAttribute('aria-sort') !== 'ascending';
      for (const c of head.cells) c.removeAttribute('aria-sort');
      th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
      const val = (r: HTMLTableRowElement) => {
        const c = r.cells[i];
        return c?.dataset['v'] ?? c?.textContent?.trim() ?? '';
      };
      const rows = [...body.rows];
      const num = rows.every((r) => val(r) === '' || !isNaN(+val(r)));
      rows.sort((x, y) => {
        const a = val(x);
        const z = val(y);
        return (asc ? 1 : -1) * (num ? +a - +z : coll.compare(a, z));
      });
      body.append(...rows);
    };
  });
}
