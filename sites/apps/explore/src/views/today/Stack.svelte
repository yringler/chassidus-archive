<!--
  One stack of the Today view: a card with a heading, Play / Queue all, the first rows and
  "Show more". The rows come from the engine (canonical recordings, copies folded). With
  `role` set, the rows are split by their role for `roleSid`, "about this day" or "said on this
  day", from `calendar/counts.json` `roles` (older builds: each row's detail, fetched on demand).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Ordinal, Sid } from '@tlt/data/types';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import type { Filter, FacetGroup, FacetValue } from '../../lib/engine-protocol';
  import { player } from '../../lib/player.svelte';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';

  type Role = 'about' | 'said';
  let {
    filter,
    step = 5,
    role = null,
    roleSid = null,
    counts = [],
    oncounts,
    head,
    controls,
    empty,
    id,
    tone = 'brand',
  }: {
    filter: Filter | null;
    step?: number;
    role?: Role | null;
    roleSid?: Sid | null;
    counts?: FacetGroup[];
    oncounts?: (c: Partial<Record<FacetGroup, [FacetValue, number][]>>, total: number) => void;
    head: Snippet<[number | null]>;
    controls?: Snippet;
    empty?: Snippet;
    id: string;
    tone?: 'brand' | 'warning' | 'about' | 'said';
  } = $props();

  let shown = $state(0);
  let total = $state<number | null>(null);
  let rows = $state<Ordinal[]>([]);
  let busy = $state(false);
  let queued = $state(false);
  /** The full ordinal list of a role split, kept while the filter stays the same. */
  let split: { key: string; list: Ordinal[] } | null = null;

  const key = $derived(JSON.stringify([filter, role, roleSid]));
  // A new filter starts again at the first page.
  $effect(() => {
    void key;
    shown = step;
    queued = false;
  });

  $effect(() => {
    const f = filter;
    const n = shown;
    const k = key;
    if (!f || !n) return;
    let stale = false;
    busy = true;
    const done = (t: number, r: Ordinal[]) => {
      if (stale) return;
      total = t;
      rows = r;
      busy = false;
    };
    if (!role || !roleSid) {
      engine
        .query({ filter: f, limit: n, counts: counts.length ? counts : [] })
        .then((r) => {
          if (stale) return;
          done(r.total, r.rows);
          if (counts.length) oncounts?.(r.counts, r.total);
        })
        .catch(() => done(0, []));
    } else if (split?.key === k) {
      done(split.list.length, split.list.slice(0, n));
    } else {
      rows = [];
      total = null;
      const want = role === 'about' ? ['occasion', 'both'] : ['delivered', 'both'];
      const rr = data.counts?.roles?.[roleSid];
      const finish = (list: Ordinal[]) => {
        split = { key: k, list };
        done(list.length, list.slice(0, n));
      };
      if (rr) {
        // counts.json lists the sid's `delivered` and `both` rows: no detail chunk is fetched.
        const del = new Set(rr.delivered);
        const both = new Set(rr.both);
        engine
          .select({ filter: f })
          .then((all) => finish(Array.from(all).filter((o) => (role === 'about' ? !del.has(o) : del.has(o) || both.has(o)))))
          .catch(() => done(0, []));
      } else {
        // Older builds: each row's role from its detail (one 500-row chunk at a time).
        engine
          .select({ filter: f })
          .then((all) => Promise.all(Array.from(all, (o) => data.detail(o))))
          .then((ds) => finish(ds.filter((d) => d && want.includes(d.cal_role[roleSid] ?? '')).map((d) => d!.o)))
          .catch(() => done(0, []));
      }
    }
    return () => (stale = true);
  });

  async function all(): Promise<Ordinal[]> {
    if (!filter) return [];
    if (role && split?.key === key) return split.list.slice(0, 200);
    const r = await engine.query({ filter, limit: 200 });
    return r.rows;
  }
  async function playAll() {
    const list = await all();
    if (!list.length) return;
    player.play(list[0]!);
    if (list.length > 1) player.enqueue(list.slice(1), 'next');
  }
  async function queueAll() {
    const list = await all();
    if (list.length) player.enqueue(list, 'end');
    queued = true;
  }
</script>

<section class="td-stack" data-tone={tone} aria-labelledby="{id}-h" data-testid={id} aria-busy={busy}>
  <header>
    <div class="td-head" id="{id}-h">{@render head(total)}</div>
    {#if rows.length}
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
  {#if rows.length}
    <div class="td-rows">
      {#each rows as o (o)}<RecordingRow {o} />{/each}
    </div>
    {#if total !== null && total > rows.length}
      <button class="td-more" onclick={() => (shown += step * 2)}>
        {tr('Show more', 'הצג עוד')} <span class="td-q">({formatCount(total - rows.length, ui.lang)})</span>
        <Icon name="chevronDown" />
      </button>
    {/if}
  {:else if busy || total === null}
    <div class="td-skel" aria-hidden="true"><i></i><i></i><i></i></div>
    {#if role && busy}<p class="td-q">{tr('Sorting by role…', 'ממיין לפי סוג…')}</p>{/if}
  {:else}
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
  }
  .td-more {
    align-self: center;
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    padding: var(--wa-space-2xs) var(--wa-space-m);
    color: var(--wa-color-text-link);
    font: inherit;
    background: transparent;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    cursor: pointer;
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
