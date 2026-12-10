/**
 * sections.js: collapsible groups (`details[data-sec]`, the design's C2). Loaded by boot.js when a
 * page has them. Works without it (native `<details>`); it only
 * - opens every closed group around the element a link points at (on load, on a link click, on
 *   `hashchange`), so a link into a closed group shows its target in every browser;
 * - shows the "Expand all" / "Collapse all" buttons (`[data-sec-all]`).
 */
const reveal = (id: string): void => {
  const t = id && document.getElementById(decodeURIComponent(id));
  if (!t) return;
  for (let d = t.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
};

export function init(root: ParentNode): void {
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-sec-all]')) {
    b.hidden = false;
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') != 'true';
      for (const d of document.querySelectorAll<HTMLDetailsElement>('details[data-sec]')) d.open = on;
      for (const x of document.querySelectorAll('[data-sec-all]')) x.setAttribute('aria-pressed', '' + on);
    };
  }
  reveal(location.hash.slice(1));
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}

addEventListener('hashchange', () => reveal(location.hash.slice(1)));
addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a[href^="#"]');
  if (a) reveal(a.getAttribute('href')!.slice(1));
});
