<!--
  One facet group's values: a checkbox per value with its live count; values that would give
  zero are greyed out (still selectable when selected, to undo). `search` adds a filter box and
  shows the top `limit` by count, the selected ones first; otherwise the items are drawn in
  the given order (trees come in pre-flattened with `depth`, headings with `head`).
-->
<svelte:options css="injected" />
<script lang="ts" module>
  export interface Item {
    v: number | string;
    label: string;
    /** Extra words the filter box matches (the other language, aliases). */
    alt?: string;
    depth?: number;
    head?: boolean;
    /** Listed before the others, whatever its count (the Rebbe, among the speakers). */
    first?: boolean;
  }
</script>

<script lang="ts">
  import type { FacetValue } from '@tlt/data-client';
  import { num as formatCount } from './model';
  import { tr, ui } from '../../lib/i18n.svelte';

  let {
    g,
    items,
    count,
    selected,
    ontoggle,
    search = false,
    limit = 8,
    label,
  }: {
    g: string;
    items: Item[];
    count: (v: FacetValue) => number;
    selected: ReadonlySet<FacetValue>;
    ontoggle: (v: FacetValue) => void;
    search?: boolean;
    limit?: number;
    label: string;
  } = $props();

  let text = $state('');
  let all = $state(false);

  const fold = (s: string) => s.toLowerCase().replace(/[֑-ׇ"'׳״`]/g, '');

  const shown = $derived.by(() => {
    if (!search) return items;
    const t = fold(text.trim());
    const pool = t ? items.filter((x) => fold(x.label + ' ' + (x.alt ?? '')).includes(t)) : items;
    const sel = pool.filter((x) => selected.has(x.v));
    const rest = pool
      .filter((x) => !selected.has(x.v) && (all || t || count(x.v) > 0))
      .sort((a, b) => Number(b.first ?? false) - Number(a.first ?? false) || count(b.v) - count(a.v));
    return [...sel, ...(all || t ? rest : rest.slice(0, Math.max(0, limit - sel.length)))];
  });
  const hidden = $derived(
    search && !all && !text ? items.filter((x) => !selected.has(x.v) && count(x.v) > 0).length - shown.filter((x) => !selected.has(x.v)).length : 0,
  );
</script>

{#if search}
  <input
    class="bx-find"
    type="search"
    bind:value={text}
    placeholder={tr(`Find a ${label.toLowerCase()}`, `חיפוש ${label}`)}
    aria-label={tr(`Find a ${label.toLowerCase()}`, `חיפוש ${label}`)}
  />
{/if}
<ul class="bx-vals" class:bx-scroll={!search || all}>
  {#each shown as x (x.head ? 'h' + x.v : x.v)}
    {#if x.head}
      <li class="bx-head"><bdi dir="auto">{x.label}</bdi></li>
    {:else}
      {@const n = count(x.v)}
      {@const on = selected.has(x.v)}
      <li style:padding-inline-start={x.depth ? `${x.depth}rem` : undefined}>
        <label class:bx-zero={n === 0 && !on}>
          <input type="checkbox" checked={on} disabled={n === 0 && !on} onchange={() => ontoggle(x.v)} data-g={g} data-v={x.v} />
          <span class="bx-l"><bdi dir="auto">{x.label}</bdi></span>
          <span class="bx-n" data-n={n}>{formatCount(n, ui.lang)}</span>
        </label>
      </li>
    {/if}
  {:else}
    <li class="bx-none">{tr('Nothing matches', 'אין התאמות')}</li>
  {/each}
</ul>
{#if search && (hidden > 0 || all)}
  <button class="bx-link" onclick={() => (all = !all)}>
    {all ? tr('Show fewer', 'הצג פחות') : tr(`Show all ${formatCount(items.length, 'en')}`, `הצג את כל ה־${formatCount(items.length, 'he')}`)}
  </button>
{/if}

<style>
  .bx-find {
    width: 100%;
    height: auto;
    margin-block-start: 0;
    margin-block-end: var(--wa-space-2xs);
    padding: var(--wa-space-2xs) var(--wa-space-xs);
    color: inherit;
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: var(--wa-color-surface-lowered);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-s);
  }
  .bx-vals {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--wa-font-size-s);
  }
  .bx-scroll {
    max-height: 18rem;
    overflow-y: auto;
  }
  label {
    display: flex;
    gap: var(--wa-space-xs);
    align-items: center;
    width: 100%;
    margin: 0;
    padding-block: 0.15rem;
    cursor: pointer;
  }
  input[type='checkbox'] {
    flex: none;
    margin: 0;
    accent-color: var(--wa-color-brand-fill-loud);
  }
  .bx-l {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .bx-n {
    color: var(--wa-color-text-quiet);
    font-variant-numeric: tabular-nums;
  }
  .bx-zero {
    opacity: 0.45;
    cursor: default;
  }
  .bx-head {
    margin-block-start: var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .bx-none {
    color: var(--wa-color-text-quiet);
  }
  .bx-link {
    height: auto;
    margin: 0;
    padding: 0;
    box-shadow: none;
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: none;
    border: 0;
    cursor: pointer;
  }
</style>
