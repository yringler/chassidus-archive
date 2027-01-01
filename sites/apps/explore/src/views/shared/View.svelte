<!--
  A public answer (docs/transcript-features.md#shared), for somebody who was sent its link and may never have been here:
  the question, that AI wrote the answer, the answer, and the classes to hear. Nothing asks them to sign in.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { SETTING_WORDS, setNotesMode } from '@tlt/ui/notes-setting';
  import { ai } from '../../lib/ai.svelte';
  import { SITE } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { tr } from '../../lib/i18n.svelte';
  import type { ViewProps } from '../../lib/view';
  import Cited from '../search/Cited.svelte';
  import { reportShared, sharedAnswer, type SharedAnswer } from '../search/answer';

  let { route }: ViewProps = $props();
  void data.load('index', 'speakers').catch(() => {});

  const host = SITE.search!.host;
  const slug = $derived(route.params['slug'] ?? '');
  const off = $derived(ai.mode === 'off');
  /** Null: there is none. */
  let answer = $state.raw<SharedAnswer | null | undefined>(undefined);
  let failed = $state(false);
  let reported = $state<boolean | null>(null);
  let again = $state(0);

  $effect(() => {
    void again;
    let stale = false;
    answer = undefined;
    failed = false;
    reported = null;
    sharedAnswer(host, slug).then((a) => void (stale || (answer = a)), () => void (stale || (failed = true)));
    return () => (stale = true);
  });
</script>

<!-- Over the answer, where whoever was sent the link sees it, and again after the classes. Over it, it is one row also on a phone. -->
{#snippet next(top: boolean)}
  <nav class={['next', top && 'top']} aria-label={top ? tr('Ask or browse', 'לשאול או לעיין') : tr('Where to go next', 'להמשיך מכאן')}>
    <a class="main" href="/ask">{tr('Ask your own question', 'לשאול שאלה משלכם')}</a>
    <a href="/browse">{top ? tr('Browse classes', 'עיון בשיעורים') : tr('Browse the classes', 'עיון בשיעורים')}</a>
  </nav>
{/snippet}

<div class="shared" data-testid="shared">
  {#if off}
    <p>{tr('This page is an answer written by AI, and AI notes are off.', 'בעמוד הזה תשובה שנכתבה בידי AI, וסיכומי ה-AI כבויים.')} <button class="plain" onclick={() => setNotesMode('line', SITE.ui)}>{tr(...SETTING_WORDS.turnOn)}</button></p>
  {:else if failed}
    <p role="alert">{tr('The answer didn’t load.', 'התשובה לא נטענה.')} <button class="plain" onclick={() => again++}>{tr('Try again', 'לנסות שוב')}</button></p>
  {:else if answer === null}
    <h1>{tr('This answer isn’t here', 'התשובה הזאת אינה כאן')}</h1>
    <p>{tr('It was taken down, or part of the link is missing. The classes are still here to hear.', 'היא הוסרה, או שחסר חלק מהקישור. השיעורים עצמם עדיין כאן.')}</p>
  {:else if answer}
    <p class="quiet">{tr('A question asked of the recorded classes', 'שאלה שנשאלה על השיעורים המוקלטים')}</p>
    <h1 class="asked" dir="auto">{answer.q}</h1>
    {@render next(true)}
    <p class="notice" role="note">{tr('Written by AI from the AI notes on the classes below. It can be mistaken: the class itself is the authority. Tap a number to hear it. For a question of practice, ask a rav.', 'נכתב בידי AI לפי סיכומי ה-AI של השיעורים שלמטה. ייתכנו טעויות: השיעור עצמו הוא המקור. לחצו על מספר כדי לשמוע אותו. בשאלה למעשה, שאלו רב.')}</p>
    <Cited paragraphs={answer.paragraphs} sources={answer.sources} cards />
  {:else}
    <p aria-busy="true" class="quiet">{tr('Loading…', 'טוען…')}</p>
  {/if}

  {#if off || answer !== undefined}
    {@render next(false)}
  {/if}
  {#if answer && !off}
    <p class="quiet">
      {#if reported}<span role="status">{tr('Reported. Thank you. We’ll look into it.', 'הדיווח נשלח. תודה. נבדוק את הדבר.')}</span>
      {:else}
        {tr('Something mistaken, or that shouldn’t be here?', 'משהו לא נכון, או שלא אמור להיות כאן?')}
        <button class="plain" onclick={async () => (reported = await reportShared(host, slug))}>{tr('Report this answer', 'דיווח על התשובה')}</button>
        {#if reported === false}<span role="status">{tr('That didn’t go through. Try again in a moment.', 'הדיווח לא נשלח. נסו שוב בעוד רגע.')}</span>{/if}
      {/if}
    </p>
  {/if}
</div>

<style>
  .shared {
    max-width: 46rem;
    margin-inline: auto;
  }
  h1 {
    margin: 0 0 var(--wa-space-s);
    font-size: var(--wa-font-size-xl);
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
  }
  .quiet {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .notice {
    padding: var(--wa-space-s) var(--wa-space-m);
    font-size: var(--wa-font-size-s);
    background: var(--wa-color-neutral-fill-quiet);
    border-radius: var(--wa-border-radius-m);
  }
  .next {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-s);
    margin-block: var(--wa-space-l) var(--wa-space-m);
  }
  .next a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding-inline: var(--wa-space-m);
    text-decoration: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .next .main {
    font-weight: var(--wa-font-weight-semibold);
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border-color: transparent;
  }
  .top {
    /* Just fits one row at 360 px in English. */
    gap: 0.5rem;
    margin-block: var(--wa-space-s);
  }
  .top a {
    padding-inline: 0.625rem;
    font-size: var(--wa-font-size-s);
  }
  .top a:not(.main) {
    padding-inline: 0;
    color: var(--wa-color-text-link);
    text-decoration: underline;
    border: 0;
  }
  .plain {
    width: auto;
    height: auto;
    min-height: 2.75rem;
    margin: 0;
    padding: 0;
    font-size: inherit;
    color: var(--wa-color-text-link);
    text-decoration: underline;
    background: none;
    border: 0;
    box-shadow: none;
  }
</style>
