<!--
  Recordings per year of the text taught (5547–5787), stacked by rebbe, with a brush.
  Shared by the Speaker view (the years histogram) and the Timeline (X5).

  Mouse/touch: drag to brush a range, click a bar to pick one year.
  Keyboard (the chart is one tab stop): ←/→ move the cursor a year, PageUp/PageDown ten,
  Home/End the ends, Shift with an arrow extends the range, Enter or Space picks the cursor
  year, Escape clears the selection.
-->
<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { stack } from 'd3-shape';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { SELECT, Y0, Y1, yearLabel } from './model';

  interface Props {
    stacks: Map<number, Map<number, number>>;
    keys: readonly number[];
    color: (k: number) => string;
    name: (k: number) => string;
    from: number | null;
    to: number | null;
    onrange: (from: number | null, to: number | null) => void;
    label: string;
    height?: number;
  }
  let { stacks, keys, color, name, from, to, onrange, label, height = 190 }: Props = $props();

  let w = $state(640);
  const H = $derived(w < 520 ? Math.min(height, 150) : height);
  const M = { t: 8, r: 10, b: 22, l: 36 };
  const rtl = $derived(ui.dir === 'rtl');

  const x = $derived(
    scaleLinear()
      .domain([Y0, Y1 + 1])
      .range(rtl ? [w - M.l, M.r] : [M.l, w - M.r]),
  );
  const rows = $derived(
    [...stacks.entries()].map(([year, m]) => {
      const r: Record<string, number> = { year };
      for (const k of keys) r[k] = m.get(k) ?? 0;
      return r;
    }),
  );
  const series = $derived(stack<Record<string, number>>().keys(keys.map(String))(rows));
  const max = $derived(Math.max(1, ...rows.map((r) => keys.reduce((s, k) => s + (r[k] ?? 0), 0))));
  const y = $derived(scaleLinear().domain([0, max]).nice(3).range([H - M.b, M.t]));
  const gx0 = $derived(rtl ? M.r : M.l);
  const gx1 = $derived(rtl ? w - M.l : w - M.r);
  const bw = $derived(Math.abs(x(Y0 + 1) - x(Y0)));
  const left = (yr: number) => Math.min(x(yr), x(yr + 1));
  const ticks = $derived.by(() => {
    const step = w < 520 ? 60 : w < 900 ? 40 : 20;
    const out: number[] = [];
    for (let t = Math.ceil(Y0 / step) * step; t <= Y1; t += step) out.push(t);
    return out;
  });

  // Brush and cursor state (local; the committed selection lives in the URL).
  let cursor = $state<number | null>(null);
  let hover = $state<number | null>(null);
  let drag = $state<{ a: number; b: number } | null>(null);
  let anchor: number | null = null;

  const total = (yr: number) => {
    const m = stacks.get(yr);
    let s = 0;
    if (m) for (const v of m.values()) s += v;
    return s;
  };
  const yearAt = (px: number) => Math.max(Y0, Math.min(Y1, Math.floor(x.invert(px))));
  const shown = $derived(drag ? { a: Math.min(drag.a, drag.b), b: Math.max(drag.a, drag.b) } : from !== null ? { a: from, b: to ?? from } : null);

  function px(e: PointerEvent): number {
    const svg = (e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as SVGSVGElement);
    const r = svg.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * w;
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const yr = yearAt(px(e));
    drag = { a: yr, b: yr };
  }
  function move(e: PointerEvent) {
    const yr = yearAt(px(e));
    hover = yr;
    if (drag) drag = { a: drag.a, b: yr };
  }
  function up() {
    if (!drag) return;
    const a = Math.min(drag.a, drag.b);
    const b = Math.max(drag.a, drag.b);
    drag = null;
    if (from === a && (to ?? from) === b) onrange(null, null);
    else onrange(a, b);
  }
  function key(e: KeyboardEvent) {
    const c = cursor ?? from ?? firstYear();
    let next = c;
    const fwd = rtl ? -1 : 1;
    switch (e.key) {
      case 'ArrowRight': next = c + fwd; break;
      case 'ArrowLeft': next = c - fwd; break;
      case 'ArrowUp': case 'PageUp': next = c + 10; break;
      case 'ArrowDown': case 'PageDown': next = c - 10; break;
      case 'Home': next = Y0; break;
      case 'End': next = Y1; break;
      case 'Enter': case ' ':
        e.preventDefault();
        anchor = c;
        onrange(c, c);
        return;
      case 'Escape':
        if (from === null) return;
        e.preventDefault();
        anchor = null;
        onrange(null, null);
        return;
      default:
        return;
    }
    e.preventDefault();
    next = Math.max(Y0, Math.min(Y1, next));
    cursor = next;
    if (e.shiftKey) {
      if (anchor === null) anchor = c;
      onrange(Math.min(anchor, next), Math.max(anchor, next));
    } else anchor = null;
  }
  function firstYear(): number {
    let m = Y1;
    for (const k of stacks.keys()) if (k < m) m = k;
    return m;
  }

  const focusYear = $derived(hover ?? cursor);
  const readout = $derived.by(() => {
    if (focusYear === null) return '';
    const m = stacks.get(focusYear);
    const n = total(focusYear);
    const head = `${yearLabel(focusYear, ui.lang)}: ${n} ${tr('recordings', 'הקלטות')}`;
    if (!m || !n) return head;
    const parts = keys.filter((k) => (m.get(k) ?? 0) > 0).map((k) => `${name(k)} ${m.get(k)}`);
    return `${head} (${parts.join(', ')})`;
  });
