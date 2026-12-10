<!--
  Stub of Today (X2 replaces it). It shows the store in use: the luach day (drawn before the
  index arrives), the Continue shelf, and the recordings tagged with the day through the engine.
-->
<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  import { data, todayIso } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { labelOf, pick, tr } from '../../lib/i18n.svelte';
  import ViewStub from '../../lib/components/ViewStub.svelte';
  import ContinueShelf from '../../lib/components/ContinueShelf.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';

  let { route }: ViewProps = $props();

  const day = $derived(data.day(todayIso()) ?? data.luach?.days[0]);
  const cal = $derived(route.params['day'] ? `cal:${route.params['day']}` : day?.cal);
  const sub = $derived(cal ? data.subjectBySid(cal) : undefined);
  let rows = $state<number[]>([]);
  let total = $state(0);

  $effect(() => {
    const i = sub?.i;
    if (i === undefined) return;
    let stale = false;
    engine.query({ filter: { calendar: [i] }, limit: 10 }).then((r) => {
      if (stale) return;
      rows = r.rows;
      total = r.total;
    });
    return () => (stale = true);
  });
</script>

<ViewStub {route} owner="X2" en="Today" he="היום">
  {#if day}
    <p class="xp-date" data-testid="today-date">
      <bdi>{pick(day.hd)}</bdi>
      {#each day.parsha as p (p)} · <bdi>{labelOf(data.subjectBySid(p)) || p}</bdi>{/each}
    </p>
  {/if}
  <ContinueShelf />
  {#if sub}
    <h2>{labelOf(sub)} <small>({total})</small></h2>
    {#each rows as o (o)}<RecordingRow {o} />{/each}
  {:else}
    <p>{tr('Loading the catalog…', 'טוען את הקטלוג…')}</p>
  {/if}
</ViewStub>
