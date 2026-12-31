/**
 * Tells a seek from a scroll on a player's progress bar (`<input type="range">`, `<wa-slider>`).
 *
 * A range takes its value from a finger the moment it comes down, and reports a `change` even when the browser
 * then scrolled the page with that same touch. So a swipe over the text that starts on the bar moved the audio.
 * Here a touch that sets out up or down, or that the browser took for scrolling, puts the bar back and never
 * seeks. A tap, a sideways drag, a mouse, a keyboard and a screen reader seek, once, when the value is settled.
 */
interface Bar extends HTMLElement {
  value: string | number;
}

/** How far a finger goes, in px, before its direction is read: less than browsers wait before they scroll. */
const SLOP = 8;

/** `show(s)`: the bar is held at `s` (null: it was a scroll, show the real time again). `seek(s)`: go there. */
export function onScrub(bar: Bar, show: (s: number | null) => void, seek: (s: number) => void): void {
  let x = 0;
  let y = 0;
  let before: string | number = 0;
  /** The finger whose direction isn't known yet. */
  let finger: number | null = null;
  let scroll = false;
  let over: ReturnType<typeof setTimeout> | undefined;
  const undo = () => {
    finger = null;
    scroll = true;
    bar.value = before;
    show(null);
  };
  // The page scrolls up and down from the bar, and a sideways drag stays the bar's.
  bar.style.touchAction = 'pan-y';
  // Capture: before the bar takes the finger's place for its value.
  const on = (type: string, fn: (e: PointerEvent) => void) => bar.addEventListener(type, fn as EventListener, true);
  on('pointerdown', (e) => {
    clearTimeout(over);
    scroll = false;
    finger = e.pointerType === 'mouse' ? null : e.pointerId;
    x = e.clientX;
    y = e.clientY;
    before = bar.value;
  });
  on('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    const dx = Math.abs(e.clientX - x);
    const dy = Math.abs(e.clientY - y);
    if (Math.max(dx, dy) < SLOP) return;
    finger = null;
    if (dy > dx) undo();
  });
  on('pointercancel', undo);
  // The bar's own `change` for a scroll comes as late as the end of the touch. After that a change is a seek again:
  // a screen reader's comes with no pointer or key before it.
  const end = () => {
    clearTimeout(over);
    over = setTimeout(() => (scroll = false), 100);
  };
  for (const type of ['pointerup', 'touchend', 'touchcancel']) on(type, end);
  bar.addEventListener('input', () => (scroll ? (bar.value = before) : show(+bar.value)));
  bar.addEventListener('change', () => {
    if (scroll) bar.value = before;
    else seek(+bar.value);
  });
}
