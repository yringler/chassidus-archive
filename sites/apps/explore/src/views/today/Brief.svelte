<!--
  The day's Tanya in a few lines: the title and one line of a class's AI notes (`briefOf`), a button that plays that class (the
  first row below is often another one) and the notice. In English, of each of the day's own classes that has notes. In Hebrew,
  of the portion's Hebrew class (`portion.he`), played from where it comes to the portion; while that class has no notes, or the AI
  notes are off, it is there without the lines. Another language's class is never given as if it were Hebrew: a portion with no
  Hebrew class shows nothing here. The collections print the same on the daily learning site's card (minisites/framework/modules/today).
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { LuachTanyaPortion, Ordinal, RecordingDetail, RecordingNotes, TextPair } from '@tlt/data/types';
  import { briefOf, NOTES_WORDS as W, notice } from '@tlt/ui/notes';
  import { ai } from '../../lib/ai.svelte';
  import { archiveUrl, NOTES_BASE } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { formatDuration } from '../../lib/format';
  import { nameOf, tr, ui } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { player } from '../../lib/player.svelte';

  let { portion }: { portion: LuachTanyaPortion } = $props();

  interface Brief { o: Ordinal; d: RecordingDetail; at: number; to: number | null; text: { title: TextPair; line: TextPair } | null; rough: boolean }
  let list = $state.raw<Brief[]>([]);
  const words = (t: TextPair) => tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '');
  const by = (d: RecordingDetail) => { const s = d.speaker_id === null ? undefined : data.speaker(d.speaker_id); return s ? nameOf(s) : ''; };

  $effect(() => {
    if (ai.mode !== 'off') ai.needParts();
  });
  const wanted = $derived(JSON.stringify(ui.lang === 'he' ? (portion.he ? [portion.he] : []) : portion.r.map((o) => ({ o }))));
  $effect(() => {
    const classes = JSON.parse(wanted) as { o: Ordinal; s?: number; e?: number }[];
    const parts = ai.mode === 'off' ? null : ai.parts;
    list = [];
    let stale = false;
    const one = async ({ o, s, e }: (typeof classes)[number]): Promise<Brief[]> => {
      const d = await data.detail(o);
      if (!d) return [];
      const on = s === undefined || e === undefined ? undefined : { s, e };
      const r = parts && d.id in parts ? await fetch(`${NOTES_BASE}${encodeURIComponent(d.id)}.json?b=${data.build ?? ''}`).catch(() => null) : null;
      const n = r?.ok ? ((await r.json()) as RecordingNotes) : null;
      const text = n && briefOf(n, on, d.duration_s);
      return text || on ? [{ o, d, at: s ?? 0, to: e ?? null, text, rough: n?.rough ?? false }] : [];
    };
    // One class that fails to load doesn't take the others with it.
    void Promise.all(classes.map((c) => one(c).catch((): Brief[] => []))).then((x) => stale || (list = x.flat()));
    return () => (stale = true);
  });
  const said = $derived(list.some((b) => b.text));
</script>

{#if list.length}
  <div class="brief" data-testid="tanya-brief">
    <h4>{#if said}{tr(...W.brief)} <abbr title={tr(...W.ai)}>AI</abbr>{:else}{tr(...W.hebrew)}{/if}</h4>
    {#each list as b (b.o)}
      {#if b.text}
        <p class="t" dir="auto">{words(b.text.title)}</p>
        <p dir="auto">{words(b.text.line)}</p>
      {/if}
      <p class="play"><button class="go" onclick={() => (b.to === null ? player.from(b.o, b.at) : player.playParts({ key: `tanya:${portion.tyid}`, title: by(b.d), parts: [{ id: b.d.id, s: b.at, e: b.to, title: b.d.title }] }))} aria-current={player.now?.id === b.d.id ? 'true' : undefined}><Icon name="play" /> {b.at ? tr(...W.hearPortion) : tr(...W.hear)}</button>
        <span class="q">{#if by(b.d)}<bdi>{by(b.d)}</bdi>{' · '}{/if}{formatDuration(b.to === null ? b.d.duration_s : b.to - b.at, ui.lang)}</span></p>
    {/each}
    {#if said}<p class="q" role="note">{tr(...notice({ map: false, rough: list.some((b) => b.rough) }).short)} <a href={archiveUrl('/about#ai-notes')}>{tr(...W.about)}</a></p>{/if}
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
