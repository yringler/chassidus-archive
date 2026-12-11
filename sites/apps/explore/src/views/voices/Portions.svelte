<!--
  The daily Tanya (Tanya Yomi) portions inside one chapter, under its Voices panel
  (data-layer.md, "Tanya Yomi portions"): `calendar/tanya-yomi.json` `by_sid[sid]` → portions.
  Each portion is a part of the chapter (a subset), filed under the day's learning, and is not in
  the chapter's counts above (daily rows carry no `section`). Grouped by `cycle` (regular year,
  then leap year) in closed sections with their counts; inside, in schedule order (`ord`). Each
  portion (id `ty-<tyid>`) names its day(s) from `cal` (linked to /day/<slug>), its `part` of this
  chapter, the other chapter it spans if any, and its recordings `r`, with Play all.
  Reads only fields: `tyid`, `cycle`, `ord`, `cal`, `chapters`, `r`; `unit` shown as is.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { Ordinal, Sid, TanyaYomiPortion } from '@tlt/data/types';
  import { data } from '../../lib/data.svelte';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import { player } from '../../lib/player.svelte';
  import { byCycle, chapterName, CYCLE, partPrefix } from '../../lib/tanya';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';

  let { sid }: { sid: Sid } = $props();

  /** Only a chapter under the Tanya (`work:tanya` among its parents) can have portions: other
   *  works' sections never load `calendar/tanya-yomi.json`. */
  const inTanya = $derived.by(() => {
    let s = data.subjectBySid(sid);
    for (let k = 0; s && k < 6; k++) {
      if (s.sid === 'work:tanya') return true;
      s = data.subject(s.parent);
    }
    return false;
  });
  $effect(() => {
    if (inTanya) void data.load('tanyaYomi').catch(() => {});
  });

  const groups = $derived(byCycle(data.portionsOf(sid)));
  /** A `#ty-<tyid>` link (from the archive or the landing page) opens that portion's cycle. */
  const target = typeof location === 'undefined' ? NaN : Number(/^#ty-(\d+)$/.exec(location.hash)?.[1]);
  $effect(() => {
    if (!groups.length || Number.isNaN(target)) return;
    queueMicrotask(() => document.getElementById(`ty-${target}`)?.scrollIntoView({ block: 'start' }));
  });
  const fmt = (n: number) => formatCount(n, ui.lang);
  const others = (p: TanyaYomiPortion) => p.chapters.filter((c) => c.sid !== sid);
  const mine = (p: TanyaYomiPortion) => p.chapters.find((c) => c.sid === sid);
  function playAll(r: readonly Ordinal[]) {
    if (!r.length) return;
    player.play(r[0]!);
    if (r.length > 1) player.enqueue(r.slice(1), 'next');
  }
</script>

{#if groups.length}
  <section class="xty" aria-labelledby="xty-h" data-testid="tanya-portions">
    <h3 id="xty-h">{tr('Daily Tanya portions in this chapter', 'התניא היומי בפרק זה')}</h3>
    <p class="xty-q">
      {tr(
        "Each is a part of this chapter, learned on one day of the Tanya Yomi cycle. They are filed under the day's learning and not counted above.",
        'כל אחד הוא חלק מהפרק, הנלמד ביום אחד במחזור התניא היומי. הם שייכים ללימוד היומי ואינם נספרים למעלה.',
      )}
    </p>
    {#each groups as g (g.cycle)}
      <details class="xty-cycle" data-cycle={g.cycle} open={g.portions.some((p) => p.tyid === target)}>
        <summary>
          <strong>{tr(CYCLE[g.cycle].en, CYCLE[g.cycle].he)}</strong>
          <span class="xty-q">{fmt(g.portions.length)} {tr('portions', 'קטעים')} · {fmt(g.rows)} {tr('recordings', 'הקלטות')}</span>
        </summary>
        <ol class="xty-list">
          {#each g.portions as p (p.tyid)}
            {@const me = mine(p)}
            <li id="ty-{p.tyid}" data-tyid={p.tyid}>
              <div class="xty-head">
                <span class="xty-days">
                  {#each p.cal as c, k (c)}
                    {@const ds = data.subjectBySid(c)}
                    {#if k}<span aria-hidden="true">+</span>{/if}
                    {#if ds}<a href="/day/{ds.slug}"><bdi>{labelOf(ds)}</bdi></a>{:else}<span>{c}</span>{/if}
                  {/each}
                </span>
                {#if me}<span class="xty-part" data-part={me.part}>{partPrefix(me.part, ui.lang)} {tr('this chapter', 'פרק זה')}</span>{/if}
                {#each others(p) as o, k (k)}
                  {@const os = o.sid ? data.subjectBySid(o.sid) : undefined}
                  <span class="xty-q">
                    {tr('and', 'ו')}{ui.lang === 'he' ? '' : ' '}{partPrefix(o.part, ui.lang)}
                    {#if os}<a href="/voices/{os.slug}"><bdi>{chapterName(os, data.subject(os.parent), ui.lang)}</bdi></a>{:else}<bdi dir="auto">{o.unit}</bdi>{/if}
                  </span>
                {/each}
                {#if p.r.length}
                  <button class="xty-play" onclick={() => playAll(p.r)}><Icon name="play" />{tr('Play all', 'נגן הכול')} <span class="xty-q">{fmt(p.r.length)}</span></button>
                {/if}
              </div>
              {#each p.r as o (o)}<RecordingRow {o} />{/each}
            </li>
          {/each}
        </ol>
      </details>
    {/each}
  </section>
{/if}

<style>
  .xty {
    margin-block-start: var(--wa-space-l);
    padding-block-start: var(--wa-space-s);
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  .xty h3 {
    margin: 0 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  .xty-q {
    margin: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .xty-cycle {
    margin-block-start: var(--wa-space-xs);
  }
  .xty-cycle summary {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--wa-space-s);
    cursor: pointer;
  }
  .xty-list {
    margin: var(--wa-space-xs) 0 0;
    padding: 0;
    list-style: none;
  }
  .xty-list > li {
    padding-block: var(--wa-space-xs);
    border-block-end: 1px solid var(--wa-color-surface-border);
    scroll-margin-block-start: 5rem;
  }
  .xty-list > li:target {
    background: var(--wa-color-brand-fill-quiet);
  }
  .xty-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    font-size: var(--wa-font-size-s);
  }
  .xty-days {
    display: inline-flex;
    gap: 0.3rem;
    font-weight: 600;
  }
  .xty-part {
    padding: 0 0.5rem;
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border-radius: var(--wa-border-radius-pill);
  }
  .xty-play {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    margin-inline-start: auto;
    padding: var(--wa-space-3xs, 0.1rem) var(--wa-space-s);
    color: var(--wa-color-text-normal);
    font: inherit;
    background: var(--wa-color-neutral-fill-quiet);
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    cursor: pointer;
  }
</style>
