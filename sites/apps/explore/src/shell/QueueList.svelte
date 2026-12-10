<!-- The queue as a list: play, move up/down, remove. Used by the drawer and the /queue page. -->
<script lang="ts">
  import { player } from '../lib/player.svelte';
  import { queue } from '../lib/queue.svelte';
  import { data } from '../lib/data.svelte';
  import { nameOf, tr, ui } from '../lib/i18n.svelte';
  import { formatDuration } from '../lib/format';
  import Icon from '../lib/Icon.svelte';

  function move(i: number, to: number) {
    queue.move(i, to);
    player.relink();
  }
  function remove(i: number) {
    queue.remove(i);
    player.relink();
  }
</script>

{#if queue.items.length === 0}
  <p class="xp-empty">{tr('The queue is empty. Use the queue button on any recording to add it.', 'התור ריק. הוסיפו הקלטות בכפתור התור שליד כל הקלטה.')}</p>
{:else}
  <ol class="xp-queue" data-testid="queue-list">
    {#each queue.items as it, i (it.id)}
      <li class:current={i === queue.at} data-id={it.id}>
        <button class="xp-q-title" onclick={() => player.playAt(i)} aria-current={i === queue.at ? 'true' : undefined}>
          <bdi dir="auto">{it.title}</bdi>
          <span class="xp-q-meta">
            {#if it.sp !== null && data.speaker(it.sp)}<bdi dir="auto">{nameOf(data.speaker(it.sp))}</bdi> · {/if}{formatDuration(it.d, ui.lang)}
          </span>
        </button>
        <span class="xp-q-tools">
          <button onclick={() => move(i, i - 1)} disabled={i === 0} aria-label={tr('Move up', 'העלה')}>↑</button>
          <button onclick={() => move(i, i + 1)} disabled={i === queue.items.length - 1} aria-label={tr('Move down', 'הורד')}>↓</button>
          <button onclick={() => remove(i)} aria-label={tr('Remove', 'הסר')}><Icon name="close" /></button>
        </span>
      </li>
    {/each}
  </ol>
{/if}

<style>
  .xp-queue {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-2xs);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .xp-queue li {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    border-radius: var(--wa-border-radius-m);
  }
  .xp-queue li.current {
    background: color-mix(in oklab, var(--wa-color-brand-fill-quiet) 70%, transparent);
  }
  .xp-q-title {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: stretch;
    min-width: 0;
    padding: var(--wa-space-xs) var(--wa-space-s);
    color: inherit;
    text-align: start;
    background: transparent;
    border: 0;
    border-radius: var(--wa-border-radius-m);
  }
  .xp-q-title bdi {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .xp-q-meta {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .xp-q-tools {
    display: inline-flex;
    flex: none;
  }
  .xp-q-tools button {
    width: 2rem;
    height: 2rem;
    padding: 0;
    color: inherit;
    background: transparent;
    border: 0;
    border-radius: var(--wa-border-radius-pill);
  }
  .xp-q-tools button:disabled {
    opacity: 0.35;
  }
  .xp-empty {
    color: var(--wa-color-text-quiet);
  }
</style>
