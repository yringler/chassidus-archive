<!--
  /voices/<slug>: one section or piece (or any node of the seforim tree) and every teacher's
  recordings of it (concept-interactive.md §4). `?sp=<id>` opens a teacher's parts; `?table=1`
  shows the list as a table.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  import { data } from '../../lib/data.svelte';
  import { tr } from '../../lib/i18n.svelte';
  import { getTree } from '../seforim/tree';
  import Panel from './Panel.svelte';

  let { route }: ViewProps = $props();

  $effect(() => {
    data.load('index', 'subjects', 'speakers').catch(() => {});
  });
  const tree = $derived(data.index && data.subjects && data.speakers ? getTree(data.index, data.subjects, data.speakers) : null);
  const node = $derived(tree?.bySlug.get(route.params['slug'] ?? ''));
</script>

{#if node}
  <Panel {node} {route} standalone />
{:else if tree}
  <section>
    <h1>{tr('Voices', 'קולות')}</h1>
    <p data-testid="voices-missing">{tr('No recordings of this text were found.', 'לא נמצאו הקלטות של טקסט זה.')} <a href="/seforim">{tr('Seforim', 'ספרים')}</a></p>
  </section>
{:else}
  <p aria-busy="true">{tr('Loading the catalog…', 'טוען את הקטלוג…')}</p>
{/if}
