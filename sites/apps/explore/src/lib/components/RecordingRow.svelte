<!--
  One recording as a row (concept-interactive.md principle 4: a row with Play, Queue and
  "Open page"; the detail lives on the archive). Views may use it as is:

    <RecordingRow o={ordinal} />          the default row
    <RecordingRow o={o} showSpeaker={false} />

  Titles are data: they are rendered as text (never {@html}) and isolated with dir="auto" on the
  truncating element itself, so the ellipsis is at the end of a Hebrew title in the English page.
-->
<script lang="ts">
  import type { Ordinal } from '@tlt/data/types';
  import { data } from '../data.svelte';
  import { player } from '../player.svelte';
  import { queue } from '../queue.svelte';
  import { recordingPage } from '../config';
  import { nameOf, tr, ui } from '../i18n.svelte';
  import { formatDuration } from '../format';
  import Icon from '../Icon.svelte';

  let { o, showSpeaker = true }: { o: Ordinal; showSpeaker?: boolean } = $props();

  const row = $derived(data.row(o));
  const speaker = $derived(row ? nameOf(data.speaker(row.sp)) : '');
  const current = $derived(row !== null && player.now?.id === row.id);
  const queued = $derived(row !== null && queue.items.some((x) => x.id === row.id));
  const done = $derived(row !== null && (void player.time, player.isDone(row.id)));
</script>

{#if row}
  <div class="xp-row" class:current data-o={o} data-id={row.id}>
    <button
      class="xp-row-play"
      onclick={() => (current ? player.toggle() : player.play(o))}
      aria-label={current && player.state === 'playing' ? tr('Pause', 'השהה') : tr('Play', 'נגן')}
    >
      <Icon name={current && player.state === 'playing' ? 'pause' : 'play'} />
    </button>
    <div class="xp-row-main">
      <span class="xp-row-title" dir="auto">{row.title}</span>
      <span class="xp-row-meta">
        {#if showSpeaker && speaker}<bdi dir="auto">{speaker}</bdi>{' · '}{/if}{formatDuration(row.d, ui.lang)}
        {#if done}{' · '}<span class="xp-row-done">{tr('finished', 'נשמע')}</span>{/if}
        {#if row.c !== null}{' · '}<span>{tr('copy', 'עותק')}</span>{/if}
        {#if data.index?.pc?.[o] != null}{' · '}<span>{tr('part of a longer recording', 'חלק מהקלטה ארוכה')}</span>{/if}
      </span>
    </div>
    <button
      class="xp-row-q"
      onclick={() => player.enqueue([o])}
      disabled={queued}
      aria-label={queued ? tr('In the queue', 'בתור') : tr('Add to queue', 'הוסף לתור')}
      title={queued ? tr('In the queue', 'בתור') : tr('Add to queue', 'הוסף לתור')}
    >
      <Icon name={queued ? 'check' : 'queue'} />
    </button>
    <a class="xp-row-open" href={recordingPage(row.id)} aria-label={tr('Open page', 'פתח דף')} title={tr('Open page', 'פתח דף')}>
      <Icon name="external" />
    </a>
  </div>
{/if}

<style>
  .xp-row {
    display: grid;
    grid-template-columns: auto 1fr auto auto;
    align-items: center;
    gap: var(--wa-space-s);
    padding: var(--wa-space-xs) var(--wa-space-s);
    border-radius: var(--wa-border-radius-m);
  }
  .xp-row:hover,
  .xp-row.current {
    background: color-mix(in oklab, var(--wa-color-brand-fill-quiet) 60%, transparent);
  }
  .xp-row button,
  .xp-row a {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    margin: 0;
    color: var(--wa-color-text-normal);
    background: transparent;
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    box-shadow: none;
  }
  .xp-row button:hover:not(:disabled),
  .xp-row a:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .xp-row .xp-row-play {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  .xp-row button:disabled {
    opacity: 0.6;
  }
  .xp-row-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  /* The title carries its own direction (dir="auto"), so the ellipsis falls at the end of a
     Hebrew title too, and aligns with the interface (match-parent). Truncation is CSS only. */
  .xp-row-title {
    text-align: match-parent;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .xp-row-meta {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .xp-row-done {
    color: var(--wa-color-success-on-quiet);
  }
</style>
