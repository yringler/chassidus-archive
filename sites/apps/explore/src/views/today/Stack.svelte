<!--
  One stack of the Today view: a card with a heading, Play / Queue all and the rows. The rows
  come from the engine (canonical recordings, copies folded). With `role` set, the rows are split
  by their role for `roleSid`, "about this day" or "said on this day", from `calendar/counts.json`
  `roles` (older builds: each row's detail, fetched on demand).

  At most FULL (400) rows are listed, all of them, in a scrolling box; above that the stack is an
  outline by speaker (or language, when the filter already holds a speaker) whose entries open the
  same rows narrowed to that value: in Browse, or through `narrow` (the day stack's own speaker
  and language filters, which also keep the role split). Each count is what its link shows; rows
  with no value for the level are listed under the outline (AGENTS.md "Pagination and counts").

  With `ordinals` set the rows are exactly those (a data field's list, such as a Tanya Yomi
  portion's `r`), in that order; `filter` and `role` are then not used to select them.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Ordinal, Sid } from '@tlt/data/types';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import type { Filter, FacetGroup, FacetValue } from '../../lib/engine-protocol';
  import { player } from '../../lib/player.svelte';
  import { nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { browseHref, slugMap } from '../../lib/browse';
  import { formatCount } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';

  /** Rows listed in full; above this the stack is an outline. */
  const FULL = 400;
  type Role = 'about' | 'said';
  type Level = 'sp' | 'l';
  let {
    filter,
    ordinals = null,
    role = null,
    roleSid = null,
    counts = [],
    oncounts,
    narrow,
    head,
    controls,
    empty,
    id,
    tone = 'brand',
  }: {
    filter: Filter | null;
    /** The rows themselves, bypassing the engine (no outline: callers pass short lists). */
    ordinals?: readonly Ordinal[] | null;
    role?: Role | null;
    roleSid?: Sid | null;
    counts?: FacetGroup[];
    oncounts?: (c: Partial<Record<FacetGroup, [FacetValue, number][]>>, total: number) => void;
    /** The link for an outline entry; default: Browse with the filter narrowed to it. */
    narrow?: (level: Level, v: FacetValue) => string;
    head: Snippet<[number | null]>;
    controls?: Snippet;
    empty?: Snippet;
    id: string;
    tone?: 'brand' | 'warning' | 'about' | 'said';
  } = $props();

  let list = $state<Ordinal[] | null>(null);
  let busy = $state(false);
  let queued = $state(false);

  const key = $derived(JSON.stringify([filter, ordinals, role, roleSid]));
  $effect(() => {
    void key;
    queued = false;
  });

  $effect(() => {
    if (ordinals) {
      list = [...ordinals];
      busy = false;
      return;
    }
    const f = filter;
    if (!f) {
      list = null;
      return;
    }
    let stale = false;
    busy = true;
    list = null;
    const done = (l: Ordinal[]) => {
      if (stale) return;
      list = l;
      busy = false;
    };
    if (counts.length)
      engine
        .query({ filter: f, limit: 0, counts })
        .then((r) => !stale && oncounts?.(r.counts, r.total))
        .catch(() => {});
    const all = engine.select({ filter: f });
    if (!role || !roleSid) {
      all.then((a) => done(Array.from(a))).catch(() => done([]));
    } else {
      const want = role === 'about' ? ['occasion', 'both'] : ['delivered', 'both'];
      const rr = data.counts?.roles?.[roleSid];
      if (rr) {
        // counts.json lists the sid's `delivered` and `both` rows: no detail chunk is fetched.
        const del = new Set(rr.delivered);
        const both = new Set(rr.both);
        all.then((a) => done(Array.from(a).filter((o) => (role === 'about' ? !del.has(o) : del.has(o) || both.has(o))))).catch(() => done([]));
      } else {
        // Older builds: each row's role from its detail (one 500-row chunk at a time).
        all
          .then((a) => Promise.all(Array.from(a, (o) => data.detail(o))))
          .then((ds) => done(ds.filter((d) => d && want.includes(d.cal_role[roleSid] ?? '')).map((d) => d!.o)))
          .catch(() => done([]));
      }
    }
    return () => (stale = true);
  });

  const total = $derived(list ? list.length : null);

  /** Above FULL: the first level (speaker, then language) the filter does not fix that splits the rows. */
  const outline = $derived.by((): { level: Level; entries: [FacetValue, number][]; rest: Ordinal[] } | null => {
    const x = data.index;
    if (!list || list.length <= FULL || !x || !filter) return null;
    for (const level of ['sp', 'l'] as const) {
      if (filter[level]?.length) continue;
      const col = level === 'sp' ? x.sp : x.l;
      const m = new Map<FacetValue, number>();
      const rest: Ordinal[] = [];
      for (const o of list) {
        const v = col[o];
        if (v == null) rest.push(o);
        else m.set(v, (m.get(v) ?? 0) + 1);
      }
      if (m.size < 2) continue;
      return { level, entries: [...m].sort((a, b) => (level === 'sp' ? data.rebbeFirst(Number(a[0]), Number(b[0])) : 0) || b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))), rest };
    }
    return null;
  });
  const rows = $derived(outline ? outline.rest : (list ?? []));

  const LANGS: Record<string, [string, string]> = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'יידיש'], en: ['English', 'אנגלית'] };
  const entryLabel = (level: Level, v: FacetValue) =>
    level === 'sp' ? nameOf(data.speaker(Number(v))) || `#${v}` : LANGS[String(v)] ? pick({ en: LANGS[String(v)]![0], he: LANGS[String(v)]![1] }) : String(v);
  const entryHref = (level: Level, v: FacetValue) =>
    narrow ? narrow(level, v) : browseHref({ filter: { ...filter, [level]: [v] } }, data.subjects ? slugMap(data.subjects) : null);

  async function playAll() {
    if (!list?.length) return;
    player.play(list[0]!);
    if (list.length > 1) player.enqueue(list.slice(1), 'next');
  }
  async function queueAll() {
    if (list?.length) player.enqueue(list, 'end');
    queued = true;
  }
