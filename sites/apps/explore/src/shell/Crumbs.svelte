<!--
  The breadcrumb (design C7) and the previous / next line (C8) of the current place: an ordered
  list with aria-current on the last item; arrows are drawn in CSS and mirror themselves in RTL.
-->
<script lang="ts">
  import type { Place } from '../lib/place.svelte';
  import { tr } from '../lib/i18n.svelte';
  let { p }: { p: Place } = $props();
</script>

<div class="xp">
<nav class="xc" aria-label={tr('Breadcrumb', 'נתיב')}>
  <ol>
    {#each p.trail as c (c.href)}<li><a href={c.href}><bdi dir="auto">{c.label}</bdi></a></li>{/each}
    <li aria-current="page"><bdi dir="auto">{p.current}</bdi></li>
  </ol>
</nav>
{#if p.prev || p.next}
  <nav class="xs" aria-label={p.sibs ?? tr('Previous and next', 'הקודם והבא')}>
    {#if p.prev}<a rel="prev" href={p.prev.href}><bdi dir="auto">{p.prev.label}</bdi></a>{:else}<span></span>{/if}
    {#if p.next}<a rel="next" href={p.next.href}><bdi dir="auto">{p.next.label}</bdi></a>{/if}
  </nav>
{/if}
</div>

<style>
  .xp {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 var(--wa-space-l);
  }
  .xc ol,
  .xs {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--wa-space-xs);
    margin: 0 0 var(--wa-space-2xs);
    padding: 0;
    list-style: none;
    font-size: var(--wa-font-size-s);
  }
  .xc li + li::before {
    content: '›';
    margin-inline-end: var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
    display: inline-block;
  }
  .xc li:last-child {
    color: var(--wa-color-text-quiet);
  }
  .xs {
    gap: var(--wa-space-m);
  }
  [rel='prev']::before {
    content: '← ';
  }
  [rel='next']::after {
    content: ' →';
  }
  :global([dir='rtl']) .xc li + li::before,
  :global([dir='rtl']) .xs a::before,
  :global([dir='rtl']) .xs a::after {
    scale: -1 1;
    display: inline-block;
  }
</style>
