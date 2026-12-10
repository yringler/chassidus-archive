<!--
  The Continue shelf (concept-interactive.md): each class or series the listener started,
  with progress and the next unfinished part. The Today view (X2) and the /queue page show it.
-->
<script lang="ts">
  import { data } from '../data.svelte';
  import { player } from '../player.svelte';
  import { queue } from '../queue.svelte';
  import { continueItems, type ContinueItem } from '../continue';
  import { tr } from '../i18n.svelte';
  import { formatTime } from '../format';
  import Icon from '../Icon.svelte';

  let { max = 6 }: { max?: number } = $props();

  $effect(() => {
    void data.load('index', 'units', 'series').catch(() => {});
  });

  const items: ContinueItem[] = $derived.by(() => {
    const index = data.index;
    if (!index || !data.units || !data.series) return [];
    void player.state; // refresh when a track ends or starts
    return continueItems(
      {
        index,
        byId: (id) => data.ordinalOf(id),
        unit: (u) => data.unit(u),
        series: (s) => data.seriesOf(s),
      },
      { recent: queue.recent, isDone: (id) => player.isDone(id), position: (id) => player.position(id) },
      max,
    );
  });
</script>

{#if items.length}
  <section class="xp-continue" aria-labelledby="xp-continue-h" data-testid="continue">
    <h2 id="xp-continue-h">{tr('Continue', 'המשך')}</h2>
    <ul>
      {#each items as c (c.kind + c.id)}
        {@const next = data.row(c.next)}
        <li>
          <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15.9" class="bg" />
            <circle cx="18" cy="18" r="15.9" class="fg" stroke-dasharray="{(100 * c.done) / c.total} 100" />
          </svg>
          <div class="txt">
            <bdi dir="auto" class="t">{c.title}</bdi>
            <span class="m">
              {c.done}/{c.total} · {tr('next:', 'הבא:')} <bdi dir="auto">{next?.title ?? ''}</bdi>
              {#if c.at > 0}({formatTime(c.at)}){/if}
            </span>
          </div>
          <button onclick={() => player.play(c.next)} aria-label={tr('Continue', 'המשך') + ': ' + (next?.title ?? '')}>
            <Icon name="play" />
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
    gap: var(--wa-space-s);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    padding: var(--wa-space-s);
    background: color-mix(in oklab, var(--wa-color-surface-raised) 78%, transparent);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
  }
  .ring {
    flex: none;
    width: 2.5rem;
    height: 2.5rem;
    rotate: -90deg;
  }
  .ring circle {
    fill: none;
    stroke-width: 3.5;
  }
  .ring .bg {
    stroke: var(--wa-color-neutral-fill-normal);
  }
  .ring .fg {
    stroke: var(--wa-color-brand-fill-loud);
    stroke-linecap: round;
  }
  .txt {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .t,
  .m {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .m {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  button {
    width: 2.5rem;
    height: 2.5rem;
    padding: 0;
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border: 0;
    border-radius: var(--wa-border-radius-pill);
  }
</style>
