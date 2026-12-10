<!--
  Hours by work as a treemap (X5), tiles grouped by rebbe and coloured like the rebbe bars.
  Each tile is a button (Tab, Enter or Space selects, again clears).
-->
<script lang="ts">
  import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
  import { formatHours } from '../../lib/format';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { SELECT, type Bar } from './model';

  let { tiles, selected, onpick, label }: { tiles: Bar[]; selected: number | null; onpick: (k: number) => void; label: string } = $props();

  let w = $state(480);
  const H = $derived(w < 520 ? 200 : 210);
  const rtl = $derived(ui.dir === 'rtl');

  interface Node {
    tile?: Bar;
    children?: Node[];
  }
  const leaves = $derived.by(() => {
    const groups = new Map<number, Node[]>();
    for (const t of tiles) {
      const g = t.g ?? -1;
      const l = groups.get(g);
      if (l) l.push({ tile: t });
      else groups.set(g, [{ tile: t }]);
    }
    const root = hierarchy<Node>({ children: [...groups.values()].map((children) => ({ children })) })
      .sum((d) => (d.tile ? Math.max(d.tile.h, 0.05) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    treemap<Node>().size([w, H]).paddingInner(2).paddingOuter(0).tile(treemapSquarify).round(true)(root);
    return root.leaves().filter((n) => n.data.tile).map((n) => {
      const r = n as typeof n & { x0: number; x1: number; y0: number; y1: number };
      const x0 = rtl ? w - r.x1 : r.x0;
      return { t: n.data.tile!, x: x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 };
    });
  });
  let focus = $state<number | null>(null);
  const out = $derived.by(() => {
    const t = tiles.find((x) => x.k === focus);
    return t ? `${t.label}: ${formatHours(t.h, ui.lang)} ${tr('hours', 'שעות')}, ${t.n} ${tr('recordings', 'הקלטות')}` : '';
  });
  const cut = (s: string, px: number) => {
    const m = Math.floor((px - 8) / 6.5);
    return s.length > m ? (m > 3 ? s.slice(0, m - 1) + '…' : '') : s;
  };
  function key(e: KeyboardEvent, k: number) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onpick(k);
    }
  }
</script>

<div bind:clientWidth={w}>
  <svg viewBox="0 0 {w} {H}" width={w} height={H} role="group" aria-label={label}>
    {#each leaves as l (l.t.k)}
      <g
        class="tile"
        class:dim={selected !== null && selected !== l.t.k}
        role="button"
        tabindex="0"
        aria-pressed={selected === l.t.k}
        aria-label={`${l.t.label}: ${formatHours(l.t.h, ui.lang)} ${tr('hours', 'שעות')}, ${l.t.n} ${tr('recordings', 'הקלטות')}`}
        onclick={() => onpick(l.t.k)}
        onkeydown={(e) => key(e, l.t.k)}
        onfocus={() => (focus = l.t.k)}
        onblur={() => (focus = null)}
        onpointerenter={() => (focus = l.t.k)}
        onpointerleave={() => (focus = null)}
      >
        <rect x={l.x} y={l.y} width={Math.max(1, l.w)} height={Math.max(1, l.h)} rx="3" fill={l.t.color} stroke={selected === l.t.k ? SELECT : 'none'} stroke-width="3" />
        {#if l.w > 44 && l.h > 18}
          <text x={rtl ? l.x + l.w - 5 : l.x + 5} y={l.y + 15} text-anchor={rtl ? 'end' : 'start'}>{cut(l.t.label, l.w)}</text>
          {#if l.h > 34}
            <text class="v" x={rtl ? l.x + l.w - 5 : l.x + 5} y={l.y + 30} text-anchor={rtl ? 'end' : 'start'}>{formatHours(l.t.h, ui.lang)} {tr('h', 'ש׳')}</text>
          {/if}
        {/if}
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
  .tile {
    cursor: pointer;
    outline: none;
  }
  .tile:focus-visible rect,
  .tile:hover rect {
    stroke: var(--wa-color-text-normal);
    stroke-width: 2;
  }
  .tile.dim rect {
    opacity: 0.35;
  }
  text {
    fill: var(--wa-color-gray-05);
    font-size: 12px;
    pointer-events: none;
  }
  .v {
    font-size: 11px;
  }
  .out {
    margin: var(--wa-space-2xs) 0 0;
    min-height: 1.4em;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
</style>
