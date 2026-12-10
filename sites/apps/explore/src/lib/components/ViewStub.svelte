<!-- Placeholder body for a view that its package has not built yet. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Route } from '../router.svelte';
  import T from '../T.svelte';
  let { route, owner, en, he, children }: { route: Route; owner: string; en: string; he: string; children?: Snippet } = $props();
</script>

<section class="xp-stub" data-view={route.view}>
  <h1><T {en} {he} /></h1>
  <p class="xp-stub-note"><T en={`This view is a stub; package ${owner} builds it.`} he={`תצוגה זו עדיין ריקה; חבילה ${owner} בונה אותה.`} /></p>
  {#if Object.keys(route.params).length}
    <dl>
      {#each Object.entries(route.params) as [k, v] (k)}<dt>{k}</dt><dd><bdi dir="auto">{v}</bdi></dd>{/each}
    </dl>
  {/if}
  {@render children?.()}
</section>

<style>
  .xp-stub-note {
    color: var(--wa-color-text-quiet);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--wa-space-2xs) var(--wa-space-m);
  }
  dt {
    font-weight: var(--wa-font-weight-semibold);
  }
  dd {
    margin: 0;
  }
</style>
