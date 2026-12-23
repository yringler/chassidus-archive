<!--
  The part of the class being heard, under the player's controls (docs/transcript-features.md): its title, a button to the
  next part, and the whole outline when opened. Shown when the loaded recording has class notes with an outline.
  The notice stays above the list, which opens scrolled to the part being heard. A long
  outline is in groups, and only the one being heard is open.
-->
<script lang="ts">
  import type { NoteSection, RecordingNotes, TextPair } from '@tlt/data/types';
  import { groupOutline, NOTES_WORDS as W, notice, onlyIn, sectionAt, type Words } from '@tlt/ui/notes';
  import { player } from '../lib/player.svelte';
  import { tr } from '../lib/i18n.svelte';
  import { formatTime } from '../lib/format';
  import { archiveUrl, recordingPage, SITE } from '../lib/config';
  import Icon from '../lib/Icon.svelte';

  let { notes, open = $bindable(false) }: { notes: RecordingNotes; open?: boolean } = $props();

  const w = (x: Words) => tr(x[0], x[1]);
  const words = (t: TextPair | null) => (t ? tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '') : '');
  const groups = $derived(groupOutline(notes));
  const on = $derived(sectionAt(notes.outline, player.time));
  const at = $derived(on ? notes.outline.indexOf(on) : -1);
  const next = $derived(notes.outline[at + 1] ?? null);
  const only = $derived(onlyIn(notes));

  // Opened, the list starts at the part being heard; after that it moves only when the visitor moves it.
  let list = $state<HTMLElement | null>(null);
  $effect(() => {
    if (!open || !list) return;
    const li = list.querySelector('li[aria-current]');
    if (li) list.scrollTop += li.getBoundingClientRect().top - list.getBoundingClientRect().top - 40;
  });
</script>

{#snippet part(o: NoteSection)}
  <li aria-current={o === on ? 'true' : undefined}>
    <button onclick={() => player.seek(o.s)} data-at={o.s}>
      <span class="n" dir="ltr">{formatTime(o.s)}</span><span dir="auto">{words(o.title)}</span>
    </button>
    {#if o === on && o.gist}<p dir="auto">{words(o.gist)}</p>{/if}
  </li>
{/snippet}

<div class="outline" data-testid="bar-outline">
  <details bind:open>
    <summary>
      <span class="count"><span class="word">{tr('Part', 'חלק')}</span> <bdi>{Math.max(1, at + 1)}/{notes.outline.length}</bdi></span>
      <small class="ai" role="img" aria-label={w(W.ai)}>AI</small>
      <bdi dir="auto" class="t">{words(on?.title ?? null)}</bdi>
    </summary>
    <p class="by">{w(notice(notes).short)}{#if only}{' '}{w(only)}{/if} <a href={archiveUrl('/about#ai-notes')}>{w(W.about)}</a>{' · '}<a href={recordingPage(notes.id, player.time)}>{tr('The full page', 'העמוד המלא')}</a>{#if SITE.report_url}{' · '}<a href={SITE.report_url.replace('{id}', encodeURIComponent(notes.id))} rel="noopener">{w(W.wrong)}</a>{/if}</p>
    <div class="list" bind:this={list}>
      {#each groups as g, k (k)}
        {#if g.head}
          <details class="g" open={!!on && g.list.includes(on)}>
            <summary>{w(g.head)}</summary>
            <ol>{#each g.list as o (o)}{@render part(o)}{/each}</ol>
          </details>
        {:else}
          <ol>{#each g.list as o (o)}{@render part(o)}{/each}</ol>
        {/if}
      {/each}
    </div>
  </details>
  <button class="next" aria-label={tr('Next part', 'החלק הבא')} disabled={!next} onclick={() => next && player.seek(next.s)} data-testid="bar-next-part">
    <span class="word">{tr('Next part', 'החלק הבא')}</span><Icon name="next" />
  </button>
</div>

<style>
  .outline {
    flex: 1 0 100%;
    position: relative;
    min-width: 0;
    font-size: var(--wa-font-size-s);
  }
  details {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    min-width: 0;
  }
  summary {
    display: flex;
    justify-content: start;
    gap: var(--wa-space-xs);
    align-items: center;
    margin: 0;
    padding: var(--wa-space-3xs) 0;
    cursor: pointer;
    white-space: nowrap;
  }
  /* The "Next part" button shares the first line; the open list has the whole width. */
  .outline > details > summary {
    max-width: calc(100% - 7.5rem);
  }
  .by {
    color: var(--wa-color-text-normal);
  }
  .ai {
    padding-inline: var(--wa-space-3xs);
    border: 1px solid var(--wa-color-neutral-border-normal);
    border-radius: var(--wa-border-radius-s);
    font-size: var(--wa-font-size-2xs);
    color: var(--wa-color-text-quiet);
  }
  .count,
  .n {
    color: var(--wa-color-text-quiet);
  }
  .t {
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: var(--wa-font-weight-semibold);
  }
  .list {
    max-height: min(50vh, 24rem);
    overflow-y: auto;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    margin: 0;
  }
  li p {
    margin: 0;
    padding-inline: calc(3.5rem + var(--wa-space-s) + var(--wa-space-2xs)) var(--wa-space-2xs);
  }
  .by {
    margin: 0 0 var(--wa-space-2xs);
  }
  li[aria-current] {
    background: var(--wa-color-neutral-fill-quiet);
  }
  li[aria-current] button {
    font-weight: var(--wa-font-weight-semibold);
  }
  li button {
    display: grid;
    grid-template-columns: 3.5rem minmax(0, 1fr);
    justify-items: start;
    gap: var(--wa-space-s);
    width: 100%;
    height: auto;
    white-space: normal;
    padding: var(--wa-space-2xs);
    color: inherit;
    font: inherit;
    text-align: start;
    background: none;
    border: 0;
  }
  li button:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .n {
    font-variant-numeric: tabular-nums;
  }
  .next {
    position: absolute;
    inset-block-start: 0;
    inset-inline-end: 0;
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-3xs);
    width: auto;
    height: auto;
    padding: var(--wa-space-3xs) var(--wa-space-xs);
    color: inherit;
    font: inherit;
    white-space: nowrap;
    background: none;
    border: 0;
  }
  .next:disabled {
    opacity: 0.4;
  }
  @media (pointer: coarse) {
    .outline > details > summary,
    .next {
      min-height: 44px;
    }
  }
  @media (max-width: 30rem) {
    .word {
      display: none;
    }
    .outline > details > summary {
      max-width: calc(100% - 3rem);
    }
  }
  :global(:dir(rtl)) .next :global(.xp-icon) {
    scale: -1 1;
  }
</style>
