<!--
  Hours by rebbe as horizontal bars (X5). Each bar is a button (Tab to it, Enter or Space to
  select, again to clear); the selected bar is outlined in the selection colour.
-->
<script lang="ts">
  import { scaleLinear } from 'd3-scale';
  import { formatHours } from '../../lib/format';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { SELECT, type Bar } from './model';
  let { bars, selected, onpick, label }: { bars: Bar[]; selected: number | null; onpick: (k: number) => void; label: string } = $props();

  let w = $state(480);
  const ROW = 26;
  const rtl = $derived(ui.dir === 'rtl');
  const lw = $derived(Math.min(190, Math.round(w * 0.4)));
  const H = $derived(Math.max(ROW, bars.length * ROW));
  const max = $derived(Math.max(0.1, ...bars.map((b) => b.h)));
  const len = $derived(scaleLinear().domain([0, max]).range([0, Math.max(10, w - lw - 70)]));
  const maxChars = $derived(Math.max(6, Math.floor(lw / 7)));
  const cut = (s: string) => (s.length > maxChars ? s.slice(0, maxChars - 1) + '…' : s);
  let focus = $state<number | null>(null);
  const out = $derived.by(() => {
    const b = bars.find((x) => x.k === focus);
    return b ? `${b.label}: ${formatHours(b.h, ui.lang)} ${tr('hours', 'שעות')}, ${b.n} ${tr('recordings', 'הקלטות')}` : '';
  });
  function key(e: KeyboardEvent, k: number) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onpick(k);
    }
  }
</script>

<div class="bars" bind:clientWidth={w}>
  <svg viewBox="0 0 {w} {H}" width={w} height={H} role="group" aria-label={label}>
    {#each bars as b, i (b.k)}
      {@const bl = len(b.h)}
      {@const x0 = rtl ? w - lw - 8 - bl : lw + 8}
      <g
        class="bar"
        class:dim={selected !== null && selected !== b.k}
        role="button"
        tabindex="0"
        aria-pressed={selected === b.k}
        aria-label={`${b.label}: ${formatHours(b.h, ui.lang)} ${tr('hours', 'שעות')}, ${b.n} ${tr('recordings', 'הקלטות')}`}
        transform="translate(0 {i * ROW})"
        onclick={() => onpick(b.k)}
        onkeydown={(e) => key(e, b.k)}
        onfocus={() => (focus = b.k)}
        onblur={() => (focus = null)}
        onpointerenter={() => (focus = b.k)}
        onpointerleave={() => (focus = null)}
      >
        <rect class="hit" x="0" y="0" width={w} height={ROW} />
        <text class="lbl" x={rtl ? w - 4 : 4} y={ROW / 2 + 4} text-anchor={rtl ? 'end' : 'start'}>{cut(b.label)}</text>
        <rect x={x0} y="5" width={Math.max(2, bl)} height={ROW - 10} rx="3" fill={b.color} stroke={selected === b.k ? SELECT : 'none'} stroke-width="2" />
        <text class="val" x={rtl ? x0 - 6 : x0 + Math.max(2, bl) + 6} y={ROW / 2 + 4} text-anchor={rtl ? 'end' : 'start'}>{formatHours(b.h, ui.lang)}</text>
      </g>
    {/each}
  </svg>
  <p class="out" aria-live="polite">{out || ' '}</p>
</div>

<style>
  svg {
    display: block;
    direction: ltr;
  }
  .bar {
    cursor: pointer;
    outline: none;
  }
  .bar:focus-visible .hit {
    stroke: var(--wa-color-focus);
    stroke-width: 2;
  }
  .bar.dim > rect:not(.hit) {
    opacity: 0.35;
  }
  .hit {
    fill: transparent;
  }
  .bar:hover .hit {
    fill: var(--wa-color-neutral-fill-quiet);
  }
  .lbl {
    fill: var(--wa-color-text-normal);
    font-size: 13px;
  }
  .val {
    fill: var(--wa-color-text-quiet);
    font-size: 12px;
  }
  .out {
    margin: var(--wa-space-2xs) 0 0;
    min-height: 1.4em;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
</style>
