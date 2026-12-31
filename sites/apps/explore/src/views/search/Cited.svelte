<!--
  An answer AI wrote: its paragraphs, whose numbers play the class from there, and the classes under them. With `cards`
  the classes are for somebody who has never heard one here: who teaches, in what language, and a button to listen.
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { LangCode } from '@tlt/data/types';
  import { data } from '../../lib/data.svelte';
  import { recordingPage } from '../../lib/config';
  import { formatTime } from '../../lib/format';
  import { nameOf, tr } from '../../lib/i18n.svelte';
  import { player } from '../../lib/player.svelte';
  import type { Answer } from './answer';

  import Icon from '../../lib/Icon.svelte';

  let { paragraphs, sources, cards = false, under }: Pick<Answer, 'paragraphs' | 'sources'> & {
    cards?: boolean;
    /** Between the answer and its classes. */
    under?: Snippet;
  } = $props();

  const source = (n: number) => sources[n - 1];
  /** Also before the catalog is in, on a page that opens with an answer: it plays once it is. */
  async function play(n: number): Promise<void> {
    const s = source(n);
    if (!s) return;
    await data.load('index').catch(() => {});
    const o = data.ordinalOf(s.id);
    if (o !== undefined) await player.from(o, s.s);
  }
  const LANG: Record<LangCode, [string, string]> = { he: ['In Hebrew', 'בעברית'], yi: ['In Yiddish', 'באידיש'], en: ['In English', 'באנגלית'] };
</script>

{#each paragraphs as p, k (k)}
  <p dir="auto" class="text">{#each p as x, j (j)}{#if typeof x === 'number'}{@const s = source(x)}<button class="num" onclick={() => play(x)} aria-label={tr(`Source ${x}, play from ${formatTime(s?.s ?? 0)}`, `מקור ${x}, השמעה מ־${formatTime(s?.s ?? 0)}`)}>{x}</button>{:else}{x}{/if}{/each}</p>
{/each}
{@render under?.()}
{#if cards}
  <h2>{tr('Hear it in the classes', 'לשמוע את זה בשיעורים')}</h2>
  <ol class="cards">
    {#each sources as s (s.n)}
      {@const o = data.ordinalOf(s.id)}
      {@const row = o === undefined ? null : data.row(o)}
      {@const on = player.now?.id === s.id && player.state === 'playing'}
      <li>
        <p class="who"><b class="n">{s.n}</b> <b dir="auto">{(row && nameOf(data.speaker(row.sp))) ?? ''}</b>{#if row?.l}<span class="quiet">{' · '}{tr(...LANG[row.l])}</span>{/if}</p>
        {#if row}<p><a href={recordingPage(s.id, s.s)} dir="auto">{row.title}</a></p>{/if}
        <p class="quiet">{tr('AI note:', 'סיכום AI:')} <bdi>{tr(s.title[0] ?? s.title[1] ?? '', s.title[1] ?? s.title[0] ?? '')}</bdi></p>
        {#if data.index && !row}<p class="quiet">{tr('This recording is no longer here.', 'ההקלטה הזאת כבר אינה כאן.')}</p>
        {:else}<button class="hear" onclick={() => play(s.n)}><Icon name="play" /> <span>{on ? tr('Go to', 'מעבר אל') : tr('Listen from', 'השמעה מ־')} <bdi dir="ltr">{formatTime(s.s)}</bdi></span></button>{/if}
      </li>
    {/each}
  </ol>
{:else}
<ol>
  {#each sources as s (s.n)}
    {@const o = data.ordinalOf(s.id)}
    <li>
      <button class="src" onclick={() => play(s.n)}><b>{s.n}</b> <span dir="ltr">{formatTime(s.s)}</span> <span dir="auto">{tr(s.title[0] ?? s.title[1] ?? '', s.title[1] ?? s.title[0] ?? '')}</span></button>
      {#if o !== undefined}<a href={recordingPage(s.id, s.s)} dir="auto">{data.row(o)?.title}</a>{/if}
    </li>
  {/each}
</ol>
{/if}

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
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-l);
  }
  .cards {
    display: grid;
    gap: var(--wa-space-s);
  }
  .cards li {
    display: grid;
    gap: var(--wa-space-2xs);
    padding: var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .cards p {
    margin: 0;
  }
  .who {
    font-size: var(--wa-font-size-m);
  }
  .n {
    margin-inline-end: var(--wa-space-2xs);
    color: var(--wa-color-text-link);
  }
  .quiet {
    color: var(--wa-color-text-quiet);
  }
  .hear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--wa-space-xs);
    width: 100%;
    height: auto;
    min-height: 2.75rem;
    margin: var(--wa-space-2xs) 0 0;
    font-size: var(--wa-font-size-m);
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border: 0;
    border-radius: var(--wa-border-radius-m);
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