</script>

<section class="td-stack" data-tone={tone} aria-labelledby="{id}-h" data-testid={id} aria-busy={busy}>
  <header>
    <div class="td-head" id="{id}-h">{@render head(total)}</div>
    {#if list?.length}
      <div class="td-acts">
        <button class="td-btn td-primary" onclick={playAll}>
          <Icon name="play" />{tr('Play', 'נגן')}
        </button>
        <button class="td-btn" onclick={queueAll} disabled={queued} aria-label={tr('Queue all', 'הוסף הכול לתור')}>
          <Icon name={queued ? 'check' : 'queue'} />{queued ? tr('Queued', 'בתור') : tr('Queue all', 'הכול לתור')}
        </button>
      </div>
    {/if}
  </header>
  {@render controls?.()}
  {#if outline}
    <div class="td-outline" data-testid="{id}-outline">
      <p class="td-q">
        {outline.level === 'sp' ? tr('By speaker; each count is what its link shows.', 'לפי מגיד שיעור; כל מספר הוא מה שהקישור מציג.') : tr('By language; each count is what its link shows.', 'לפי שפה; כל מספר הוא מה שהקישור מציג.')}
      </p>
      <ul>
        {#each outline.entries as [v, n] (v)}
          <li><a href={entryHref(outline.level, v)}><bdi>{entryLabel(outline.level, v)}</bdi></a> <span class="td-q">{formatCount(n, ui.lang)}</span></li>
        {/each}
      </ul>
      {#if rows.length}
        <p class="td-q">{outline.level === 'sp' ? tr('Speaker not listed', 'מגיד השיעור לא צוין') : tr('Language not listed', 'השפה לא צוינה')} ({formatCount(rows.length, ui.lang)})</p>
      {/if}
    </div>
  {/if}
  {#if rows.length}
    <div class="td-rows">
      {#each rows as o (o)}<RecordingRow {o} />{/each}
    </div>
  {:else if busy || list === null}
    <div class="td-skel" aria-hidden="true"><i></i><i></i><i></i></div>
    {#if role && busy}<p class="td-q">{tr('Sorting by role…', 'ממיין לפי סוג…')}</p>{/if}
  {:else if !outline}
    {#if empty}{@render empty()}{:else}<p class="td-q">{tr('No recordings.', 'אין הקלטות.')}</p>{/if}
  {/if}
</section>

<style>
  .td-stack {
    --td-accent: var(--wa-color-brand-fill-loud);
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
    min-width: 0;
    padding: var(--wa-space-m);
    background: color-mix(in oklab, var(--wa-color-surface-raised) 82%, transparent);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    overflow: hidden;
  }
  .td-stack::before {
    content: '';
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    height: 3px;
    background: var(--td-accent);
  }
  [data-tone='warning'] {
    --td-accent: var(--wa-color-warning-fill-loud);
  }
  [data-tone='about'] {
    --td-accent: var(--td-c-about);
  }
  [data-tone='said'] {
    --td-accent: var(--td-c-said);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--wa-space-s);
  }
  .td-head {
    flex: 1 1 12rem;
    min-width: 0;
  }
  .td-acts {
    display: flex;
    gap: var(--wa-space-xs);
  }
  .td-btn {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    padding: var(--wa-space-2xs) var(--wa-space-s);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    background: var(--wa-color-neutral-fill-quiet);
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    cursor: pointer;
  }
  .td-btn:hover:not(:disabled) {
    background: var(--wa-color-neutral-fill-normal);
  }
  .td-btn:disabled {
    opacity: 0.7;
  }
  .td-primary {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  .td-primary:hover:not(:disabled) {
    background: var(--wa-color-brand-fill-loud);
    filter: brightness(1.1);
  }
  .td-rows {
    display: flex;
    flex-direction: column;
    margin-inline: calc(-1 * var(--wa-space-s));
    max-height: 22rem;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .td-outline ul {
    list-style: none;
    margin: var(--wa-space-2xs) 0 0;
    padding: 0;
    max-height: 16rem;
    overflow-y: auto;
    columns: 12rem auto;
    column-gap: var(--wa-space-m);
  }
  .td-outline li {
    break-inside: avoid;
    font-size: var(--wa-font-size-s);
    padding: 0.1em 0;
  }
  .td-q {
    margin: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .td-skel {
    display: grid;
    gap: var(--wa-space-xs);
  }
  .td-skel i {
    height: 2.4rem;
    background: linear-gradient(90deg, var(--wa-color-neutral-fill-quiet), transparent);
    border-radius: var(--wa-border-radius-m);
    opacity: 0.5;
  }
</style>
