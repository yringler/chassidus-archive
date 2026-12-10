<!--
  The Voices list for one tree node: one row per teacher (parts, length, language, source, a
  bar for length), Play on the first part, "Queue all" for the teacher's set, and the chosen
  teacher's parts (`?sp=<id>`, `none` for no speaker) grouped by class or series.
  `?table=1` shows the same numbers as a plain table.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { Route } from '../../lib/router.svelte';
  import { applyPatch, href } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import { player } from '../../lib/player.svelte';
  import { nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount, formatDuration } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import { scaleLinear } from 'd3-scale';
  import { hoursText, subtreeKeys, type TNode } from '../seforim/tree';
  import { LANG, SRC, voicesOf, type Set_, type Voice } from './model';

  let { node, route }: { node: TNode; route: Route } = $props();

  const voices = $derived(data.index ? voicesOf(data.index, subtreeKeys(node)) : []);
  const spKey = (v: Voice) => (v.sp == null ? 'none' : String(v.sp));
  const chosen = $derived(voices.find((v) => spKey(v) === route.query.get('sp')));
  const asTable = $derived(route.query.get('table') === '1');
  const bar = $derived(scaleLinear().domain([0, Math.max(1, ...voices.map((v) => v.seconds))]).range([0, 100]));
  const total = $derived(voices.reduce((a, v) => a + v.rows.length, 0));
  const named = $derived(voices.filter((v) => v.sp != null).length);

  const name = (v: Voice) => (v.sp == null ? tr('No speaker named', 'ללא שם מגיד שיעור') : nameOf(data.speaker(v.sp)) || `#${v.sp}`);
  const spHref = (v: Voice | null) => href(route.path, applyPatch(new URLSearchParams(route.query), { sp: v ? spKey(v) : null }));
  const list = (xs: readonly string[], m: Record<string, { en: string; he: string }>) => xs.map((x) => pick(m[x])).join(', ');
  const tenths = (s: number) => Math.round(s / 360);

  function setLabel(g: Set_): string {
    if (g.unit != null) return data.unit(g.unit)?.title ?? '';
    if (g.series != null) {
      const s = data.seriesOf(g.series);
      return s ? (s.label_parts.at(-1) ?? s.label) : '';
    }
    return '';
  }
</script>

