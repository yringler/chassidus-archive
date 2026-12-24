<!--
  The Voices list for one tree node: one row per teacher (parts, length, language, source, a
  bar for length), Play on the first part, "Queue all" for the teacher's set, and the chosen
  teacher's parts (`?sp=<id>`, `none` for no speaker) grouped by class or series in closed groups;
  over 400 parts or 12 sets, an outline of the node's parts instead (each opens the same teacher there), with
  only the parts in none of them listed. With a teacher chosen the other teachers fold away; with
  more than `top` teachers (12; 4 in the Seforim panel) the rest start folded.
  `?table=1` shows the same numbers as a plain table.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { Route } from '../../lib/router.svelte';
  import { applyPatch, href } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import { player } from '../../lib/player.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount, formatDuration } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import { scaleLinear } from 'd3-scale';
  import { hoursText, subtreeKeys, type TNode } from '../seforim/tree';
  import { LANG, SRC, voicesOf, type Set_, type Voice } from './model';

  let { node, route, top: TOP = 12 }: { node: TNode; route: Route; top?: number } = $props();

  const found = $derived(data.index ? voicesOf(data.index, subtreeKeys(node)) : []);
  /** The Rebbe's own recordings stand above the teachers: not in their order, their count or their bars' scale. */
  const his = $derived(found.filter((v) => data.isRebbe(v.sp)));
  const voices = $derived(found.filter((v) => !data.isRebbe(v.sp)));
  const spKey = (v: Voice) => (v.sp == null ? 'none' : String(v.sp));
  const chosen = $derived(found.find((v) => spKey(v) === route.query.get('sp')));
  const asTable = $derived(route.query.get('table') === '1');
  const bar = $derived(scaleLinear().domain([0, Math.max(1, ...voices.map((v) => v.seconds))]).range([0, 100]));
  const total = $derived(found.reduce((a, v) => a + v.rows.length, 0));
  const named = $derived(voices.filter((v) => v.sp != null).length);

  const name = (v: Voice) => (v.sp == null ? tr('No speaker named', 'ללא שם מגיד שיעור') : nameOf(data.speaker(v.sp)) || `#${v.sp}`);
  const spHref = (v: Voice | null) => href(route.path, applyPatch(new URLSearchParams(route.query), { sp: v ? spKey(v) : null }));
  const list = (xs: readonly string[], m: Record<string, { en: string; he: string }>) => xs.map((x) => pick(m[x])).join(', ');
  const tenths = (s: number) => Math.round(s / 360);
  const FULL = 400;

  /** Over FULL parts: the node's children holding this teacher's parts, and the parts in none. */
  const outline = $derived.by(() => {
    if (!chosen || (chosen.rows.length <= FULL && chosen.sets.length <= 12) || !data.index || !node.children.length) return null;
    const x = data.index;
    const kids = node.children.filter((c) => c.s).map((c) => ({ c, keys: subtreeKeys(c), n: 0 }));
    const rest = new Set(chosen.rows);
    for (const o of chosen.rows)
      for (const k of kids)
        if ((x.f[o] ?? []).some((i) => k.keys.has(i))) {
          k.n++;
          rest.delete(o);
        }
    return { kids: kids.filter((k) => k.n), rest };
  });
  /** The sets to list: every set, or those with a part in none of the outline's entries. */
  const sets = $derived.by(() => {
    if (!chosen) return [];
    const r = outline?.rest;
    const gs = r ? chosen.sets.map((g) => ({ ...g, rows: g.rows.filter((o) => r.has(o)) })).filter((g) => g.rows.length) : chosen.sets;
    const named = gs.filter((g) => setLabel(g) && g.rows.length > 1);
    const single = gs.filter((g) => !named.includes(g)).flatMap((g) => g.rows);
    return [...named.map((g) => ({ label: setLabel(g), rows: g.rows })), ...(single.length ? [{ label: tr('Single recordings', 'הקלטות בודדות'), rows: single }] : [])];
  });
  /** Over 12 sets: the sets by year of the text of their first part (C5 groups), when that splits them. */
  const byYear = $derived.by(() => {
    const x = data.index;
    if (sets.length <= 12 || !x || !data.subjects) return null;
    const m = new Map<string, typeof sets>();
    for (const g of sets) {
      const ys = (x.f[g.rows[0]!] ?? []).map((i) => data.subjects![i]).filter((t) => t?.facet === 'year');
      const k = ys.length ? ys[0]!.slug : '';
      m.set(k, [...(m.get(k) ?? []), g]);
    }
    return m.size > 1 ? [...m].sort((a, b) => (a[0] || '9999').localeCompare(b[0] || '9999')) : null;
  });
  const yearName = (y: string) => (!y ? tr('No year', 'ללא שנה') : ui.lang === 'he' ? labelOf(data.subjectBySid(`year:${y}`)) || y : y);
  const shut = $derived(sets.reduce((a, g) => a + g.rows.length, 0) > 15 && sets.length > 1);
  const childHref = (c: TNode) => href(`/voices/${c.s!.slug}`, new URLSearchParams([['sp', route.query.get('sp') ?? '']]));
  const shown = $derived(chosen ? [chosen] : voices.slice(0, voices.length > TOP + 2 ? TOP : voices.length));
  const folded = $derived(chosen ? voices.filter((v) => v !== chosen) : voices.slice(shown.length));

  function setLabel(g: Set_): string {
    if (g.unit != null) return data.unit(g.unit)?.title ?? '';
    if (g.series != null) {
      const s = data.seriesOf(g.series);
      return s ? s.name || s.label : '';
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
          {#each [...his, ...voices] as v (spKey(v))}
            <tr class:his={data.isRebbe(v.sp)}>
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
    {#if his.length && !(chosen && his.includes(chosen))}
      <ul class="xv-list xv-his" data-testid="voices-rebbe">
        {#each his as v (spKey(v))}{@render teacher(v)}{/each}
      </ul>
    {/if}
    <ul class="xv-list">
      {#each shown as v (spKey(v))}{@render teacher(v)}{/each}
    </ul>
    {#if chosen}
      <div class="xv-parts" data-testid="voice-parts">
        <p class="xv-links">
          {#if chosen.sp != null}<a href={`/speakers/${chosen.sp}`}>{data.isRebbe(chosen.sp) ? tr('All of the Rebbe’s recordings', 'כל ההקלטות של הרבי') : tr('About this teacher', 'על מגיד השיעור')}</a>{/if}
          <a href={spHref(null)}>{tr('All teachers', 'כל מגידי השיעור')}</a>
        </p>
        {#if outline}
          <h2 class="xv-h">{tr('By part', 'לפי חלק')}</h2>
          <ul class="xv-ol">
            {#each outline.kids as k (k.c.key)}<li><a href={childHref(k.c)}><bdi dir="auto">{k.c.s ? labelOf(k.c.s) || k.c.s.slug : ''}</bdi></a> <span class="n">{formatCount(k.n, ui.lang)}</span></li>{/each}
          </ul>
          {#if sets.length}<h2 class="xv-h">{tr('Not in these parts', 'לא בחלקים אלה')}</h2>{/if}
        {/if}
        {#if byYear}
          <div class="xv-gs">
            {#each byYear as [y, gs] (y)}
              <details data-sec id="y-{y || 'none'}">
                <summary><h3>{yearName(y)}</h3> <span class="n">{formatCount(gs.length, ui.lang)} · {formatCount(gs.reduce((a, g) => a + g.rows.length, 0), ui.lang)} {tr('parts', 'חלקים')}</span></summary>
                {@render setList(gs, true)}
              </details>
            {/each}
          </div>
        {:else}
          {@render setList(sets, shut)}
        {/if}
      </div>
    {/if}
    {#if folded.length}
      <details class="xv-more">
        <summary>{chosen ? tr('Other teachers', 'מגידי שיעור אחרים') : tr('More teachers', 'עוד מגידי שיעור')} <span class="n">{formatCount(folded.length, ui.lang)}</span></summary>
        <ul class="xv-list">
          {#each folded as v (spKey(v))}{@render teacher(v)}{/each}
        </ul>
      </details>
    {/if}
  {/if}
</div>

{#snippet setList(gs: typeof sets, closed: boolean)}
  {#if gs.length > 1 && closed}
    <!-- Closed sets side by side, as the years are (.xv-gs); an opened one takes the full width. -->
    <div class="xv-gs xv-sets">{@render sets_(gs, true)}</div>
  {:else}
    {@render sets_(gs, closed)}
  {/if}
{/snippet}

{#snippet sets_(gs: typeof sets, closed: boolean)}
  {#each gs as g, gi (gi)}
    {#if gs.length > 1}
      <details data-sec open={!closed}>
        <summary><h4><bdi dir="auto">{g.label}</bdi></h4> <span class="n">{formatCount(g.rows.length, ui.lang)} {g.rows.length === 1 ? tr('part', 'חלק') : tr('parts', 'חלקים')}</span></summary>
        {#each g.rows as o (o)}<RecordingRow {o} showSpeaker={false} />{/each}
      </details>
    {:else}
      {#each g.rows as o (o)}<RecordingRow {o} showSpeaker={false} />{/each}
    {/if}
  {/each}
{/snippet}

{#snippet teacher(v: Voice)}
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
    {#if !data.isRebbe(v.sp)}<svg class="xv-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
      <rect x={ui.dir === 'rtl' ? 100 - bar(v.seconds) : 0} y="0" width={Math.max(0.5, bar(v.seconds))} height="6" rx="1" />
    </svg>{/if}
  </li>
{/snippet}

<style>
  .xv-his {
    margin-block-end: var(--wa-space-m);
    border-block-end: 3px solid var(--wa-color-surface-border);
  }
  .his :is(th, td) {
    border-block-end-width: 3px;
  }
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
  .xv-parts details,
  .xv-more {
    margin: 0 0 var(--wa-space-2xs);
  }
  .xv-parts summary,
  .xv-more summary {
    padding: var(--wa-space-xs) var(--wa-space-s);
  }
  .xv-gs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    align-items: start;
    gap: var(--wa-space-2xs) var(--wa-space-s);
  }
  .xv-gs details[open] {
    grid-column: 1 / -1;
  }
  /* Sets are named by their title: wider cells than the years'. */
  .xv-sets {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
  }
  .xv-parts summary :is(h3, h4) {
    flex: 1;
    margin: 0;
    font-size: var(--wa-font-size-m);
  }
  .xv-h {
    margin: var(--wa-space-s) 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  .xv-ol {
    margin: 0;
    padding: 0;
    list-style: none;
    columns: 14rem;
  }
  .n {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    white-space: nowrap;
  }
  .xv-links {
    display: flex;
    gap: var(--wa-space-m);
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
