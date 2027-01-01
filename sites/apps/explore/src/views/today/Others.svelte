<!--
  Other teachers' classes on the day's Tanya portion (`portion.classes`), one a teacher and language: each plays from where the class
  comes to the portion and stops where it goes on. The collections print the same on the daily learning site's card.
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { LangCode, LuachTanyaPortion, RecordingDetail, TanyaYomiClass } from '@tlt/data/types';
  import { NOTES_WORDS as W } from '@tlt/ui/notes';
  import { recordingPage } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { formatCount, formatDuration } from '../../lib/format';
  import { nameOf, tr, ui } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { player } from '../../lib/player.svelte';

  let { portion }: { portion: LuachTanyaPortion } = $props();

  const LANG: Record<LangCode, [string, string]> = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] };
  interface Other extends TanyaYomiClass { d: RecordingDetail }
  let list = $state.raw<Other[]>([]);
  let lang = $state<string | null>(null);
  const by = (d: RecordingDetail) => { const s = d.speaker_id === null ? undefined : data.speaker(d.speaker_id); return s ? nameOf(s) : ''; };

  const wanted = $derived(JSON.stringify(portion.classes ?? []));
  $effect(() => {
    const classes = JSON.parse(wanted) as TanyaYomiClass[];
    let stale = false;
    list = [];
    lang = null;
    void Promise.all(classes.map((c) => data.detail(c.o).then((d) => (d ? [{ ...c, d }] : [])).catch((): Other[] => []))).then((x) => stale || (list = x.flat()));
    return () => (stale = true);
  });
  const langs = $derived([...new Set(list.map((x) => x.d.l))].filter((l) => l !== null));
  const shown = $derived(lang === null ? list : list.filter((x) => x.d.l === lang));
  const key = $derived(`tanya:${portion.tyid}`);
  const on = (x: Other) => player.parts?.key === key && player.part?.id === x.d.id;
  const play = (x: Other) => (on(x) ? player.toggle() : void player.playParts({ key, title: by(x.d), parts: [{ id: x.d.id, s: x.s, e: x.e, title: x.d.title }] }));
</script>

{#if list.length}
  <section class="others" data-testid="tanya-others" aria-labelledby="tanya-others-h">
    <h4 id="tanya-others-h">{tr(...W.others)} <span class="q">{formatCount(list.length, ui.lang)}</span></h4>
    <p class="q">{tr(...W.othersNote)}</p>
    {#if langs.length > 1}
      <div class="chips" role="group" aria-label={tr('Language', 'שפה')}>
        <button aria-pressed={lang === null} onclick={() => (lang = null)}>{tr('All', 'הכול')}</button>
        {#each langs as l (l)}<button aria-pressed={lang === l} onclick={() => (lang = l)}>{tr(...LANG[l])}</button>{/each}
      </div>
    {/if}
    <ul>
      {#each shown as x (x.o)}
        <li aria-current={on(x) ? 'true' : undefined}>
          <button class="go" onclick={() => play(x)} aria-label={`${tr('Play', 'נגן')}: ${by(x.d)}`}><Icon name={on(x) && player.state === 'playing' ? 'pause' : 'play'} /></button>
          <div>
            <strong><bdi>{by(x.d)}</bdi></strong>
            <a class="t" href={recordingPage(x.d.id)}><bdi dir="auto">{x.d.title}</bdi></a>
            <span class="q">{formatDuration(x.e - x.s, ui.lang)} {tr(...W.onPortion)}{#if x.d.l}{' · '}{tr(...LANG[x.d.l])}{/if}</span>
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .others {
    min-width: 0;
    padding: var(--wa-space-m);
    background: color-mix(in oklab, var(--wa-color-surface-raised) 82%, transparent);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
  }
  h4,
  p {
    margin: 0 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  .q,
  .t {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: normal;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    padding-block: var(--wa-space-xs);
  }
  li > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  button {
    font: inherit;
    cursor: pointer;
    border: 0;
  }
  .go {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border-radius: 50%;
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs);
    margin-block: var(--wa-space-2xs);
  }
  .chips button {
    min-height: 2rem;
    padding: 0 var(--wa-space-s);
    box-shadow: none;
    border-radius: var(--wa-border-radius-pill);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-normal);
    background: var(--wa-color-neutral-fill-quiet);
  }
  .chips button[aria-pressed='true'] {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
</style>
