/**
 * seek.js: a time link of a recording's parts (`a[data-seek][data-rec]`, zichronos installments)
 * plays the page's player from that second instead of reloading the page. Loaded by boot.js when a
 * page has one. Without it, or when the player on the page holds another recording (nav.js kept a
 * different one playing), the link's own `?t=<s>` opens the recording there (`timeFromUrl`).
 */
interface Seekable extends HTMLElement {
  core?: { track?: { id: string } | null; seek(s: number): void; play(): Promise<void> } | null;
}

export function init(root: ParentNode): void {
  for (const a of root.querySelectorAll<HTMLAnchorElement>('a[data-seek]'))
    a.onclick = (e) => {
      const p = document.querySelector<Seekable>('tlt-player');
      const c = p?.core;
      if (!c || c.track?.id !== a.dataset['rec']) return;
      e.preventDefault();
      c.seek(+a.dataset['seek']!);
      void c.play();
    };
}