</script>

<div class="yc" bind:clientWidth={w}>
  <svg
    viewBox="0 0 {w} {H}"
    width={w}
    height={H}
    role="slider"
    tabindex="0"
    aria-label={label}
    aria-valuemin={Y0}
    aria-valuemax={Y1}
    aria-valuenow={cursor ?? from ?? undefined}
    aria-valuetext={shown ? `${yearLabel(shown.a, ui.lang)}–${yearLabel(shown.b, ui.lang)}` : tr('No years selected', 'לא נבחרו שנים')}
    onkeydown={key}
    onblur={() => (cursor = null)}
  >
    {#each y.ticks(3) as t (t)}
      <line class="grid" x1={gx0} x2={gx1} y1={y(t)} y2={y(t)} />
      <text class="tick" x={rtl ? w - 4 : 4} y={y(t) + 4} text-anchor={rtl ? 'end' : 'start'}>{t}</text>
    {/each}
    {#each series as s (s.key)}
      <g fill={color(Number(s.key))}>
        {#each s as d (d.data['year'])}
          {#if d[1] > d[0]}
            <rect x={left(d.data['year']!) + (bw > 3 ? 0.5 : 0)} y={y(d[1])} width={Math.max(1, bw - (bw > 3 ? 1 : 0))} height={Math.max(0.5, y(d[0]) - y(d[1]))} />
          {/if}
        {/each}
      </g>
    {/each}
    <line class="axis" x1={gx0} x2={gx1} y1={H - M.b} y2={H - M.b} />
    {#each ticks as t (t)}
      <text class="tick" x={x(t + 0.5)} y={H - 6} text-anchor="middle">{yearLabel(t, ui.lang)}</text>
    {/each}
    {#if shown}
      <rect class="sel" x={left(rtl ? shown.b : shown.a)} y={M.t} width={Math.abs(x(shown.b + 1) - x(shown.a))} height={H - M.b - M.t} stroke={SELECT} fill={SELECT} />
    {/if}
    {#if focusYear !== null}
      <rect class="cur" x={left(focusYear) - 1} y={M.t} width={bw + 2} height={H - M.b - M.t} />
    {/if}
    <rect
      class="hit"
      x="0"
      y="0"
      width={w}
      height={H}
      role="presentation"
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={() => (drag = null)}
      onpointerleave={() => (hover = null)}
    />
  </svg>
  <p class="yc-out" aria-live="polite">{readout || ' '}</p>
</div>

<style>
  .yc {
    width: 100%;
    touch-action: pan-y;
  }
  svg {
    display: block;
    overflow: visible;
    direction: ltr;
    border-radius: var(--wa-border-radius-s);
  }
  svg:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: 2px;
  }
  .grid {
    stroke: var(--wa-color-surface-border);
    stroke-dasharray: 2 3;
  }
  .axis {
    stroke: var(--wa-color-text-quiet);
  }
  .tick {
    fill: var(--wa-color-text-quiet);
    font-size: 11px;
  }
  .sel {
    fill-opacity: 0.14;
    stroke-width: 1.5;
    pointer-events: none;
  }
  .cur {
    fill: none;
    stroke: var(--wa-color-text-normal);
    stroke-width: 1;
    pointer-events: none;
  }
  .hit {
    fill: transparent;
    cursor: crosshair;
  }
  .yc-out {
    margin: var(--wa-space-2xs) 0 0;
    min-height: 1.4em;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
</style>
