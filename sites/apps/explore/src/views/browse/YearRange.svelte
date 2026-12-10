<!--
  Year of the text: a histogram by decade (live counts with the year filter left out), a
  from/to pair of sliders, and "Show as table" with the same numbers. A bar selects its decade.
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { FacetValue } from '@tlt/data-client';
  import { num as formatCount } from './model';
  import { tr, ui } from '../../lib/i18n.svelte';

  let {
    years,
    count,
    range,
    onrange,
  }: {
    years: { i: number; y: number }[];
    count: (v: FacetValue) => number;
    range: [number, number] | null;
    onrange: (r: [number, number] | null) => void;
  } = $props();

  const lo = $derived(years[0]?.y ?? 5540);
  const hi = $derived(years.at(-1)?.y ?? 5790);
  const bins = $derived.by(() => {
    const out: { d: number; n: number }[] = [];
    for (let d = Math.floor(lo / 10) * 10; d <= hi; d += 10) out.push({ d, n: 0 });
    for (const x of years) {
      const b = out[Math.floor(x.y / 10) - Math.floor(lo / 10)];
      if (b) b.n += count(x.i);
    }
    return out;
  });
  const max = $derived(Math.max(1, ...bins.map((b) => b.n)));
  let table = $state(false);
  let from = $state(0);
  let to = $state(0);
  $effect.pre(() => {
    from = range?.[0] ?? lo;
    to = range?.[1] ?? hi;
  });
  const inRange = (d: number) => !range || (d + 9 >= range[0] && d <= range[1]);
  const set = () => onrange(from <= lo && to >= hi ? null : [Math.min(from, to), Math.max(from, to)]);
</script>

<div class="bx-hist" role="group" aria-label={tr('Recordings by decade', 'הקלטות לפי עשור')}>
  {#each bins as b (b.d)}
    <button
      class="bx-bar"
      class:bx-off={!inRange(b.d)}
      style:--h={`${(100 * b.n) / max}%`}
      disabled={b.n === 0}
      aria-label={`${b.d}–${b.d + 9}: ${formatCount(b.n, ui.lang)}`}
      title={`${b.d}–${b.d + 9}: ${formatCount(b.n, ui.lang)}`}
      onclick={() => onrange(range && range[0] === b.d && range[1] === b.d + 9 ? null : [b.d, b.d + 9])}
    ></button>
  {/each}
</div>
<div class="bx-sl">
  <label
    ><span>{tr('From', 'מ־')} <b>{from}</b></span>
    <input type="range" min={lo} max={hi} bind:value={from} onchange={set} data-testid="year-from" /></label
  >
  <label
    ><span>{tr('To', 'עד')} <b>{to}</b></span>
    <input type="range" min={lo} max={hi} bind:value={to} onchange={set} data-testid="year-to" /></label
  >
</div>
<button class="bx-link" onclick={() => (table = !table)} aria-expanded={table}>
  {table ? tr('Hide table', 'הסתר טבלה') : tr('Show as table', 'הצג כטבלה')}
</button>
{#if range}
  <button class="bx-link" onclick={() => onrange(null)}>{tr('All years', 'כל השנים')}</button>
{/if}
{#if table}
  <table class="bx-tab">
    <thead><tr><th>{tr('Decade', 'עשור')}</th><th>{tr('Recordings', 'הקלטות')}</th></tr></thead>
    <tbody>
      {#each bins as b (b.d)}
        {#if b.n}<tr><td>{b.d}–{b.d + 9}</td><td data-n={b.n}>{formatCount(b.n, ui.lang)}</td></tr>{/if}
      {/each}
    </tbody>
  </table>
{/if}

<style>
  .bx-hist {
    display: flex;
    align-items: flex-end;
    gap: 1px;
    height: 4rem;
    direction: ltr;
  }
  .bx-bar {
    flex: 1;
    min-width: 0;
    height: 100%;
    margin: 0;
    padding: 0;
    box-shadow: none;
    background: linear-gradient(to top, var(--wa-color-brand-fill-loud) var(--h), transparent var(--h));
    border: 0;
    border-block-end: 1px solid var(--wa-color-surface-border);
    border-radius: 0;
    cursor: pointer;
  }
  .bx-bar.bx-off {
    background: linear-gradient(to top, var(--wa-color-neutral-fill-normal) var(--h), transparent var(--h));
  }
  .bx-bar:hover:not(:disabled),
  .bx-bar:focus-visible {
    outline: 2px solid var(--wa-color-focus);
  }
  .bx-bar:disabled {
    cursor: default;
  }
  .bx-sl {
    display: grid;
    gap: var(--wa-space-2xs);
    margin-block: var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
  }
  .bx-sl label {
    display: grid;
  }
  .bx-sl input {
    width: 100%;
    margin: 0;
    accent-color: var(--wa-color-brand-fill-loud);
  }
  .bx-link {
    height: auto;
    margin: 0;
    box-shadow: none;
    margin-inline-end: var(--wa-space-s);
    padding: 0;
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: none;
    border: 0;
    cursor: pointer;
  }
  .bx-tab {
    width: 100%;
    font-size: var(--wa-font-size-s);
    font-variant-numeric: tabular-nums;
    border-collapse: collapse;
  }
  .bx-tab th,
  .bx-tab td {
    padding: 0.1rem var(--wa-space-2xs);
    text-align: start;
  }
  .bx-tab td:last-child {
    text-align: end;
  }
</style>
