<!--
  Numbered sections as a strip of cells, 1 to the highest number, so chapters with no
  recordings show as gaps (concept-interactive.md §3). Shade = hours. A cell opens its Voices.
-->
<svelte:options css="injected" />

<script lang="ts">
  import { scaleSqrt } from 'd3-scale';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import { hebNum, hoursText, type TNode } from './tree';

  let { zoom, selected, cellHref }: { zoom: TNode; selected: TNode | undefined; cellHref: (x: TNode) => string } = $props();

  const byNum = $derived(new Map(zoom.children.filter((c) => c.num != null).map((c) => [c.num!, c])));
  const max = $derived(Math.max(0, ...byNum.keys()));
  const cells = $derived(Array.from({ length: max }, (_, i) => ({ n: i + 1, x: byNum.get(i + 1) })));
  const shade = $derived(scaleSqrt().domain([0, Math.max(1, ...[...byNum.values()].map((c) => c.t))]).range([0.15, 1]));
  const missing = $derived(cells.filter((c) => !c.x).length);
  const num = (n: number) => (ui.lang === 'he' ? hebNum(n) : String(n));
</script>

<section class="xst" aria-label={tr('Chapters', 'פרקים')} data-testid="strip">
  <p class="xst-note">
    {formatCount(byNum.size, ui.lang)} / {formatCount(max, ui.lang)} {tr('numbered sections have recordings', 'סעיפים ממוספרים עם הקלטות')}{#if missing}; {tr('gaps are dashed', 'החסרים מקווקווים')}{/if}.
  </p>
  <ol class="xst-cells">
    {#each cells as c (c.n)}
      <li>
        {#if c.x}
          <a
            href={cellHref(c.x)}
            class:sel={c.x === selected}
            style:--o={shade(c.x.t)}
            title={`${labelOf(c.x.s)}: ${hoursText(c.x.t, ui.lang)} ${tr('hours', 'שעות')}, ${formatCount(c.x.sp, ui.lang)} ${tr('teachers', 'מגידי שיעור')}`}
            aria-label={`${labelOf(c.x.s)}: ${hoursText(c.x.t, ui.lang)} ${tr('hours', 'שעות')}, ${formatCount(c.x.sp, ui.lang)} ${tr('teachers', 'מגידי שיעור')}`}
            data-num={c.n}
            data-tenths={c.x.t}>{num(c.n)}</a
          >
        {:else}
          <span class="gap" title={tr('No recordings', 'אין הקלטות')} data-num={c.n}>{num(c.n)}</span>
        {/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  .xst-note {
    margin: var(--wa-space-m) 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }
  .xst-cells {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(2.25rem, 1fr));
    gap: 3px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .xst-cells li {
    display: flex;
    margin: 0;
  }
  .xst-cells :is(a, span) {
    flex: 1;
    display: grid;
    place-items: center;
    height: 2.25rem;
    border-radius: var(--wa-border-radius-s);
    font-size: var(--wa-font-size-xs);
    font-variant-numeric: tabular-nums;
    text-decoration: none;
    color: var(--wa-color-text-normal);
  }
  .xst-cells a {
    background: color-mix(in oklab, var(--wa-color-brand-60) calc(var(--o) * 100%), transparent);
  }
  .xst-cells a.sel {
    outline: 3px solid var(--wa-color-pink-60);
  }
  .xst-cells .gap {
    border: 1px dashed var(--wa-color-surface-border);
    color: var(--wa-color-text-quiet);
  }
</style>
