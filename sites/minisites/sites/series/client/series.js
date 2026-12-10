// series: the site's browser script (copied by modules/lib.ts to /series/_/series.<hash>.js).
// It reads only the framework's own progress store in localStorage (`tlt:ms:series:done:<id>`),
// the keys the player and the framework's "mark heard" toggles set, so its views always agree
// with the framework's counters. Everything else (next-up, mark heard, sortable tables, the
// progress file) is the framework's client hooks; this script keeps what is particular to
// this site:
//   - the pace presets on a course page, recomputed from what is left
//   - next-up on a course page (`data-sr-next`, over {p: ids per page, u: URL per page}): a
//     course's pages are an overview and volume pages, not only `page/<n>/`, so the framework's
//     `data-ms-next` (which builds `page/<n>/`) is not used here
//   - the home's "continue" row and the "You" column of the course tables (over the course index)
// Data strings are set with textContent only.

const html = document.documentElement;
const slug = html.getAttribute('data-site') || 'series';
const NS = `tlt:ms:${slug}:`;

const isDone = (id) => { try { return localStorage.getItem(`${NS}done:${id}`) === '1'; } catch { return false; } };
const anyDone = () => { try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(`${NS}done:`)) return true; } catch { /* none */ } return false; };

const cache = new Map();
function json(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return cache.get(url);
}

/** Both chrome strings in spans (CSS shows one). */
function bi(en, hb) {
  const f = document.createDocumentFragment();
  const a = document.createElement('span'); a.className = 'ui-en'; a.textContent = en;
  const b = document.createElement('span'); b.className = 'ui-he'; b.lang = 'he'; b.dir = 'rtl'; b.textContent = hb;
  f.append(a, b);
  return f;
}
const fmt = (n) => n.toLocaleString('en-US');
function pageUrl(base, n) { return n <= 1 ? base : `${base}page/${n}/`; }

function paceText(seconds, min) {
  const days = Math.ceil(seconds / (min * 60));
  if (days <= 0) return ['done', 'הושלם'];
  if (days < 60) return [`${days} days`, `${days} ימים`];
  const months = days / 30.44;
  if (months < 24) return [`${Math.round(months)} months`, `${Math.round(months)} חודשים`];
  const y = Math.round((days / 365.25) * 10) / 10;
  return [`${y} years`, `${y} שנים`];
}

// --- pace presets (course page): "At 30 minutes a day you finish in …", from what is left ----

async function initPace(main) {
  const pace = main.querySelector('[data-sr-pace]');
  if (!pace) return;
  const data = await json(pace.getAttribute('data-sr-pace'));
  if (!data || !Array.isArray(data.p) || !Array.isArray(data.d)) return;
  const flat = data.p.flat();
  let left = 0;
  let heard = 0;
  flat.forEach((id, i) => { if (isDone(id)) heard++; else left += Number(data.d[i]) || 0; });
  const all = Number(pace.getAttribute('data-sr-total')) || 0;
  for (const o of pace.querySelectorAll('.sr-pace-o')) {
    const [en, hb] = paceText(heard > 0 ? left : all, Number(o.getAttribute('data-m')));
    const e = o.querySelector('[data-sr-v="en"]'); if (e) e.textContent = en;
    const h = o.querySelector('[data-sr-v="he"]'); if (h) h.textContent = hb;
  }
}

// --- next-up (course page): "Next up: class 37 of 314 · <title>", linking to its page ----------

async function initNext(main) {
  const box = main.querySelector('[data-sr-next]');
  if (!box) return;
  const data = await json(box.getAttribute('data-sr-next'));
  if (!data || !Array.isArray(data.p)) return;
  const flat = data.p.flat();
  let page = -1, id = null;
  for (let i = 0; i < data.p.length && !id; i++) for (const x of data.p[i]) if (!isDone(x)) { id = x; page = i; break; }
  const heard = flat.filter(isDone).length;
  for (const li of main.querySelectorAll('.ms-row.is-next')) li.classList.remove('is-next');
  box.replaceChildren();
  if (!id) {
    if (heard) { box.append(bi('Course complete', 'הקורס הושלם')); box.hidden = false; }
    return;
  }
  const a = document.createElement('a');
  a.className = 'ms-nextup-a';
  a.href = `${(Array.isArray(data.u) && data.u[page]) || location.pathname}#r${encodeURIComponent(id)}`;
  const at = flat.indexOf(id) + 1;
  a.append(heard === 0 ? bi('Start with class 1', 'התחילו בשיעור 1') : bi(`Next up: class ${fmt(at)} of ${fmt(flat.length)}`, `הבא בתור: שיעור ${fmt(at)} מתוך ${fmt(flat.length)}`));
  const row = main.querySelector(`.ms-row[data-id="${CSS.escape(id)}"]`);
  if (row) {
    row.classList.add('is-next');
    // Once the reader has started, the run or class holding the next part opens (C6) and the
    // strip marks it; a new reader gets the closed outline and the "Start" link opens it.
    for (let g = heard ? row.closest('details') : null; g; g = g.parentElement?.closest('details') ?? null) {
      g.open = true;
      if (g.id) main.querySelector(`[data-grid="parts"] a[href="#${CSS.escape(g.id)}"]`)?.setAttribute('aria-current', 'true');
    }
    const t = row.querySelector('.ms-row-t')?.textContent;
    if (t) { const s = document.createElement('span'); s.className = 'ms-nextup-t'; s.dir = 'auto'; s.textContent = t; a.append(' · ', s); }
  }
  box.append(a);
  box.hidden = false;
}

