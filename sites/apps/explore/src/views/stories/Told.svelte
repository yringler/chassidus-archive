<!--
  Stories from classes (docs/transcript-features.md#stories), from the class notes: `/stories/told` lists the tellers,
  `/stories/told/<speaker id>` one teller's stories, each playing from its own second. More than forty are divided by
  series, as closed groups. Only stories told whole that stand on their own (the data's `stories/`).
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { StoriesIndex, TextPair, ToldStory } from '@tlt/data/types';
  import { NOTES_WORDS as W, notice } from '@tlt/ui/notes';
  import { data } from '../../lib/data.svelte';
  import { player } from '../../lib/player.svelte';
  import { place } from '../../lib/place.svelte';
  import { nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl, NOTES_BASE, recordingPage, STUDY_AIDS } from '../../lib/config';
  import { formatCount, formatTime } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import { TOLD, bySeries } from './model';

  /** `door`: only the way in, for the Stories home. */
  let { teller = null, door = false }: { teller?: string | null; door?: boolean } = $props();
  void data.load('index', 'speakers', 'series').catch(() => {});

  const n = (x: number) => formatCount(x, ui.lang);
  const words = (t: TextPair | null) => (t ? tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '') : '');
  const file = <T,>(name: string): Promise<T> =>
    fetch(`${NOTES_BASE}stories/${name}.json?b=${data.build ?? ''}`).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));

  let index = $state.raw<StoriesIndex | null>(null);
  let list = $state.raw<ToldStory[] | null>(null);
  let missing = $state(false);
  $effect(() => {
    if (!data.build) return;
    file<StoriesIndex>('index').then((x) => (index = x), () => (missing = true));
  });
  $effect(() => {
    const t = teller;
    list = null;
    if (!data.build || !t || !index?.tellers.some((x) => String(x.sp) === t)) return;
    let stale = false;
    file<ToldStory[]>(t).then((x) => stale || (list = x), () => stale || (missing = true));
    return () => (stale = true);
  });

  const total = $derived(index?.tellers.reduce((s, t) => s + t.n, 0) ?? 0);
  const speaker = (id: number) => nameOf(data.speaker(id)) || String(id);
  const groups = $derived(list && data.index ? bySeries(list, (id) => { const o = data.ordinalOf(id); return o === undefined ? null : (data.index!.se[o] ?? null); }) : []);
  const series = (id: string | null) => (id === null ? tr('Other classes', 'שיעורים אחרים') : data.seriesOf(id)?.name || id);

  const home = $derived({ href: '/stories', label: tr('Stories', 'סיפורים') });
  const told = $derived({ href: `/stories/${TOLD}`, label: tr('Stories from classes', 'סיפורים מתוך שיעורים') });
  $effect(() => {
    if (door) return;
    if (!teller) {
      place.set({ trail: [home], current: told.label, prev: null, next: null, sibs: '' });
      return;
    }
    const at = index?.tellers.findIndex((t) => String(t.sp) === teller) ?? -1;
    if (at < 0) return;
    const sib = (j: number) => { const t = index!.tellers[j]; return t ? { href: `/stories/${TOLD}/${t.sp}`, label: speaker(t.sp) } : null; };
    place.set({ trail: [home, told], current: speaker(Number(teller)), prev: sib(at - 1), next: sib(at + 1), sibs: tr('Tellers', 'מספרים') });
  });
</script>

