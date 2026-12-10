<!--
  The queue drawer: a native <dialog> (focus trap, Escape, backdrop) so the first view needs
  no Web Awesome component. Opened from the player bar or the header.
-->
<script lang="ts">
  import { tr } from '../lib/i18n.svelte';
  import { queue } from '../lib/queue.svelte';
  import { player } from '../lib/player.svelte';
  import Icon from '../lib/Icon.svelte';
  import QueueList from './QueueList.svelte';

  let dialog = $state<HTMLDialogElement | null>(null);

  export function open() {
    dialog?.showModal();
  }
  function close() {
    dialog?.close();
  }
</script>

<dialog bind:this={dialog} class="xp-drawer" aria-labelledby="xp-drawer-title" data-testid="queue-drawer"
  onclick={(e) => e.target === dialog && close()}>
  <header>
    <h2 id="xp-drawer-title">{tr('Queue', 'תור')}</h2>
    <a href="/queue" onclick={close}>{tr('Open the queue page', 'לדף התור')}</a>
    <button onclick={close} aria-label={tr('Close', 'סגור')}><Icon name="close" /></button>
  </header>
  <QueueList />
  {#if queue.items.length > 1}
    <footer>
      <button onclick={() => { queue.clear(); player.relink(); }}>{tr('Clear the rest', 'נקה את השאר')}</button>
    </footer>
  {/if}
</dialog>

<style>
  .xp-drawer {
    inset-inline: auto 0;
    inset-block: 0;
    width: min(28rem, 100vw);
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    margin: 0;
    padding: var(--wa-space-m);
    color: var(--wa-color-text-normal);
    background: color-mix(in oklab, var(--wa-color-surface-raised) 88%, transparent);
    backdrop-filter: blur(16px);
    border: 0;
    border-inline-start: 1px solid var(--wa-color-surface-border);
    box-shadow: var(--wa-shadow-l);
  }
  .xp-drawer::backdrop {
    background: rgb(0 0 0 / 0.45);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    margin-block-end: var(--wa-space-m);
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: var(--wa-font-size-l);
  }
  header button {
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    color: inherit;
    background: transparent;
    border: 0;
  }
  footer {
    margin-block-start: var(--wa-space-m);
  }
</style>
