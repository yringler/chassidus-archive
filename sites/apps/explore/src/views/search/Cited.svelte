<!-- An answer AI wrote: its paragraphs, whose numbers play the class from there, and the classes under them. -->
<svelte:options css="injected" />
<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { recordingPage } from '../../lib/config';
  import { formatTime } from '../../lib/format';
  import { tr } from '../../lib/i18n.svelte';
  import { player } from '../../lib/player.svelte';
  import type { Answer } from './answer';

  let { paragraphs, sources }: Pick<Answer, 'paragraphs' | 'sources'> = $props();

  const source = (n: number) => sources[n - 1];
  function play(n: number): void {
    const s = source(n);
    const o = s && data.ordinalOf(s.id);
    if (s && o !== undefined) player.from(o, s.s);
  }
</script>

{#each paragraphs as p, k (k)}
  <p dir="auto" class="text">{#each p as x, j (j)}{#if typeof x === 'number'}{@const s = source(x)}<button class="num" onclick={() => play(x)} aria-label={tr(`Source ${x}, play from ${formatTime(s?.s ?? 0)}`, `מקור ${x}, השמעה מ־${formatTime(s?.s ?? 0)}`)}>{x}</button>{:else}{x}{/if}{/each}</p>
{/each}
<ol>
  {#each sources as s (s.n)}
    {@const o = data.ordinalOf(s.id)}
    <li>
      <button class="src" onclick={() => play(s.n)}><b>{s.n}</b> <span dir="ltr">{formatTime(s.s)}</span> <span dir="auto">{tr(s.title[0] ?? s.title[1] ?? '', s.title[1] ?? s.title[0] ?? '')}</span></button>
      {#if o !== undefined}<a href={recordingPage(s.id, s.s)} dir="auto">{data.row(o)?.title}</a>{/if}
    </li>
  {/each}
</ol>

<style>
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .text {
    margin-block: var(--wa-space-s);
    line-height: 1.6;
  }
  .num {
    width: auto;
    height: auto;
    min-width: 1.75rem;
    margin-inline: 0.2em 0;
    padding: 0.1em 0.4em;
    font-size: var(--wa-font-size-xs);
    line-height: 1.4;
    color: var(--wa-color-text-link);
    background: var(--wa-color-brand-fill-quiet);
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    box-shadow: none;
    vertical-align: 0.1em;
  }
  li {
    margin: 0;
    padding-block: var(--wa-space-2xs);
    border-block-start: 1px solid var(--wa-color-surface-border);
    font-size: var(--wa-font-size-s);
  }
  .src {
    display: block;
    width: 100%;
    height: auto;
    min-height: 2.75rem;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: start;
    white-space: normal;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .src [dir='ltr'] {
    font-variant-numeric: tabular-nums;
    color: var(--wa-color-text-link);
  }
  li a {
    color: var(--wa-color-text-quiet);
  }
</style>
