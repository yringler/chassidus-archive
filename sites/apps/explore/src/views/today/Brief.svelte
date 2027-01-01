<!--
  The day's Tanya classes in a few lines: the title and the one line of each one's AI notes (`RecordingNotes.title`, `line`),
  with a button that plays that class (the first row below is often another one) and the notice. Nothing shows, and nothing is loaded, while the AI notes are off; a class with no
  notes, or whose notes have no line, is left out. The collections print the same on the daily learning site's card
  (minisites/framework/modules/today).
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { Ordinal, RecordingNotes, TextPair } from '@tlt/data/types';
  import { NOTES_WORDS as W, notice } from '@tlt/ui/notes';
  import { ai } from '../../lib/ai.svelte';
  import { archiveUrl, NOTES_BASE } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { formatDuration } from '../../lib/format';
  import { nameOf, tr, ui } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { player } from '../../lib/player.svelte';

  let { ordinals }: { ordinals: readonly Ordinal[] } = $props();

  interface Brief { o: Ordinal; id: string; s: number | null; by: string; title: TextPair; line: TextPair; rough: boolean }
  let list = $state.raw<Brief[]>([]);
  const words = (t: TextPair) => tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '');

  $effect(() => {
    if (ai.mode !== 'off') ai.needParts();
  });
  const key = $derived(ordinals.join());
  $effect(() => {
    void key;
    const parts = ai.parts;
    list = [];
    if (ai.mode === 'off' || !parts) return;
    let stale = false;
    const one = async (o: Ordinal): Promise<Brief[]> => {
      const d = await data.detail(o);
      if (!d || !(d.id in parts)) return [];
      const r = await fetch(`${NOTES_BASE}${encodeURIComponent(d.id)}.json?b=${data.build ?? ''}`);
      if (!r.ok) return [];
      const n = (await r.json()) as RecordingNotes;
      const sp = d.speaker_id === null ? undefined : data.speaker(d.speaker_id);
      return n.title && n.line ? [{ o, id: d.id, s: d.duration_s, by: sp ? nameOf(sp) : '', title: n.title, line: n.line, rough: n.rough }] : [];
    };
    // One class that fails to load doesn't take the others with it.
    void Promise.all(ordinals.map((o) => one(o).catch((): Brief[] => []))).then((x) => stale || (list = x.flat()));
    return () => (stale = true);
  });
</script>

{#if list.length}
  <div class="brief" data-ai-part data-testid="tanya-brief">
    <h4>{tr(...W.brief)} <abbr title={tr(...W.ai)}>AI</abbr></h4>
    {#each list as b (b.id)}
      <p class="t" dir="auto">{words(b.title)}</p>
      <p dir="auto">{words(b.line)}</p>
      <p class="play"><button class="go" onclick={() => player.from(b.o, 0)} aria-current={player.now?.id === b.id ? 'true' : undefined}><Icon name="play" /> {tr(...W.hear)}</button>
        <span class="q">{#if b.by}<bdi>{b.by}</bdi>{' · '}{/if}{formatDuration(b.s, ui.lang)}</span></p>
    {/each}
    <p class="q" role="note">{tr(...notice({ map: false, rough: list.some((b) => b.rough) }).short)} <a href={archiveUrl('/about#ai-notes')}>{tr(...W.about)}</a></p>
  </div>
{/if}

<style>
  .brief {
    margin-block: var(--wa-space-s) 0;
    padding-inline-start: var(--wa-space-s);
    border-inline-start: 3px solid var(--wa-color-brand-border-normal);
    font-size: var(--wa-font-size-s);
  }
  h4,
  p {
    margin: 0 0 var(--wa-space-2xs);
    font-size: inherit;
  }
  .t {
    font-weight: var(--wa-font-weight-bold);
    font-size: var(--wa-font-size-m);
  }
  .q {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
  }
  .play {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--wa-space-xs);
  }
  .go {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    min-height: 2rem;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--wa-color-text-link);
    font: inherit;
    cursor: pointer;
  }
  abbr {
    font-size: var(--wa-font-size-2xs);
    border: 1px solid;
    border-radius: 3px;
    padding-inline: 0.3em;
    text-decoration: none;
  }
</style>
