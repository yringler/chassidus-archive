// series: the site's browser script (copied by modules/lib.ts to /series/_/series.<hash>.js).
// It reads and writes only the framework's own progress store in localStorage
// (`tlt:ms:series:done:<id>`, `…:pos:<id>`), the same keys the player sets when a class plays
// to its end, so the framework's counters and these views always agree.
//   - next-up link on a course page (from the course's id shard, across its pages)
//   - pace from what is left
//   - "mark heard" on each station (for classes heard elsewhere)
//   - the home's "continue" row and the "You" column of the course tables
//   - sortable tables, the "no match" note of the catalogue filters
//   - export / import of progress as a small JSON file (/how/)
// Data strings are set with textContent only.

const html = document.documentElement;
const slug = html.getAttribute('data-site') || 'series';
const NS = `tlt:ms:${slug}:`;
const FORMAT = 'tlt-minisite-progress';


const ls = {
  get(k) { try { return localStorage.getItem(NS + k); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(NS + k); else localStorage.setItem(NS + k, v); } catch { /* best effort */ } },
  keys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(NS)) out.push(k.slice(NS.length)); } } catch { /* none */ } return out; },
};
const isDone = (id) => ls.get(`done:${id}`) === '1';
const doneIds = () => ls.keys().filter((k) => k.startsWith('done:')).map((k) => k.slice(5));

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
const hrs = (s) => { const h = s / 3600; return h >= 10 ? Math.round(h) : Math.round(h * 10) / 10; };

// --- counters (the framework's [data-ms-course] blocks, refreshed after "mark heard") --------

async function refreshCounters(root) {
  for (const c of root.querySelectorAll('[data-ms-course]')) {
    const url = c.querySelector('[data-ms-ids]')?.getAttribute('data-ms-ids');
    let n;
    if (url) { const ids = (await json(url)) || []; n = ids.filter(isDone).length; }
    else n = Array.from(c.querySelectorAll('.ms-row[data-id]')).filter((r) => isDone(r.getAttribute('data-id'))).length;
    const p = c.querySelector('progress'); if (p) p.value = n;
    const t = c.querySelector('[data-ms-heard]'); if (t) t.textContent = String(n);
  }
}

// --- course page ------------------------------------------------------------------------

async function initCourse(main) {
  const box = main.querySelector('[data-sr-next]');
  if (!box) return;
  const data = await json(box.getAttribute('data-sr-next'));
  if (!data || !Array.isArray(data.p)) return;
  const base = box.getAttribute('data-sr-base') || location.pathname;
  const flat = data.p.flat();
  const total = flat.length;
  let at = -1, page = 1, seen = 0;
  for (let i = 0; i < data.p.length && at < 0; i++) {
    for (const id of data.p[i]) { if (!isDone(id)) { at = flat.indexOf(id); page = i + 1; break; } seen++; }
  }
  const heard = flat.filter(isDone).length;
  box.replaceChildren();
  for (const li of main.querySelectorAll('.sr-st.sr-is-next')) li.classList.remove('sr-is-next');
  if (at < 0) {
    box.append(bi('Course complete: every class is marked heard.', 'הקורס הושלם: כל השיעורים סומנו כנשמעו.'));
  } else {
    const id = flat[at];
    const a = document.createElement('a');
    a.href = `${pageUrl(base, page)}#r${encodeURIComponent(id)}`;
    a.append(heard === 0 ? bi('Start with class 1', 'התחילו בשיעור 1') : bi(`Next up: class ${fmt(at + 1)} of ${fmt(total)}`, `הבא בתור: שיעור ${fmt(at + 1)} מתוך ${fmt(total)}`));
    const row = main.querySelector(`.ms-row[data-id="${CSS.escape(id)}"]`);
    if (row) {
      row.classList.add('sr-is-next');
      const t = row.querySelector('.ms-row-t')?.textContent;
      if (t) { const s = document.createElement('span'); s.className = 'sr-next-t'; s.dir = 'auto'; s.textContent = t; a.append(' · ', s); }
    }
    box.append(a);
  }
  box.hidden = false;
  // Pace from what is left.
  const pace = main.querySelector('[data-sr-pace]');
  if (pace && Array.isArray(data.d)) {
    let left = 0;
    flat.forEach((id, i) => { if (!isDone(id)) left += Number(data.d[i]) || 0; });
    const all = Number(pace.getAttribute('data-sr-total')) || 0;
    const note = pace.querySelector('[data-sr-pace-left]');
    if (heard > 0) {
      for (const o of pace.querySelectorAll('.sr-pace-o')) {
        const m = Number(o.getAttribute('data-m'));
        const [en, hb] = paceText(left, m);
        const e = o.querySelector('[data-sr-v="en"]'); if (e) e.textContent = en;
        const h = o.querySelector('[data-sr-v="he"]'); if (h) h.textContent = hb;
      }
      if (note) {
        note.replaceChildren(bi(`From where you are: ${fmt(hrs(left))} of ${fmt(hrs(all))} hours left.`, `מהמקום שבו אתם: נותרו ${fmt(hrs(left))} מתוך ${fmt(hrs(all))} שעות.`));
        note.hidden = false;
      }
    }
  }
}

