<!--
  The day's Tanya classes in a few lines: the title and the one line of each one's AI notes (`RecordingNotes.title`, `line`),
  under its teacher, with the notice. Nothing shows, and nothing is loaded, while the AI notes are off; a class with no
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
  import { nameOf, tr } from '../../lib/i18n.svelte';

  let { ordinals }: { ordinals: readonly Ordinal[] } = $props();

  interface Brief { id: string; by: string; title: TextPair; line: TextPair; rough: boolean }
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
      return n.title && n.line ? [{ id: d.id, by: sp ? nameOf(sp) : '', title: n.title, line: n.line, rough: n.rough }] : [];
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
      {#if b.by}<p class="q"><bdi>{b.by}</bdi></p>{/if}
    {/each}
    <p class="q" role="note">{tr(...notice({ map: false, rough: list.some((b) => b.rough) }).short)} <a href={archiveUrl('/about#ai-notes')}>{tr(...W.about)}</a></p>
  </div>
{/if}

<style>
  .brief {
    margin: 0;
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
  abbr {
    font-size: var(--wa-font-size-2xs);
    border: 1px solid;
    border-radius: 3px;
    padding-inline: 0.3em;
    text-decoration: none;
  }
</style>