<div class="xv" data-testid="voices">
  <p class="xv-sum">
    {formatCount(named, ui.lang)}
    {named === 1 ? tr('teacher', 'מגיד שיעור') : tr('teachers', 'מגידי שיעור')} ·
    {formatCount(total, ui.lang)}
    {tr('recordings', 'הקלטות')}
  </p>
  {#if !data.index}
    <p class="xv-sum">{tr('Loading the catalog…', 'טוען את הקטלוג…')}</p>
  {:else if asTable}
    <div class="xv-scroll">
      <table class="xv-table" data-testid="voices-table">
        <thead>
          <tr>
            <th scope="col">{tr('Teacher', 'מגיד שיעור')}</th>
            <th scope="col">{tr('Parts', 'חלקים')}</th>
            <th scope="col">{tr('Hours', 'שעות')}</th>
            <th scope="col">{tr('Language', 'שפה')}</th>
            <th scope="col">{tr('Source', 'מקור')}</th>
          </tr>
        </thead>
        <tbody>
          {#each voices as v (spKey(v))}
            <tr>
              <th scope="row"><a href={spHref(v)}><bdi dir="auto">{name(v)}</bdi></a></th>
              <td>{formatCount(v.rows.length, ui.lang)}</td>
              <td data-seconds={Math.round(v.seconds)}>{hoursText(tenths(v.seconds), ui.lang)}</td>
              <td>{list(v.langs, LANG)}</td>
              <td>{list(v.srcs, SRC)}{#if v.also.length} ({tr('also on ', 'גם ב')}{list(v.also, SRC)}){/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <ul class="xv-list">
      {#each voices as v (spKey(v))}
        {@const sel = chosen === v}
        <li class:sel>
          <button class="xv-play" onclick={() => player.play(v.rows[0]!)} aria-label={`${tr('Play the first part', 'נגן את החלק הראשון')}: ${name(v)}`}>
            <Icon name="play" />
          </button>
          <a class="xv-name" href={spHref(sel ? null : v)} aria-expanded={sel} data-sp={spKey(v)}>
            <bdi dir="auto">{name(v)}</bdi>
          </a>
          <button class="xv-q" onclick={() => player.enqueue(v.rows)} title={tr('Queue all of this teacher’s parts', 'הוסף לתור את כל החלקים של מגיד השיעור')}>
            <Icon name="queue" /><span class="xv-ql">{tr('Queue all', 'הכל לתור')}</span>
          </button>
          <span class="xv-meta">
            {formatCount(v.rows.length, ui.lang)}
            {v.rows.length === 1 ? tr('part', 'חלק') : tr('parts', 'חלקים')} ·
            <span data-seconds={Math.round(v.seconds)}>{formatDuration(v.seconds, ui.lang)}</span>
            {#if v.langs.length}· {list(v.langs, LANG)}{/if}
            · {list(v.srcs, SRC)}
            {#if v.also.length}<span class="xv-also">· {tr('also on ', 'גם ב')}{list(v.also, SRC)}</span>{/if}
          </span>
          <svg class="xv-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
            <rect x={ui.dir === 'rtl' ? 100 - bar(v.seconds) : 0} y="0" width={Math.max(0.5, bar(v.seconds))} height="6" rx="1" />
          </svg>
        </li>
        {#if sel}
          <li class="xv-parts" data-testid="voice-parts">
            <p class="xv-links">
              {#if v.sp != null}<a href={`/speakers/${v.sp}`}>{tr('About this teacher', 'על מגיד השיעור')}</a>{/if}
            </p>
            {#each v.sets as g, gi (gi)}
              {@const label = setLabel(g)}
              {#if label && g.rows.length > 1}<h4><bdi dir="auto">{label}</bdi></h4>{/if}
              {#each g.rows as o (o)}<RecordingRow {o} showSpeaker={false} />{/each}
            {/each}
          </li>
        {/if}
      {/each}
    </ul>
  {/if}
</div>

<style>
  .xv-sum {
    margin: 0 0 var(--wa-space-s);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .xv-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .xv-list > li {
    margin: 0;
  }
  .xv-list > li:not(.xv-parts) {
    display: grid;
    grid-template-columns: auto 1fr auto;
    grid-template-areas: 'play name q' 'play meta q' 'play bar q';
    align-items: center;
    column-gap: var(--wa-space-s);
    padding: var(--wa-space-xs) var(--wa-space-s);
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .xv-list > li.sel {
    background: color-mix(in oklab, var(--wa-color-pink-60) 14%, transparent);
  }
  .xv-play,
  .xv-q {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    min-width: 2.25rem;
    height: 2.25rem;
    padding: 0 var(--wa-space-xs);
    justify-content: center;
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    color: var(--wa-color-text-normal);
    background: transparent;
    cursor: pointer;
  }
  .xv-play {
    grid-area: play;
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  .xv-q {
    grid-area: q;
  }
  .xv-q:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .xv-name {
    grid-area: name;
    font-weight: var(--wa-font-weight-semibold);
  }
  .xv-meta {
    grid-area: meta;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .xv-also {
    color: var(--wa-color-success-on-quiet);
  }
  .xv-bar {
    grid-area: bar;
    width: 100%;
    height: 6px;
    fill: var(--wa-color-brand-60);
  }
  .xv-parts {
    padding: var(--wa-space-xs) 0 var(--wa-space-m);
    padding-inline-start: var(--wa-space-l);
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .xv-parts h4 {
    margin: var(--wa-space-s) 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-s);
  }
  .xv-links {
    margin: 0;
    font-size: var(--wa-font-size-s);
  }
  .xv-scroll {
    overflow-x: auto;
  }
  .xv-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--wa-font-size-s);
  }
  .xv-table :is(th, td) {
    padding: var(--wa-space-2xs) var(--wa-space-xs);
    text-align: start;
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .xv-table td:nth-child(2),
  .xv-table td:nth-child(3) {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 40rem) {
    .xv-ql {
      display: none;
    }
    .xv-list > li:not(.xv-parts) {
      padding-inline: 0;
    }
    .xv-parts {
      padding-inline-start: 0;
    }
  }
</style>
