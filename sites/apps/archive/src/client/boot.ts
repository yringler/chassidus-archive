/**
 * boot.js: the one client script every archive page loads (about 0.4 KB compressed). It
 * runs nothing itself on a page without interaction; it only loads the feature scripts when the
 * page or the reader asks for them (concept-static.md, "JavaScript on the page"):
 *
 * - `[data-filter]` list or `table[data-sort]` on the page → filter.js
 * - `details[data-sec]` groups, `[data-fold]` folds        → sections.js
 * - `[data-today]` block (home)                            → today.js
 * - `a[data-seek]` time links (a recording's parts)         → seek.js
 * - `[data-live]` outline of a recording                    → live.js
 * - `[data-search-page]` (the /search page)                → search.js, page mode
 * - `[data-inside]` on it, when there are class notes       → inside.js, moments inside classes
 * - the "AI notes" setting, in every footer               → ai.js
 * - first focus of a `[data-search-box]` form (the header) → search.js, suggestions
 * - the first `playing` of an `<audio>` on the page         → nav.js (audio across pages)
 *
 * nav.js dispatches `tlt:swap` on the new `<main>` after each in-place page change; boot scans
 * it again so the swapped-in page gets its scripts too.
 */

const scan = (root: ParentNode): void => {
  if (root.querySelector('[data-filter],table[data-sort]')) void import('./filter').then((m) => m.init(root));
  if (root.querySelector('[data-sec],[data-fold]')) void import('./sections').then((m) => m.init(root));
  if (root.querySelector('[data-today]')) void import('./today').then((m) => m.init(root));
  if (root.querySelector('[data-seek]')) void import('./seek').then((m) => m.init(root));
  if (root.querySelector('[data-live]')) void import('./live').then((m) => m.init(root));
  if (root.querySelector('[data-search-page]')) void import('./search').then((m) => m.page(root));
  if (root.querySelector('[data-inside]')) void import('./inside').then((m) => m.init(root));
  void import('./ai').then((m) => m.wire());
};

const box = (t: EventTarget | null): void => {
  if (t instanceof Element && t.closest('[data-search-box]')) void import('./search').then((m) => m.box());
};

// The header search box's placeholder in the interface language (an attribute carries one language).
const q = document.querySelector<HTMLInputElement>('[data-ph-he]');
if (q && document.documentElement.dataset['ui'] === 'he') q.placeholder = q.dataset['phHe']!;

scan(document);
box(document.activeElement);
document.addEventListener('tlt:swap', (e) => scan(e.target as ParentNode));
document.addEventListener('focusin', (e) => box(e.target));
// Media events do not bubble; a capturing listener on the document still sees them.
document.addEventListener('playing', () => void import('./nav').then((m) => m.init()), { capture: true, once: true });
