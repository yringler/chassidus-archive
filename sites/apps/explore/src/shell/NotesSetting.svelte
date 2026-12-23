<!-- The "AI notes" setting, one for the four sites (docs/ai-notes-ux.md D). -->
<script lang="ts">
  import { notesSettingHtml, wireNotesSetting } from '@tlt/ui/notes-setting';
  import { SITE } from '../lib/config';
  import { ui } from '../lib/i18n.svelte';

  let box = $state<HTMLElement | null>(null);
  $effect(() => {
    void ui.lang; // the choices are written again in the other language
    if (box) wireNotesSetting(box, SITE.ui, () => ui.lang);
  });
</script>

<!-- Our own markup, no data in it. -->
<span class="xp-ai" bind:this={box}>{@html notesSettingHtml()}</span>

<style>
  .xp-ai {
    min-width: 0;
    max-width: 100%;
  }
  .xp-ai :global(label) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    margin: 0;
  }
  .xp-ai :global(label[hidden]) {
    display: none;
  }
  .xp-ai :global(select) {
    flex: 0 1 auto;
    width: auto;
    min-width: 0;
    max-width: 100%;
    height: 2.75rem;
    margin: 0;
    font-size: var(--wa-font-size-s);
  }
</style>
