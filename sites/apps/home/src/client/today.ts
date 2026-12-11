/**
 * The Today strip (docs/concept-landing.md, item 3). Inlined at the end of `<body>`.
 * Reads this month's slice of the luach, `/data/today/<YYYY-MM>.json`, and fills in the
 * Hebrew date, the parsha, the day's Tanya (today's portion, and under it the whole chapter or
 * chapters it is part of, linked to the archive) and Rambam, and reveals the calendar slot's
 * `before_yom_tov` card when a yom tov is near. Without it (no JavaScript, or a date
 * outside the luach) the page keeps its fixed links and shows the `otherwise` card.
 * Nothing calendrical is computed here: the civil date picks a row built by the data layer.
 */

/** The shape written by src/model.ts (`TodayDay`). */
type Reading = [string, string, string] | null;
interface Day {
  hd: [string, string];
  c: string | null;
  p: Reading;
  t: Reading;
  r: Reading;
  y: 0 | 1;
  /** Named days, [en, he] pairs. */
  n?: [string, string][];
  /** The chapters today's Tanya portion is part of: [en, he, archive path, part, recordings]. */
  tc?: [string, string, string, keyof typeof PART, number][];
}

/** How much of the chapter the portion is (`TanyaPart`), [en, he]; the same words as the other sites. */
const PART = { whole: ['The whole of', 'כל'], start: ['Start of', 'תחילת'], middle: ['Middle of', 'אמצע'], end: ['End of', 'סוף'] } as const;

const doc = document;
const strip = doc.getElementById('today');

function set(key: string, en: string, he: string, href: string | null): void {
  const a = strip?.querySelector<HTMLAnchorElement>(`[data-k="${key}"]`);
  if (!a) return;
  const [e, h] = a.querySelectorAll('.v > span');
  if (e) e.textContent = en;
  if (h) h.textContent = he;
  // A mini-site link keeps its `/<slug>/today` and is pinned to the date shown (see pin()).
  if (href && !a.hasAttribute('data-mini')) a.href = strip!.dataset['archive'] + href;
  (a.closest('.cell') ?? a).classList.add('is-set');
}

/**
 * Pin every mini-site link to the civil date the strip shows: the collection's Worker redirects
 * `/<slug>/today?date=YYYY-MM-DD` to that day's page, where a bare `/today` would follow the
 * Worker's own clock (the visitor's time zone, rolling over at 18:00) and could name another day.
 */
function pin(date: string): void {
  strip?.querySelectorAll<HTMLAnchorElement>('a[data-mini]').forEach((a) => {
    const u = new URL(a.href);
    u.searchParams.set('date', date);
    a.href = u.toString();
  });
}

// The search box's placeholder in the interface language (attributes cannot carry both).
const q = doc.querySelector<HTMLInputElement>('input[data-ph-he]');
if (q && doc.documentElement.dataset['ui'] === 'he') q.placeholder = q.dataset['phHe'] ?? q.placeholder;

if (strip) {
  const now = new Date();
  const m = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  fetch(`/data/today/${m}.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ days: (Day | null)[] }>) : null))
    .then((j) => {
      const d = j?.days[now.getDate() - 1];
      if (!d) return;
      pin(`${m}-${String(now.getDate()).padStart(2, '0')}`);
      set('date', d.hd[0], d.hd[1], d.c);
      if (d.p) set('parsha', d.p[0], d.p[1], d.p[2]);
      if (d.t) set('tanya', d.t[0], d.t[1], d.t[2]);
      if (d.r) set('rambam', d.r[0], d.r[1], d.r[2]);
      const nd = strip.querySelector<HTMLElement>('.nd');
      if (nd && d.n?.length) {
        // One <bdi> per name (built with textContent): each keeps its own direction.
        nd.querySelectorAll(':scope > span').forEach((s, i) => {
          for (const x of d.n!) s.appendChild(doc.createElement('bdi')).textContent = x[i] ?? x[0];
        });
        nd.hidden = false;
      }
      // Under today's Tanya portion: each chapter it is part of, the whole chapter on the archive with
      // that page's count (every class on the chapter; daily portion rows are not in it).
      const tc = strip.querySelector<HTMLElement>('.tc');
      if (tc && d.tc?.length) {
        tc.querySelectorAll(':scope > span').forEach((s, i) => {
          for (const c of d.tc!) {
            const n = c[4].toLocaleString('en-US');
            const a = s.appendChild(doc.createElement('a'));
            a.href = strip.dataset['archive'] + c[2];
            a.dir = 'auto';
            a.textContent = i
              ? `${PART[c[3]][1]} ${c[1]} · הפרק כולו: ${n} שיעורים`
              : `${PART[c[3]][0]} ${c[0]} · whole chapter: ${n} classes`;
          }
        });
        tc.hidden = false;
      }
      strip.classList.add('is-today');
      if (d.y) {
        const before = doc.querySelector<HTMLElement>('[data-rotate="before_yom_tov"]');
        const other = doc.querySelector<HTMLElement>('[data-rotate="otherwise"]');
        if (before) {
          before.hidden = false;
          if (other) other.hidden = true;
        }
      }
    })
    .catch(() => {});
}