/** A small "mark heard" toggle on each station, for classes heard somewhere else. */
function initMarks(main) {
  for (const li of main.querySelectorAll('.sr-rail .ms-row[data-id]')) {
    if (li.querySelector('.sr-mark')) continue;
    const id = li.getAttribute('data-id');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sr-mark';
    const paint = () => {
      const on = isDone(id);
      li.classList.toggle('is-heard', on);
      b.setAttribute('aria-pressed', String(on));
      b.replaceChildren(on ? bi('heard ✓', 'נשמע ✓') : bi('mark heard', 'סמן כנשמע'));
    };
    paint();
    b.addEventListener('click', () => {
      ls.set(`done:${id}`, isDone(id) ? null : '1');
      if (isDone(id)) ls.set(`pos:${id}`, null);
      paint();
      void refreshCounters(main);
      void initCourse(main);
    });
    (li.querySelector('.ms-row-links') || li).append(b);
  }
}

// --- tables and the continue row -------------------------------------------------------

async function initTables(main) {
  const tables = main.querySelectorAll('[data-sr-table]');
  for (const t of tables) {
    for (const b of t.querySelectorAll('[data-sr-sort]')) {
      if (b.dataset.bound) continue;
      b.dataset.bound = '1';
      b.addEventListener('click', () => sortTable(t, b));
    }
  }
  const box = main.querySelector('[data-sr-continue]');
  const url = tables[0]?.getAttribute('data-sr-index') || box?.getAttribute('data-sr-continue');
  if (!url || doneIds().length === 0) return;
  const idx = await json(url);
  if (!Array.isArray(idx)) return;
  const byHref = new Map();
  const started = [];
  for (const c of idx) {
    const [href, en, hb, n, ...pages] = c;
    const flat = pages.flat();
    const heard = flat.filter(isDone).length;
    const id = decodeURIComponent((href.match(/\/c\/([^/]+)\//) || [])[1] || '');
    byHref.set(id, { heard, n });
    if (heard > 0 && heard < flat.length) {
      let page = 1, next = null;
      for (let i = 0; i < pages.length && !next; i++) for (const x of pages[i]) if (!isDone(x)) { next = x; page = i + 1; break; }
      started.push({ href, en, hb, n, heard, page, next, at: next ? flat.indexOf(next) + 1 : 0 });
    }
  }
  for (const cell of main.querySelectorAll('[data-sr-prog]')) {
    const s = byHref.get(cell.getAttribute('data-sr-prog'));
    if (!s || !s.heard) continue;
    const p = document.createElement('progress'); p.max = s.n; p.value = s.heard;
    const t = document.createElement('span'); t.className = 'num'; t.textContent = `${fmt(s.heard)}/${fmt(s.n)}`;
    cell.replaceChildren(p, t);
  }
  if (box && started.length) {
    started.sort((a, b) => b.heard / b.n - a.heard / a.n);
    const ol = box.querySelector('ol');
    ol.replaceChildren();
    for (const s of started.slice(0, 6)) {
      const li = document.createElement('li');
      const row = main.querySelector(`tr[data-id="${CSS.escape(decodeURIComponent((s.href.match(/\/c\/([^/]+)\//) || [])[1] || ''))}"]`);
      if (row) li.style.setProperty('--line', row.style.getPropertyValue('--line'));
      const a = document.createElement('a'); a.className = 'sr-cont-t'; a.href = s.href; a.append(bi(s.en, s.hb));
      a.querySelectorAll('span').forEach((x) => { x.dir = 'auto'; });
      const p = document.createElement('progress'); p.max = s.n; p.value = s.heard;
      const m = document.createElement('span'); m.className = 'sr-q'; m.append(bi(`${fmt(s.heard)} of ${fmt(s.n)} heard`, `${fmt(s.heard)} מתוך ${fmt(s.n)} נשמעו`));
      li.append(a, p, m);
      if (s.next) {
        const n = document.createElement('a');
        n.href = `${pageUrl(s.href, s.page)}#r${encodeURIComponent(s.next)}`;
        n.append(bi(`Next up: class ${fmt(s.at)}`, `הבא בתור: שיעור ${fmt(s.at)}`));
        li.append(n);
      }
      ol.append(li);
    }
    box.hidden = false;
  }
}

function sortTable(t, b) {
  const key = b.getAttribute('data-sr-sort');
  const th = b.closest('th');
  const asc = th.getAttribute('aria-sort') === 'descending' || (th.getAttribute('aria-sort') !== 'ascending' && ['t', 'sp', 'w', 'l'].includes(key));
  for (const x of t.querySelectorAll('thead th')) x.removeAttribute('aria-sort');
  th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
  const tb = t.querySelector('tbody');
  const num = !['t', 'sp', 'w', 'l'].includes(key);
  const rows = Array.from(tb.rows);
  rows.sort((x, y) => {
    const a = x.getAttribute(`data-${key}`) || '';
    const z = y.getAttribute(`data-${key}`) || '';
    const r = num ? Number(a) - Number(z) : a.localeCompare(z);
    return asc ? r : -r;
  });
  tb.append(...rows);
}

function initFilterNote(main) {
  const cat = main.querySelector('.sr-cat');
  if (!cat) return;
  const note = cat.querySelector('.sr-none');
  const upd = () => {
    const any = Array.from(cat.querySelectorAll('tbody tr')).some((r) => getComputedStyle(r).display !== 'none');
    note?.classList.toggle('is-on', !any);
  };
  cat.addEventListener('change', upd);
}

// --- export / import -----------------------------------------------------------------------

function initIO(main) {
  const box = main.querySelector('[data-sr-io]');
  if (!box) return;
  const n = box.querySelector('[data-sr-io-n]');
  const msg = box.querySelector('[data-sr-io-msg]');
  const count = () => { if (n) n.textContent = fmt(doneIds().length); };
  count();
  const flash = sessionStorage.getItem('sr-imported');
  if (flash && msg) { sessionStorage.removeItem('sr-imported'); msg.replaceChildren(bi(`Imported: ${flash} classes marked heard.`, `יובא: ${flash} שיעורים סומנו כנשמעו.`)); }
  box.querySelector('[data-sr-export]')?.addEventListener('click', () => {
    const pos = {};
    for (const k of ls.keys()) if (k.startsWith('pos:')) pos[k.slice(4)] = Number(ls.get(k)) || 0;
    const data = { format: FORMAT, version: 1, site: slug, exported: new Date().toISOString(), done: doneIds().sort(), pos };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}-progress-${data.exported.slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    msg?.replaceChildren(bi(`Exported ${fmt(data.done.length)} classes.`, `יוצאו ${fmt(data.done.length)} שיעורים.`));
  });
  box.querySelector('[data-sr-import]')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d || d.format !== FORMAT || !Array.isArray(d.done)) throw new Error('format');
      let added = 0;
      for (const id of d.done) {
        if (typeof id !== 'string' || !/^[\w.-]{1,64}$/.test(id)) continue;
        if (!isDone(id)) { ls.set(`done:${id}`, '1'); ls.set(`pos:${id}`, null); added++; }
      }
      if (d.pos && typeof d.pos === 'object') {
        for (const [id, s] of Object.entries(d.pos)) {
          if (!/^[\w.-]{1,64}$/.test(id) || isDone(id) || !(Number(s) > 0)) continue;
          if (!(Number(ls.get(`pos:${id}`)) > 0)) ls.set(`pos:${id}`, String(Math.floor(Number(s))));
        }
      }
      sessionStorage.setItem('sr-imported', fmt(added));
      location.reload();
    } catch {
      msg?.replaceChildren(bi('That file is not a progress file from this site.', 'הקובץ אינו קובץ התקדמות של אתר זה.'));
    }
    e.target.value = '';
  });
}

// --- run on load and after every <main> swap -------------------------------------------------

let last = null;
function init() {
  const main = document.querySelector('main');
  if (!main || main === last) return;
  last = main;
  initMarks(main);
  void initCourse(main);
  void initTables(main);
  initFilterNote(main);
  initIO(main);
}
init();
new MutationObserver(init).observe(document.body, { childList: true });
// The player marks a class heard when it plays to its end: refresh next-up and counters then.
document.querySelector('ms-player')?.addEventListener('ms-track', () => setTimeout(() => {
  const main = document.querySelector('main');
  if (!main) return;
  for (const b of main.querySelectorAll('.sr-mark')) b.remove();
  initMarks(main);
  void initCourse(main);
}, 50));

