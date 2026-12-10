<!--
  The Speaker view (package X5): the index of speakers, or one speaker's page. Each is loaded
  on demand, so the index does not carry the charts' code and a speaker page not the pack.
-->
<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  let { route }: ViewProps = $props();
  const id = $derived(route.params['id'] ? Number.parseInt(route.params['id'], 10) : null);
  const index = () => import('./SpeakerIndex.svelte');
  const page = () => import('./SpeakerPage.svelte');
</script>

<section class="xp-speaker" data-view="speaker">
  {#if id === null}
    {#await index() then m}<m.default {route} />{/await}
  {:else}
    {#await page() then m}{#key id}<m.default {route} {id} />{/key}{/await}
  {/if}
</section>
