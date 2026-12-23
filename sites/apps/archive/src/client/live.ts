/**
 * live.js: while a recording with an outline plays, marks the part being heard and names it under the player, as a link
 * to its place in the outline. The page never scrolls by itself. Loaded by boot.js when a page has `[data-live]`.
 */
interface Core extends EventTarget {
  track: { id: string } | null;
  state: string;
}
type Player = HTMLElement & { core?: Core | null };

/** The part's title is AI's, and here it stands away from the notice. */
function aiTag(): HTMLElement {
  const b = document.createElement('small');
  b.className = 'cn-ai';
  b.textContent = 'AI';
  return b;
}

export function init(root: ParentNode): void {
  const box = root.querySelector<HTMLElement>('[data-live]');
  if (!box) return;
  const parts = [...box.querySelectorAll<HTMLElement>('li[data-s]')];
  const now = root.querySelector<HTMLElement>('[data-now]');
  let on: HTMLElement | null = null;

  const mark = (t: number): void => {
    const li = parts.filter((x) => +x.dataset['s']! <= t + 0.5).pop() ?? null;
    if (li === on) return;
    on?.removeAttribute('aria-current');
    on = li;
    li?.setAttribute('aria-current', 'true');
    if (!now) return;
    now.hidden = !li;
    const name = li?.querySelector('.cn-n');
    if (li && name) {
      li.id ||= `part-${li.dataset['s']}`;
      now.setAttribute('href', `#${li.id}`);
      now.replaceChildren(aiTag(), ' ', ...[...name.childNodes].map((x) => x.cloneNode(true)));
    }
  };
  now?.addEventListener('click', (e) => {
    if (!on) return;
    e.preventDefault();
    for (let g = on.closest<HTMLDetailsElement>('details.cn-g'); g; g = g.parentElement!.closest('details.cn-g')) g.open = true;
    on.scrollIntoView({ block: 'center' });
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
