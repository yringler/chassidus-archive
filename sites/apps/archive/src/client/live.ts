/**
 * live.js: while a recording with an outline plays, marks the part being heard and names it in the line under the player
 * (`[data-now]`), which until then gives the number of parts. Pressing the line goes to that part, or to the outline. The
 * page never scrolls by itself. Loaded by boot.js when a page has `[data-live]`.
 */
interface Core extends EventTarget {
  track: { id: string } | null;
  state: string;
}
type Player = HTMLElement & { core?: Core | null };

export function init(root: ParentNode): void {
  const box = root.querySelector<HTMLElement>('[data-live]');
  if (!box) return;
  const parts = [...box.querySelectorAll<HTMLElement>('li[data-s]')];
  const now = root.querySelector<HTMLElement>('[data-now]');
  const words = now?.querySelector<HTMLElement>('[data-now-part]');
  const before = [...(words?.childNodes ?? [])];
  let on: HTMLElement | null = null;

  const mark = (t: number): void => {
    const li = parts.filter((x) => +x.dataset['s']! <= t + 0.5).pop() ?? null;
    if (li === on) return;
    on?.removeAttribute('aria-current');
    on = li;
    li?.setAttribute('aria-current', 'true');
    const name = li?.querySelector('.cn-n');
    words?.replaceChildren(...(name ? [...name.childNodes].map((x) => x.cloneNode(true)) : before));
  };
  now?.addEventListener('click', (e) => {
    const to = on ?? document.getElementById(now.getAttribute('href')!.slice(1));
    if (!to) return;
    e.preventDefault();
    for (let g = to.closest<HTMLDetailsElement>('details.cn-g'); g; g = g.parentElement!.closest('details.cn-g')) g.open = true;
    to.scrollIntoView({ block: on ? 'center' : 'start' });
    // The keyboard goes on from there.
    to.tabIndex = -1;
    to.focus({ preventScroll: true });
  });

  const hook = (p: Player): void => {
    const core = p.core;
    core?.addEventListener('time', (e) => {
      // The player may be in the bar with another page's recording by now.
      if (box.isConnected && core.track?.id === box.dataset['live'] && core.state !== 'idle') mark((e as CustomEvent<{ time: number }>).detail.time);
    });
  };
  // The page's own player may be defined after this runs, and the bar's may come back into the page.
  void customElements.whenDefined('tlt-player').then(() => document.querySelectorAll<Player>('tlt-player').forEach(hook));
}
