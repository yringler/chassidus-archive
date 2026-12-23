<!--
  The AI notes of the class in the player, and the way to follow it in the printed Tanya (docs/ai-notes-ux.md A, B): the
  shared <tlt-notes> on the bar's top edge, over the player store. Its code loads with the first class that has either;
  the line's place is kept from the start, so the bar does not grow when the code or the notes arrive.
-->
<script lang="ts">
  import type { NotesHost, TltNotes } from '@tlt/ui/notes-element';
  import type { RecordingNotes } from '@tlt/data/types';
  import { player } from '../lib/player.svelte';
  import { data } from '../lib/data.svelte';
  import { ai } from '../lib/ai.svelte';
  import { ui } from '../lib/i18n.svelte';
  import { followHref, onTanya, partsIn } from '../lib/class-aids';
  import { archiveUrl, collectionsUrl, NOTES_BASE, recordingPage, SITE } from '../lib/config';

  /** `bottom`: the player's top edge, in px from the bottom of the window. `shown`: the line has something in it. */
  let { bottom, shown = $bindable(false) }: { bottom: number; shown?: boolean } = $props();

  const heard = $derived(player.heard);
  const parts = $derived(partsIn(heard?.detail ?? null, ai.parts));
  const text = $derived(heard ? followHref(ai.follow, heard.id, player.time, collectionsUrl('')) : null);
  const line = $derived((parts !== null && ai.mode !== 'off') || text !== null);
  $effect(() => {
    shown = line;
  });
  $effect(() => {
    if (parts !== null) ai.needParts();
    if (onTanya(heard?.detail ?? null)) ai.needFollow();
  });

  const host: NotesHost = {
    policy: SITE.ui,
    lang: () => ui.lang,
    current: () => heard?.id ?? null,
    time: () => player.time,
    has: (id) => (id === heard?.id ? parts : null),
    load: (id) => fetch(`${NOTES_BASE}${encodeURIComponent(id)}.json?b=${data.build ?? ''}`).then((r) => (r.ok ? (r.json() as Promise<RecordingNotes>) : null)),
    title: (id) => {
      const o = data.ordinalOf(id);
      return (id === heard?.id ? heard.title : o !== undefined && data.row(o)?.title) || '';
    },
    play: (id, s) => {
      const o = id === heard?.id ? heard.o : data.ordinalOf(id);
      if (o === null || o === undefined) return false;
      void player.from(o, s);
      return true;
    },
    page: recordingPage,
    text: (id) => (id === heard?.id ? text : null),
    about: archiveUrl('/about#ai-notes'),
    report: SITE.report_url ?? null,
    bottom: () => bottom,
  };

  let el = $state<TltNotes | null>(null);
  let ready = $state(false);
  let asked = false;
  $effect(() => {
    if (!line || asked) return;
    asked = true;
    import('@tlt/ui/notes-element').then(
      (m) => {
        m.defineNotes();
        ready = true;
      },
      () => (asked = false),
    );
  });
  $effect(() => {
    if (!ready || !el) return;
    el.host = host;
    // What the element draws from.
    void [heard, parts, text, player.time, ui.lang, bottom];
    el.update();
  });
  // The visitor's own press of play, once its class is in the player.
  $effect(() => {
    if (!player.pressed || player.pressed !== heard?.id || (line && !ready)) return;
    player.pressed = null;
    if (line) el?.played();
  });
</script>

<!-- Svelte writes a custom element's `hidden` as an attribute, where "false" would hide it too. -->
<tlt-notes bind:this={el} hidden={line ? undefined : true} data-testid="bar-notes"></tlt-notes>

<style>
  /* Before the play button, which phones put first. */
  tlt-notes {
    order: -3;
    flex: 1 0 100%;
    min-width: 0;
    min-height: 2.75rem;
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
</style>
