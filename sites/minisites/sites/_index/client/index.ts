/**
 * The index's script (/_index/index.<hash>.js): the language and scheme toggles, and the
 * Today strip, filled from /_index/today/<YYYY-MM>.json (built from the luach and the sites'
 * own today rules; no Hebrew date is computed here), and the filter over the collections. Without
 * it the page still works: the language link navigates to ?lang=, the Today tiles go to
 * /<slug>/today (the Worker), and every pill and card shows (the filter field is never rendered).
 */
import { setUiLang, type LangPolicy } from '@tlt/ui/lang';
import { wireNotesSetting } from '@tlt/ui/notes-setting';

const html = document.documentElement;
const he = (): boolean => html.getAttribute('data-ui') === 'he';
const KEY = 'tlt:ms:_index:scheme';

function policy(): LangPolicy | null {
  try {
    return JSON.parse(document.querySelector('meta[name="tlt-ui"]')?.getAttribute('content') ?? 'null') as LangPolicy;
  } catch {
    return null;
  }
}

function relabel(): void {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-he-label]'))) {
    if (!el.dataset['enLabel']) el.dataset['enLabel'] = el.getAttribute('aria-label') ?? '';
    el.setAttribute('aria-label', he() ? (el.dataset['heLabel'] ?? '') : (el.dataset['enLabel'] ?? ''));
  }
  const m = document.querySelector('main');
  const t = he() ? m?.dataset['titleHe'] : m?.dataset['titleEn'];
  if (t) document.title = t;
  const l = document.querySelector<HTMLAnchorElement>('[data-ix-lang]');
  if (l) l.href = `?lang=${he() ? 'en' : 'he'}`;
  const q = document.querySelector<HTMLInputElement>('#ix-q');
  if (q) q.placeholder = he() ? 'סינון האוספים: תניא, סיפורים, שם של מגיד שיעור…' : 'Find a collection: Tanya, stories, a teacher’s name…';
  const p = policy();
  if (p) wireNotesSetting(document, p, () => (he() ? 'he' : 'en'));
}

function isDark(): boolean {
  if (html.classList.contains('wa-dark')) return true;
  if (html.classList.contains('wa-light')) return false;
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (t.closest('[data-ix-lang]')) {
    const p = policy();
    if (!p) return;
    e.preventDefault();
    setUiLang(he() ? 'en' : 'he', p);
    const u = new URL(location.href);
    if (u.searchParams.has(p.query_param)) {
      u.searchParams.delete(p.query_param);
      history.replaceState(history.state, '', u);
    }
    relabel();
  } else if (t.closest('[data-ix-scheme]')) {
    const dark = !isDark();
    html.classList.toggle('wa-dark', dark);
    html.classList.toggle('wa-light', !dark);
    try {
      localStorage.setItem(KEY, dark ? 'dark' : 'light');
    } catch {
      /* private mode */
    }
  }
});

// --- Today ---------------------------------------------------------------------

interface Day {
  h: [string, string];
  dm?: [string, string];
  e?: [string, string][];
  y: string | null;
  p: string | null; pl: [string, string] | null;
  o: string | null; ol: [string, string] | null; on: number;
  k: string | null;
  r: 0 | 1;
}