{#snippet by()}
  <p class="by" role="note">{tr(...notice().short)} <a href={archiveUrl('/about#ai-notes')}>{tr(...W.about)}</a></p>
{/snippet}

{#snippet rows(l: readonly ToldStory[])}
  <ol class="told">
    {#each l as x (`${x.id} ${x.s}`)}
      {@const o = data.ordinalOf(x.id)}
      {#if o !== undefined}
        <li aria-current={player.now?.id === x.id && player.time >= x.s - 0.5 && player.time < x.e ? 'true' : undefined}>
          <button class="go" onclick={() => player.from(o, x.s)} data-at={x.s}>
            <span class="t"><Icon name="play" /><span dir="ltr">{formatTime(x.s)}</span></span>
            <span dir="auto">{words(x.title)}</span>
          </button>
          <details>
            <summary aria-label={tr('About this story', 'על הסיפור')}></summary>
            {#if words(x.gist)}<p dir="auto">{words(x.gist)}</p>{/if}
            {#if words(x.teaches)}<p dir="auto"><small>{tr(...W.teaches)}</small> {words(x.teaches)}</p>{/if}
            <p class="quiet">{#if x.basis === 'was_there'}{tr('He was there himself.', 'המספר נכח במעמד.')} {/if}{tr('In the class', 'בשיעור')} <a href={`${recordingPage(x.id)}?t=${Math.floor(x.s)}`} dir="auto">{data.row(o)?.title}</a></p>
          </details>
        </li>
      {/if}
    {/each}
  </ol>
{/snippet}

{#if door}
  <!-- Here from the first paint, before the count, so that nothing under it moves. -->
  {#if !missing}
    <section class="door">
      <h2><a href={told.href} data-testid="stories-told">{told.label}</a> <abbr title={tr(...W.ai)}>AI</abbr></h2>
      <p>{total ? tr(`${n(total)} stories`, `${n(total)} סיפורים`) : tr('Stories', 'סיפורים')} {tr('that teachers told in the middle of a class, by teller. Each plays from where it starts.', 'שסיפרו מגידי השיעור באמצע השיעור, לפי המספר. כל סיפור מושמע מתחילתו.')}</p>
      <p class="quiet">{tr('More of this kind:', 'עוד מסוג זה:')} <a href={STUDY_AIDS.href}>{pick(STUDY_AIDS.label)}</a></p>
    </section>
  {/if}
{:else if missing}
  <h1>{told.label}</h1>
  <p>{tr('These stories are not available right now.', 'סיפורים אלה אינם זמינים כעת.')} <a href="/stories">{home.label}</a></p>
{:else if !index}
  <p aria-busy="true">{tr('Loading the stories…', 'טוען את הסיפורים…')}</p>
{:else if !teller}
  <h1>{told.label}</h1>
  <p class="quiet">{tr(`${n(total)} stories that teachers told in the middle of a class, by teller.`, `${n(total)} סיפורים שסיפרו מגידי השיעור באמצע השיעור, לפי המספר.`)}</p>
  {@render by()}
  <ul class="tellers" data-testid="told-tellers">
    {#each index.tellers as t (t.sp)}<li><a href={`/stories/${TOLD}/${t.sp}`}><bdi dir="auto">{speaker(t.sp)}</bdi> <span class="quiet">{n(t.n)}</span></a></li>{/each}
  </ul>
{:else if !index.tellers.some((t) => String(t.sp) === teller)}
  <h1>{told.label}</h1>
  <p>{tr('There are no stories of this teller yet.', 'אין עדיין סיפורים מפי מספר זה.')} <a href={told.href}>{told.label}</a></p>
{:else}
  <h1><bdi dir="auto">{speaker(Number(teller))}</bdi></h1>
  <p class="quiet">{#if list}{tr(`${n(list.length)} ${list.length === 1 ? 'story' : 'stories'} from classes`, list.length === 1 ? 'סיפור אחד מתוך שיעור' : `${n(list.length)} סיפורים מתוך שיעורים`)} ·{' '}{/if}<a href={`/speakers/${teller}`}>{tr('All recordings', 'כל ההקלטות')}</a></p>
  {@render by()}
  {#if groups.length === 1}
    {@render rows(groups[0]!.list)}
  {:else}
    {#each groups as g (g.key)}
      <details class="group"><summary><bdi dir="auto">{series(g.se)}</bdi>{#if g.of > 1}{' '}<span class="quiet">{g.part}/{g.of}</span>{/if} <span class="quiet">{n(g.list.length)}</span></summary>{@render rows(g.list)}</details>
    {/each}
  {/if}
{/if}

<style>
  h1 {
    margin: 0 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-xl);
  }
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-l);
  }
  ol,
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    margin: 0;
  }
  .quiet {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .by {
    max-width: 52rem;
    font-size: var(--wa-font-size-s);
  }
  .door {
    max-width: 56rem;
    margin-block: var(--wa-space-m);
    padding: var(--wa-space-s) var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    background: var(--wa-color-surface-raised);
  }
  .door h2,
  .door p {
    margin: 0 0 var(--wa-space-3xs);
  }
  .door abbr {
    padding-inline: 0.3em;
    border: 1px solid currentColor;
    border-radius: 4px;
    font-size: 0.6em;
    text-decoration: none;
    vertical-align: middle;
  }
  .tellers {
    columns: 16rem;
    column-gap: var(--wa-space-l);
  }
  .tellers a {
    display: flex;
    justify-content: space-between;
    gap: var(--wa-space-s);
    padding-block: var(--wa-space-xs);
    border-block-end: 1px solid var(--wa-color-surface-border);
    text-decoration: none;
    break-inside: avoid;
  }
  .told,
  .group {
    max-width: 52rem;
  }
  .told li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  .told li[aria-current] {
    background: var(--wa-color-brand-fill-quiet);
  }
  .go {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr);
    align-items: baseline;
    gap: var(--wa-space-xs);
    min-height: 2.75rem;
    height: auto;
    margin: 0;
    padding: var(--wa-space-xs) 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    white-space: normal;
    cursor: pointer;
  }
  .t {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    color: var(--wa-color-brand-on-quiet);
    font-variant-numeric: tabular-nums;
  }
  .told details {
    display: contents;
  }
  .told summary {
    min-width: 2.75rem;
    min-height: 2.75rem;
    display: grid;
    place-items: center;
    padding: 0;
    cursor: pointer;
    list-style: none;
  }
  .told summary::after {
    content: '▾';
  }
  .told details[open] summary::after {
    content: '▴';
  }
  .told details p {
    grid-column: 1 / -1;
    margin: 0 0 var(--wa-space-2xs);
  }
  .group > summary {
    min-height: 2.75rem;
    padding-block: var(--wa-space-xs);
    cursor: pointer;
  }
</style>
