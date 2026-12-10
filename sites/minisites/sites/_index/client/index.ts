/**
 * The index's script (/_index/index.<hash>.js): the language and scheme toggles, and the
 * Today strip, filled from /_index/today/<YYYY-MM>.json (built from the luach and the sites'
 * own today rules; no Hebrew date is computed here). Without it the page still works: the
 * language link navigates to ?lang=, and the Today tiles go to /<slug>/today (the Worker).
 */
import { setUiLang, type LangPolicy } from '@tlt/ui/lang';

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
  set('k', day.k, [day.h[0].replace(/\s+\S+$/, ''), day.h[1].replace(/\s+\d+$/, '')], ['Farbrengens and sichos of this date', 'התוועדויות ושיחות מתאריך זה']);
  // The calendar slot: one of parsha / moadim is "in season".
  const want = day.r ? 'before_yom_tov' : 'otherwise';
  for (const el of Array.from(box.querySelectorAll<HTMLElement>('[data-ix-rot]'))) {
    el.classList.toggle('ix-in-season', el.dataset['ixRot'] === want);
  }
  box.classList.add('ix-today-ready');
}

relabel();
void today();
