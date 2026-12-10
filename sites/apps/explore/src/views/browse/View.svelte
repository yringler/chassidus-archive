<!--
  Stub of Browse (X3 replaces it): reads the filter from the URL (lib/browse.ts), asks the
  engine for a page of rows, and writes the text box back to the URL.
-->
<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { router } from '../../lib/router.svelte';
  import { readBrowse, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { tr } from '../../lib/i18n.svelte';
  import ViewStub from '../../lib/components/ViewStub.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';

  let { route }: ViewProps = $props();

  const look = $derived(data.subjects ? slugMap(data.subjects) : null);
  const bs = $derived(readBrowse(route.query, look));
  let rows = $state<number[]>([]);
  let total = $state<number | null>(null);

  $effect(() => {
    const s = bs;
    let stale = false;
    const q = { filter: s.filter, text: s.text, canonical: !s.copies, limit: 50, ...(s.sort ? { sort: s.sort } : {}) };
    engine.query(q).then((r) => {
      if (stale) return;
      rows = r.rows;
      total = r.total;
    });
    return () => (stale = true);
  });
</script>

<ViewStub {route} owner="X3" en="Browse" he="עיון">
  <input
    type="search"
    value={bs.text}
    placeholder={tr('Filter titles', 'סינון כותרות')}
    aria-label={tr('Filter titles', 'סינון כותרות')}
    oninput={(e) => router.updateQuery({ q: (e.currentTarget as HTMLInputElement).value })}
  />
  <p data-testid="browse-total">
    {total === null ? tr('Loading…', 'טוען…') : tr(`${total} recordings`, `${total} הקלטות`)}
    {#if rows.length}<button onclick={() => player.enqueue(rows)} data-testid="queue-all">{tr('Queue all', 'הוסף הכל לתור')}</button>{/if}
  </p>
  <div data-testid="browse-rows">
    {#each rows as o (o)}<RecordingRow {o} />{/each}
  </div>
</ViewStub>