// --- the course index: the home's "continue" row and the tables' "You" column ----------------

async function initContinue(main) {
  const table = main.querySelector('[data-sr-index]');
  const box = main.querySelector('[data-sr-continue]');
  const url = table?.getAttribute('data-sr-index') || box?.getAttribute('data-sr-continue');
  if (!url || !anyDone()) return;
  const idx = await json(url);
  if (!Array.isArray(idx)) return;
  const byId = new Map();
  const started = [];
  for (const c of idx) {
    const [href, en, hb, n, urls, ...pages] = c;
    const flat = pages.flat();
    const heard = flat.filter(isDone).length;
    const id = decodeURIComponent((href.match(/\/c\/([^/]+)\//) || [])[1] || '');
    byId.set(id, { heard, n });
    if (heard > 0 && heard < flat.length) {
      let page = 1, next = null;
      for (let i = 0; i < pages.length && !next; i++) for (const x of pages[i]) if (!isDone(x)) { next = x; page = i + 1; break; }
      started.push({ id, href, url: (Array.isArray(urls) && urls[page - 1]) || pageUrl(href, page), en, hb, n, heard, page, next, at: next ? flat.indexOf(next) + 1 : 0 });
    }
  }
  for (const cell of main.querySelectorAll('[data-sr-prog]')) {
    const s = byId.get(cell.getAttribute('data-sr-prog'));
    if (!s || !s.heard) continue;
    const p = document.createElement('progress'); p.max = s.n; p.value = s.heard;
    const t = document.createElement('span'); t.className = 'num'; t.textContent = `${fmt(s.heard)}/${fmt(s.n)}`;
    cell.replaceChildren(p, t);
  }
  if (!box || !started.length) return;
  started.sort((a, b) => b.heard / b.n - a.heard / a.n);
  const ol = box.querySelector('ol');
  ol.replaceChildren();
  for (const s of started.slice(0, 6)) {
    const li = document.createElement('li');
    const row = main.querySelector(`tr[data-id="${CSS.escape(s.id)}"]`);
    if (row) li.style.setProperty('--line', row.style.getPropertyValue('--line'));
    const a = document.createElement('a'); a.className = 'sr-cont-t'; a.href = s.href; a.append(bi(s.en, s.hb));
    a.querySelectorAll('span').forEach((x) => { x.dir = 'auto'; });
    const p = document.createElement('progress'); p.max = s.n; p.value = s.heard;
    const m = document.createElement('span'); m.className = 'sr-q'; m.append(bi(`${fmt(s.heard)} of ${fmt(s.n)} heard`, `${fmt(s.heard)} מתוך ${fmt(s.n)} נשמעו`));
    li.append(a, p, m);
    if (s.next) {
      const n = document.createElement('a');
      n.href = `${s.url}#r${encodeURIComponent(s.next)}`;
      n.append(bi(`Next up: class ${fmt(s.at)}`, `הבא בתור: שיעור ${fmt(s.at)}`));
      li.append(n);
    }
    ol.append(li);
  }
  box.hidden = false;
}

// --- run on load, after every <main> swap, and when the heard set changes ---------------------

let last = null;
function init() {
  const main = document.querySelector('main');
  if (!main || main === last) return;
  last = main;
  void initPace(main);
  void initNext(main);
  void initContinue(main);
}
init();
new MutationObserver(init).observe(document.body, { childList: true });
const repace = () => setTimeout(() => { const main = document.querySelector('main'); if (main) { void initPace(main); void initNext(main); } }, 50);
// The player marks a class heard when it plays to its end; the framework's toggles mark by hand.
document.querySelector('ms-player')?.addEventListener('ms-heard', repace);
document.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('.ms-mark')) repace(); });