/** Local civil date, rolling to the next day at 18:00 (the Worker's approximation of sunset). */
function localDay(now = new Date()): string {
  const d = new Date(now.getTime());
  if (d.getHours() >= 18) d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function both(el: Element | null, en: string, heText: string): void {
  if (!el) return;
  const a = document.createElement('span');
  a.className = 'ui-en';
  a.textContent = en;
  const b = document.createElement('span');
  b.className = 'ui-he';
  b.lang = 'he';
  b.dir = 'rtl';
  b.textContent = heText;
  el.replaceChildren(a, b);
}

/** A data string (a Hebrew name on an English page) in its own isolate. */
function value(el: Element | null, label: [string, string]): void {
  if (!el) return;
  const a = document.createElement('bdi');
  a.className = 'ui-en';
  a.textContent = label[1];
  const b = document.createElement('bdi');
  b.className = 'ui-he';
  b.lang = 'he';
  b.textContent = label[0];
  el.replaceChildren(a, b);
}

function when(n: number): [string, string] {
  if (n <= 0) return ['Now', 'עכשיו'];
  if (n === 1) return ['Tomorrow', 'מחר'];
  return [`In ${n} days`, `בעוד ${n} ימים`];
}

async function today(): Promise<void> {
  const box = document.querySelector<HTMLElement>('[data-ix-today]');
  if (!box) return;
  const qd = new URLSearchParams(location.search).get('date');
  const d = qd && /^\d{4}-\d\d-\d\d$/.test(qd) ? qd : localDay();
  let day: Day | null = null;
  try {
    const r = await fetch(`/_index/today/${d.slice(0, 7)}.json`);
    if (r.ok) day = ((await r.json()) as { days: (Day | null)[] }).days[Number(d.slice(8)) - 1] ?? null;
  } catch {
    day = null;
  }
  if (!day) return;
  const hd = box.querySelector('[data-ix-hd]');
  if (hd) {
    const a = document.createElement('bdi');
    a.className = 'ui-en';
    a.textContent = day.h[1];
    const b = document.createElement('bdi');
    b.className = 'ui-he';
    b.lang = 'he';
    b.textContent = day.h[0];
    const c = document.createElement('bdi');
    c.className = 'ui-en ix-hd-he';
    c.lang = 'he';
    c.textContent = day.h[0];
    hd.replaceChildren(c, a, b);
  }
  // The day's named days (Rosh Chodesh Teves, Chanukah day 6 …): Hebrew data, isolated per chip.
  const ev = box.querySelector<HTMLElement>('[data-ix-ev]');
  if (ev && day.e?.length) {
    ev.replaceChildren(...day.e.map((x) => {
      const li = document.createElement('li');
      value(li, x);
      return li;
    }));
    ev.hidden = false;
  }
  const tile = (k: string) => box.querySelector<HTMLAnchorElement>(`[data-ix="${k}"]`);
  const set = (k: string, href: string | null, label: [string, string] | null, w?: [string, string]) => {
    const t = tile(k);
    if (!t) return;
    if (href) t.href = href;
    if (label) value(t.querySelector('[data-ix-v]'), label);
    if (w) both(t.querySelector('[data-ix-w]'), w[0], w[1]);
  };
  set('y', day.y, null, ['Ready to play', 'מוכן להשמעה']);
  set('p', day.p, day.pl);
  set('o', day.o, day.ol, when(day.on));
  set('k', day.k, day.dm ?? day.h, ['Farbrengens and sichos of this date', 'התוועדויות ושיחות מתאריך זה']);
  // The calendar slot: one of parsha / moadim is "in season".
  const want = day.r ? 'before_yom_tov' : 'otherwise';
  for (const el of Array.from(box.querySelectorAll<HTMLElement>('[data-ix-rot]'))) {
    el.classList.toggle('ix-in-season', el.dataset['ixRot'] === want);
  }
  box.classList.add('ix-today-ready');
}

// --- Filter --------------------------------------------------------------------
// Matches the query against each card's `data-f` (slug, names, short names and taglines in both
// languages, folded by build.ts `fold`), whatever the interface language. Pills, cards, directory
// rows and group sections with no match are hidden; with none at all, a link to Explore's search.

// --- Directory fold (phone) ----------------------------------------------------
// A big group (teachers) shows its first pills on a phone, then a button that shows the rest in
// place. The CSS hides `.ix-later` only under `.ix-fold:not(.ix-open)` on a narrow screen, so with
// no script, on a wide screen or while the filter has text, every pill shows.
function foldDirectory(): void {
  for (const row of document.querySelectorAll<HTMLElement>('.ix-dir-many')) {
    if (!row.querySelector('.ix-later')) continue;
    const n = row.querySelectorAll('.ix-pills > li[data-slug]').length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ix-pill ix-more';
    both(b, `Show all ${n}`, `להציג את כל ה־${n}`);
    b.addEventListener('click', () => {
      row.classList.add('ix-open');
      b.remove();
      row.querySelector<HTMLElement>('.ix-later a')?.focus();
    });
    row.append(b);
    row.classList.add('ix-fold');
  }
}

/** Same folding as build.ts `fold`. */
const fold = (s: string): string =>
  s.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').replace(/['"`׳״’‘“”]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function filter(): void {
  const box = document.querySelector<HTMLElement>('[data-ix-find]');
  if (!box) return;
  const explore = box.dataset['explore'] ?? '';
  const input = document.createElement('input');
  input.type = 'search';
  input.id = 'ix-q';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-describedby', 'ix-none');
  const label = document.createElement('label');
  label.className = 'ix-vh';
  label.htmlFor = 'ix-q';
  both(label, 'Find a collection', 'סינון האוספים');
  const none = document.createElement('p');
  none.className = 'ix-none';
  none.id = 'ix-none';
  none.setAttribute('role', 'status');
  none.hidden = true;
  box.prepend(label, input, none);
  relabel();

  const cards = Array.from(document.querySelectorAll<HTMLElement>('.ix-card[data-f]')).map((a) => ({ slug: a.dataset['slug'] ?? '', f: a.dataset['f'] ?? '', li: a.closest('li') as HTMLElement }));
  const pills = Array.from(document.querySelectorAll<HTMLElement>('.ix-pills > li[data-slug]'));
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.ix-dir-row, .ix-group'));
  const groupsFold = Array.from(document.querySelectorAll<HTMLDetailsElement>('.ix-gd'));
  let hits: string[] = [];

  const run = (): void => {
    const raw = input.value.trim();
    const q = fold(raw);
    const on = new Set(cards.filter((c) => !q || c.f.includes(q)).map((c) => c.slug));
    hits = [...on];
    for (const c of cards) c.li.hidden = !on.has(c.slug);
    for (const p of pills) p.hidden = !on.has(p.dataset['slug'] ?? '');
    for (const r of rows) r.hidden = !r.querySelector('li[data-slug]:not([hidden])');
    // While the filter has text, every group with a match is open; cleared, groups return as they were.
    for (const d of groupsFold) {
      if (q && !('ixWas' in d.dataset)) d.dataset['ixWas'] = d.open ? '1' : '';
      if (q) d.open = true;
      else if ('ixWas' in d.dataset) { d.open = d.dataset['ixWas'] === '1'; delete d.dataset['ixWas']; }
    }
    for (const el of document.querySelectorAll('[data-ix-today], .ix-door')) el.toggleAttribute('hidden', !!q);
    document.querySelector<HTMLElement>('.ix-dir')?.classList.toggle('ix-q', !!q);
    none.hidden = !q || on.size > 0;
    document.querySelector<HTMLElement>('.ix-dir')?.toggleAttribute('hidden', on.size === 0);
    if (!none.hidden) {
      const a = document.createElement('a');
      a.href = `${explore}/browse?q=${encodeURIComponent(raw)}`;
      both(a, 'search every recording for it', 'חיפוש בכל ההקלטות');
      const t = document.createElement('span');
      both(t, `No collection matches “${raw}” · `, `אין אוסף שמתאים ל״${raw}״ · `);
      none.replaceChildren(t, a);
    }
  };
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && hits.length === 1 && input.value.trim()) location.href = `/${hits[0]}/`;
    else if (e.key === 'Escape') { input.value = ''; run(); }
  });
}

// --- Closed groups ---------------------------------------------------------------
// The groups below the Today strip are closed; the directory's group label (`#g-<key>`) opens its group.
function openGroups(): void {
  const open = (): void => {
    const id = decodeURIComponent(location.hash.slice(1));
    const d = id.startsWith('g-') ? document.getElementById(id)?.querySelector<HTMLDetailsElement>('.ix-gd') : null;
    if (d) d.open = true;
  };
  window.addEventListener('hashchange', open);
  // A second click on the same label fires no hashchange.
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a.ix-dir-g')) a.addEventListener('click', () => setTimeout(open));
  open();
}

foldDirectory();
openGroups();
filter();
relabel();
void today();
