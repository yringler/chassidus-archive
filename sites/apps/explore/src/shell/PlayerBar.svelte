<!--
  The persistent player bar (concept-interactive.md, Queue and Continue): the same layout and
  classes as the archive's <tlt-player> (`.tlt-p…` from @tlt/ui's shared CSS), driven by the
  explorer's player store, with previous/next over the queue and a queue button.
-->
<script lang="ts">
  import { player } from '../lib/player.svelte';
  import { queue } from '../lib/queue.svelte';
  import { tr, ui } from '../lib/i18n.svelte';
  import { formatTime } from '../lib/format';
  import { recordingPage } from '../lib/config';
  import { onScrub } from '@tlt/ui/scrub';
  import Icon from '../lib/Icon.svelte';
  import { data } from '../lib/data.svelte';
  import PlayerNotes from './PlayerNotes.svelte';
  import { chapterAt, chaptersOf, pieceStart } from '../lib/chapters';

  let { onqueue }: { onqueue: () => void } = $props();

  const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const playing = $derived(player.state === 'playing' || player.state === 'loading');
  /** Where the seek bar is held, until it is let go. */
  let held = $state<number | null>(null);
  const shown = $derived(held ?? Math.max(0, player.time - player.span.s));
  const length = $derived(player.span.e - player.span.s);
  const fill = $derived(length ? (100 * shown) / length : 0);
  const show = $derived(player.now !== null || queue.items.length > 0);
  const title = $derived(player.now?.title ?? queue.current?.title ?? '');

  // The bar's height as `--xp-player-h` on :root (0 when hidden), so floating controls clear it.
  let bar = $state<HTMLElement | null>(null);
  /** The same without the bar's own padding: what ends above the player ends here. */
  let top = $state(0);
  let noted = $state(false);
  $effect(() => {
    const root = document.documentElement.style;
    const el = bar;
    if (!el || !show) {
      root.setProperty('--xp-player-h', '0px');
      top = 0;
      return;
    }
    const ro = new ResizeObserver(() => {
      root.setProperty('--xp-player-h', `${el.offsetHeight}px`);
      top = el.offsetHeight - (el.firstElementChild as HTMLElement).offsetTop;
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.setProperty('--xp-player-h', '0px');
    };
  });

  // Chapters (zichronos installments) of the loaded recording, and the chapter at the playhead.
  const chapters = $derived(chaptersOf(player.now?.detail));
  const at = $derived(chapterAt(chapters, player.time));
  // A zichronos piece: where it starts inside its full recording (index `pc`, `zichronos.piece_of`).
  const inFull = $derived.by(() => {
    const p = pieceStart(player.now?.detail);
    const o = p ? data.ordinalOf(p.id) : undefined;
    return p && o !== undefined ? { o, at: p.at, title: data.row(o)?.title ?? '' } : null;
  });
  let chOpen = $state(false);

  function scrub(el: HTMLInputElement) {
    onScrub(
      el,
      (s) => (held = s),
      (s) => {
        held = null;
        player.seek(player.span.s + s);
      },
    );
  }
</script>

<!--
  The bar is always in the document and slides in when something is playing or queued. A
  fixed element inserted on Play is not painted by WebKit (iOS Safari) until the page scrolls,
  so the bar keeps its own layer from the first paint and only its transform changes.
-->
<div class="xp-bar" class:shown={show} class:noted data-state={player.state} bind:this={bar} aria-hidden={!show} inert={!show}>
    <div class="tlt-p" role="group" aria-label={tr('Player', 'נגן')}>
      <PlayerNotes bottom={top} bind:shown={noted} />
      <button class="tlt-p-prev" onclick={() => player.prev()} aria-label={tr('Previous', 'הקודם')} disabled={!queue.hasPrev && !player.now}>
        <Icon name="previous" />
      </button>
      <button class="tlt-p-play" data-testid="bar-play" onclick={() => player.toggle()} aria-label={playing ? tr('Pause', 'השהה') : tr('Play', 'נגן')}>
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <button class="tlt-p-next" onclick={() => player.next()} aria-label={tr('Next', 'הבא')}>
        <Icon name="next" />
      </button>
      <button class="tlt-p-skip" onclick={() => player.back()} aria-label={tr('Back 15 seconds', '15 שניות אחורה')}>
        <Icon name="back" /><span>15</span>
      </button>
      <button class="tlt-p-skip tlt-p-fwd" onclick={() => player.forward()} aria-label={tr('Forward 30 seconds', '30 שניות קדימה')}>
        <Icon name="back" /><span>30</span>
      </button>
      <div class="tlt-p-main">
        <span class="tlt-p-title" dir="auto" data-testid="bar-title">{title}</span>
        <input
          type="range"
          class="tlt-p-seek"
          min="0"
          max={Math.max(1, Math.floor(length))}
          step="1"
          value={Math.floor(shown)}
          use:scrub
          aria-label={tr('Position', 'מיקום')}
          aria-valuetext={formatTime(shown)}
          style:--tlt-p-fill="{fill}%"
        />
        <span class="tlt-p-time" dir="ltr" data-testid="bar-time">{formatTime(shown)} / {formatTime(length)}</span>
      </div>
      <select
        class="tlt-p-speed"
        aria-label={tr('Speed', 'מהירות')}
        value={String(player.speed)}
        onchange={(e) => player.setSpeed(Number((e.currentTarget as HTMLSelectElement).value))}
      >
        {#each SPEEDS as s (s)}<option value={String(s)}>{s}×</option>{/each}
      </select>
      <!-- Inside the family app only: download for offline listening (the element hides itself elsewhere). -->
      <tlt-download class="tlt-p-dl" core={player.core}></tlt-download>
      <!-- Phones: the bar is one row; this toggle (shared CSS) shows the skip, part and speed controls. -->
      <input type="checkbox" class="tlt-p-x" aria-label={tr('More controls', 'עוד פקדים')} data-testid="bar-more" />
      <button class="xp-bar-queue" onclick={onqueue} aria-label={tr('Queue', 'תור')} data-testid="bar-queue">
        <Icon name="queue" /><span class="xp-count">{queue.items.length}</span>
      </button>
      <p class="tlt-p-msg" role="status" data-k={player.state === 'error' ? 'e' : ''}>
        {#if player.parts && player.state !== 'error'}
          <bdi>{player.parts.title}</bdi>{#if player.parts.parts.length > 1}{' · '}{tr(`part ${player.parts.at + 1} of ${player.parts.parts.length}`, `קטע ${player.parts.at + 1} מתוך ${player.parts.parts.length}`)}{/if}
        {:else if player.complete}
          {tr('The series is complete.', 'הסדרה הושלמה.')}
        {:else if player.state === 'error'}
          {tr('This recording cannot be played here.', 'לא ניתן לנגן הקלטה זו כאן.')}
          {#if player.failLink}<a href={player.failLink} rel="external noopener">{tr('Listen on the source site', 'האזן באתר המקור')}</a>{/if}
          {#if player.now}<a href={recordingPage(player.now.id)}>{tr('Open page', 'פתח דף')}</a>{/if}
        {:else if player.reason}
          {player.reason === 'class'
            ? tr('Next part of the class', 'החלק הבא של השיעור')
            : player.reason === 'series'
              ? tr('Next in the series', 'הבא בסדרה')
              : tr('Next section, same teacher', 'הפרק הבא, אותו מגיד שיעור')}
        {/if}
      </p>
      {#if chapters.length && !player.parts}
        <details class="xp-ch" bind:open={chOpen} data-testid="bar-chapters">
          <summary>
            <span>{tr('Chapter', 'פרק')} {Math.max(1, at + 1)}/{chapters.length}</span>
            {#if at >= 0}<bdi dir="auto" class="xp-ch-t">{chapters[at]!.title}</bdi>{/if}
          </summary>
          <ol>
            {#each chapters as c, k (c.i)}
              <li aria-current={k === at ? 'true' : undefined}>
                <button onclick={() => player.seek(c.at_sec)} data-at={c.at_sec}>
                  <span class="xp-ch-n" dir="ltr">{formatTime(c.at_sec)}</span><bdi dir="auto">{c.title}</bdi>
                </button>
              </li>
            {/each}
          </ol>
        </details>
      {/if}
      {#if inFull && !player.parts}
        <p class="xp-ch" data-testid="bar-infull">
          {tr('Also inside a longer recording', 'גם בתוך הקלטה ארוכה יותר')}:
          <button class="xp-ch-go" onclick={() => player.from(inFull.o, inFull.at)}><bdi dir="auto">{inFull.title}</bdi>{' · '}{tr('play from', 'נגן מ־')}{' '}<span dir="ltr">{formatTime(inFull.at)}</span></button>
        </p>
      {/if}
    </div>
  </div>

<style>
  .xp-bar {
    --tlt-p-dir: right;
    position: fixed;
    inset-inline: 0;
    inset-block-end: 0;
    z-index: 20;
    padding: var(--wa-space-xs) var(--wa-space-s) max(var(--wa-space-xs), env(safe-area-inset-bottom));
    pointer-events: none;
    visibility: hidden;
    transform: translateY(calc(100% + 1rem));
    will-change: transform;
    transition:
      transform 200ms cubic-bezier(0.2, 0.7, 0.3, 1),
      visibility 0s linear 200ms;
  }
  .xp-bar.shown {
    visibility: visible;
    transform: none;
    transition:
      transform 200ms cubic-bezier(0.2, 0.7, 0.3, 1),
      visibility 0s;
  }
  @media (prefers-reduced-motion: reduce) {
    .xp-bar,
    .xp-bar.shown {
      transition: none;
    }
  }
  .xp-bar .tlt-p {
    max-width: 72rem;
    margin-inline: auto;
    pointer-events: auto;
  }
  .xp-bar:dir(rtl) {
    --tlt-p-dir: left;
  }
  .xp-bar :global(.tlt-p svg) {
    fill: none;
  }
  .xp-bar :global(.tlt-p-skip .xp-icon svg) {
    width: 1.75rem;
    height: 1.75rem;
  }
  /* The title has its own direction (the ellipsis falls at its end) and aligns with the interface. */
  .xp-bar .tlt-p-title {
    text-align: match-parent;
  }
  /* The shared CSS mirrors the archive's one arrow for "next"; here "next" has an icon of its own. */
  .xp-bar :global(.tlt-p-next svg) {
    scale: none;
  }
  .xp-bar button:disabled {
    opacity: 0.4;
  }
  .xp-bar .xp-bar-queue {
    position: relative;
  }
  .xp-count {
    position: absolute;
    inset-block-start: -0.1rem;
    inset-inline-end: -0.1rem;
    min-width: 1.1rem;
    padding: 0 0.2rem;
    font-size: 0.7rem;
    line-height: 1.1rem;
    color: var(--wa-color-warning-on-loud);
    background: var(--wa-color-warning-fill-loud);
    border-radius: var(--wa-border-radius-pill);
  }
  @media (max-width: 30rem) {
    .xp-bar .xp-bar-queue {
      order: -1;
    }
  }
  .xp-ch {
    flex: 1 0 100%;
    margin: 0;
    min-width: 0;
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }
  details.xp-ch {
    padding: 0;
    border: 0;
    background: none;
  }
  .xp-ch summary {
    display: flex;
    justify-content: start;
    gap: var(--wa-space-xs);
    align-items: center;
    padding: 0;
    cursor: pointer;
    white-space: nowrap;
  }
  /* With a line on top, or a list open, the bar is a panel, not a pill. */
  .xp-bar.noted .tlt-p {
    padding-block-start: 0;
  }
  .xp-bar.noted .tlt-p,
  .xp-bar:has(details.xp-ch[open]) .tlt-p {
    border-radius: var(--wa-border-radius-l);
  }
  .xp-ch-t {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .xp-ch ol {
    max-height: min(40vh, 18rem);
    overflow-y: auto;
    margin: var(--wa-space-2xs) 0 0;
    padding: 0;
    list-style: none;
  }
  .xp-ch li[aria-current] button {
    color: var(--wa-color-text-normal);
    font-weight: var(--wa-font-weight-semibold);
  }
  .xp-ch button {
    display: grid;
    grid-template-columns: 3.5rem minmax(0, 1fr);
    justify-items: start;
    gap: var(--wa-space-s);
    width: 100%;
    height: auto;
    white-space: normal;
    padding: var(--wa-space-3xs) var(--wa-space-2xs);
    color: inherit;
    font: inherit;
    text-align: start;
    background: none;
    border: 0;
  }
  .xp-ch button:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .xp-ch li {
    margin: 0;
  }
  .xp-ch .xp-ch-go {
    display: inline;
    width: auto;
    padding: 0;
    color: var(--wa-color-brand-on-quiet);
    text-decoration: underline;
  }
  .xp-ch-n {
    font-variant-numeric: tabular-nums;
  }
  .tlt-p-msg a {
    margin-inline-start: var(--wa-space-xs);
  }
  :global(:dir(rtl)) .xp-bar :global(.tlt-p-prev .xp-icon),
  :global(:dir(rtl)) .xp-bar :global(.tlt-p-next .xp-icon) {
    scale: -1 1;
  }
</style>
