<!--
  "On this page" (design C1): one link per section of a long page, with its count, and Expand all.
  Shown only when the view lists more than 8 sections (a view whose groups are already a grid of
  closed summaries, which are their own index, passes none). A link opens its `details` and scrolls to it.
-->
<script lang="ts">
  import type { Section } from '../lib/place.svelte';
  import { formatCount } from '../lib/format';
  import { tr, ui } from '../lib/i18n.svelte';
  let { sections }: { sections: Section[] } = $props();
  let all = $state(false);

  function go(e: MouseEvent, id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView();
    history.replaceState(history.state, '', '#' + id);
  }
  function toggle() {
    all = !all;
    for (const d of document.querySelectorAll<HTMLDetailsElement>('main details[data-sec]')) d.open = all;
  }
</script>

<nav class="xi" data-sec-index aria-label={tr('On this page', 'בדף זה')}>
  <ol>
    {#each sections as s (s.id)}
      <li><a href="#{s.id}" onclick={(e) => go(e, s.id)}><bdi dir="auto">{s.label}</bdi></a>{#if s.count != null} <span class="n">{formatCount(s.count, ui.lang)}</span>{/if}</li>
    {/each}
  </ol>
  <button type="button" data-sec-all aria-pressed={all} onclick={toggle}>{all ? tr('Collapse all', 'סגור הכל') : tr('Expand all', 'פתח הכל')}</button>
</nav>

<style>
  .xi {
    display: flex;
    align-items: start;
    gap: var(--wa-space-s);
    margin-block: var(--wa-space-s);
    font-size: var(--wa-font-size-s);
  }
  ol {
    flex: 1;
    margin: 0;
    padding: 0;
    list-style: none;
    columns: 14rem;
  }
  .n {
    margin-inline-start: 0.3em;
    color: var(--wa-color-text-quiet);
  }
  button {
    font: inherit;
    padding: 0.1em 0.8em;
    height: auto;
    min-height: 0;
  }
</style>
