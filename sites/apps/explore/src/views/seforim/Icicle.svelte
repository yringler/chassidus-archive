<!--
  The zoomable icicle (concept-interactive.md §3): the zoomed node as the first column, then
  up to `levels` levels below it. Height = hours (a node's children share its height in
  proportion; the part left over is its "as a whole" remainder), hue = rebbe, shade = number of
  teachers. Hand-written SVG; mirrored in RTL.

  Keyboard (the chart is one tab stop): ↑/↓ previous/next sibling, → (← in RTL) first child,
  ← (→ in RTL) or Escape parent, Enter or Space opens (zoom, or Voices for a leaf), Home/End
  first/last sibling. The line under the chart reads out the node under focus or pointer.
-->
<svelte:options css="injected" />

<script lang="ts">
  import { scaleSqrt } from 'd3-scale';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import { hoursText, rebbeColor, type TNode } from './tree';

  let {
    zoom,
    selected,
    onopen,
  }: { zoom: TNode; selected: TNode | undefined; onopen: (x: TNode) => void } = $props();

  let width = $state(0);
  let focusKey = $state<number | null>(null);
  let hoverKey = $state<number | null>(null);
  let hasFocus = $state(false);

  const maxLevels = $derived(width < 560 ? 2 : 3);
  const H = $derived(width < 560 ? 420 : 520);

  interface Box {
    x: TNode;
    d: number;
    y0: number;
    y1: number;
  }

  const boxes = $derived.by(() => {
    const out: Box[] = [{ x: zoom, d: 0, y0: 0, y1: H }];
    const walk = (n: TNode, d: number, y0: number, y1: number) => {
      if (d >= maxLevels) return;
      const denom = n.children.reduce((a, c) => a + c.value, 0) + n.rest || 1;
      let y = y0;
      for (const c of n.children) {
        const h = ((y1 - y0) * c.value) / denom;
        if (h >= 0.6) {
          out.push({ x: c, d: d + 1, y0: y, y1: y + h });
          walk(c, d + 1, y, y + h);
        }
        y += h;
      }
    };
    walk(zoom, 0, 0, H);
    return out;
  });

  // Only as many columns as are drawn.
  const levels = $derived(Math.max(1, ...boxes.map((b) => b.d)));
  // Columns: the zoomed node narrow, the levels below equal.
  const col0 = $derived(Math.max(64, Math.round(width * 0.14)));
  const colW = $derived((width - col0) / levels);
  const xOf = (d: number) => (d === 0 ? 0 : col0 + (d - 1) * colW);
  const wOf = (d: number) => (d === 0 ? col0 : colW);
  const xPos = (d: number) => (ui.dir === 'rtl' ? width - xOf(d) - wOf(d) : xOf(d));

  const maxSp = $derived(Math.max(1, ...boxes.filter((b) => b.d > 0).map((b) => b.x.sp)));
  const shade = $derived(scaleSqrt().domain([0, maxSp]).range([0.28, 1]).clamp(true));
  const fill = (x: TNode) => rebbeColor(x.hue);

  const label = (x: TNode) => (x.s ? labelOf(x.s) || x.s.slug : x.key === -2 ? tr('Other maamarim and sichos', 'מאמרים ושיחות נוספים') : tr('All seforim', 'כל הספרים'));
  const fit = (s: string, w: number) => {
    const n = Math.max(0, Math.floor((w - 10) / 7.2));
    return s.length <= n ? s : n > 2 ? s.slice(0, n - 1) + '…' : '';
  };
  // The zoomed node shows its headline totals (`Subject.total`, the same everywhere); the boxes
  // below share its height, so they keep the tree's own apportioned tenths.
  const tenths = (x: TNode) => (x === zoom && x.s?.total ? Math.round(x.s.total.hours * 10) : x.t);
  const describe = (x: TNode) => {
    const tot = x === zoom ? x.s?.total : undefined;
    return `${label(x)}: ${hoursText(tenths(x), ui.lang)} ${tr('hours', 'שעות')}, ${formatCount(tot?.recordings ?? x.n, ui.lang)} ${tr('recordings', 'הקלטות')}, ${formatCount(tot?.speakers ?? x.sp, ui.lang)} ${tr('teachers', 'מגידי שיעור')}`;
  };

  // Focus starts on the zoomed node's first child.
  $effect(() => {
    void zoom;
    focusKey = (zoom.children[0] ?? zoom).key;
  });

  const focused = $derived.by(() => {
    const find = (n: TNode): TNode | undefined => (n.key === focusKey ? n : undefined);
    const stack: TNode[] = [zoom];
    while (stack.length) {
      const n = stack.pop()!;
      if (find(n)) return n;
      if (n.depth - zoom.depth < maxLevels) stack.push(...n.children);
    }
    return zoom;
  });
  const hovered = $derived(boxes.find((b) => b.x.key === hoverKey)?.x);
  const shown = $derived(hovered ?? (hasFocus ? focused : (selected ?? focused)));
  // A box too thin for its own label gets one floating beside it while pointed at or focused.
  const tip = $derived.by(() => {
    const x = hovered ?? (hasFocus ? focused : undefined);
    const b = x && boxes.find((b) => b.x === x);
    if (!b || b.y1 - b.y0 >= 16) return undefined;
    return { b, top: Math.min(H - 22, Math.max(0, (b.y0 + b.y1) / 2 - 11)) };
  });

  function move(x: TNode | undefined) {
    if (x) focusKey = x.key;
  }

  function onkeydown(e: KeyboardEvent) {
    const f = focused;
    const sibs = f === zoom ? [zoom] : (f.parent?.children ?? [f]);
    const i = sibs.indexOf(f);
    const fwd = ui.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = ui.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    switch (e.key) {
      case 'ArrowDown':
        move(sibs[i + 1]);
        break;
      case 'ArrowUp':
        move(sibs[i - 1]);
        break;
      case 'Home':
        move(sibs[0]);
        break;
      case 'End':
        move(sibs.at(-1));
        break;
      case fwd:
        if (f.depth - zoom.depth < maxLevels) move(f.children[0]);
        break;
      case back:
      case 'Escape':
        if (f !== zoom) move(f.parent ?? undefined);
        else if (e.key === 'Escape') return;
        break;
      case 'Enter':
      case ' ':
        onopen(f);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
</script>

<div class="xi" bind:clientWidth={width}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="xi-box"
    role="group"
    tabindex="0"
    aria-roledescription={tr('map', 'מפה')}
    aria-label={`${tr('Map of', 'מפה של')} ${label(zoom)}. ${tr('Arrow keys move, Enter opens.', 'מקשי החצים זזים, Enter פותח.')}`}
    aria-describedby="xi-info"
    {onkeydown}
    onfocus={() => (hasFocus = true)}
    onblur={() => (hasFocus = false)}
    data-testid="icicle"
  >
    {#if width > 0}
      <svg {width} height={H} role="presentation" onpointerleave={() => (hoverKey = null)}>
        {#each boxes as b (b.x.key)}
          {@const w = wOf(b.d) - 2}
          {@const h = Math.max(1, b.y1 - b.y0 - 1)}
          {@const x0 = xPos(b.d) + 1}
          <g
            class="xi-n"
            class:focus={hasFocus && b.x === focused}
            class:sel={b.x === selected}
            data-key={b.x.key}
            data-slug={b.x.s?.slug}
            data-tenths={b.x.t}
            onclick={() => onopen(b.x)}
            onpointerenter={() => (hoverKey = b.x.key)}
            role="presentation"
          >
            <rect x={x0} y={b.y0} width={w} height={h} rx="3" fill={fill(b.x)} fill-opacity={b.d === 0 ? 0.22 : shade(b.x.sp)} />
            {#if h >= 15}
              {@const tx = ui.dir === 'rtl' ? x0 + w - 6 : x0 + 6}
              <text x={tx} y={b.y0 + 13} text-anchor="start">{fit(label(b.x), w)}</text>
              {#if h >= 32}
                <text class="xi-h" x={tx} y={b.y0 + 28} text-anchor="start">{fit(`${hoursText(tenths(b.x), ui.lang)} ${tr('h', 'ש׳')}`, w)}</text>
              {/if}
            {/if}
          </g>
        {/each}
      </svg>
    {/if}
    {#if tip}
      <span
        class="xi-tip"
        aria-hidden="true"
        data-testid="icicle-tip"
        style:top="{tip.top}px"
        style:inset-inline-start="{xOf(tip.b.d) + 4}px"
        style:max-width="{Math.max(120, wOf(tip.b.d) - 8)}px"><bdi dir="auto">{label(tip.b.x)}</bdi></span
      >
    {/if}
  </div>
  <p id="xi-info" class="xi-info" aria-live="polite" data-testid="icicle-info" data-key={shown.key} data-tenths={shown.t}>
    <bdi dir="auto">{describe(shown)}</bdi>
  </p>
</div>

<style>
  .xi-box {
    position: relative;
    border-radius: var(--wa-border-radius-m);
    outline-offset: 2px;
  }
  .xi-box:focus-visible {
    outline: var(--wa-focus-ring);
  }
  svg {
    display: block;
    user-select: none;
  }
  .xi-n {
    cursor: pointer;
  }
  .xi-n rect {
    stroke: var(--wa-color-surface-default);
    stroke-width: 1;
  }
  .xi-n:hover rect {
    stroke: var(--wa-color-text-normal);
  }
  .xi-n.sel rect {
    stroke: var(--wa-color-pink-60);
    stroke-width: 3;
  }
  .xi-n.focus rect {
    stroke: var(--wa-color-text-normal);
    stroke-width: 3;
  }
  text {
    direction: inherit;
    font-size: 12px;
    fill: var(--wa-color-text-normal);
    paint-order: stroke;
    stroke: var(--wa-color-surface-default);
    stroke-width: 3px;
    stroke-linejoin: round;
    pointer-events: none;
  }
  .xi-h {
    fill: var(--wa-color-text-quiet);
    font-variant-numeric: tabular-nums;
  }
  .xi-tip {
    position: absolute;
    padding: 0 0.4em;
    border-radius: var(--wa-border-radius-s);
    background: var(--wa-color-surface-raised);
    color: var(--wa-color-text-normal);
    box-shadow: var(--wa-shadow-s);
    font-size: 12px;
    line-height: 22px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
  }
  .xi-info {
    min-height: 1.5em;
    margin: var(--wa-space-xs) 0 0;
    font-size: var(--wa-font-size-s);
    font-variant-numeric: tabular-nums;
  }
</style>
