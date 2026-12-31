<!--
  "Ask the classes" (docs/transcript-features.md#ask): the answers of /search on a page of their own. `?q=` fills in the
  question, and nothing is sent until the visitor presses the button, also on the way back from signing in.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { SETTING_WORDS, setNotesMode } from '@tlt/ui/notes-setting';
  import { ai } from '../../lib/ai.svelte';
  import { OWN_AI, SITE } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { router } from '../../lib/router.svelte';
  import type { ViewProps } from '../../lib/view';
  import Answer from '../search/Answer.svelte';
  import Cited from '../search/Cited.svelte';
  import History from '../search/History.svelte';
  import { savedFor, savedList, withSaved, type Saved } from '../search/answer';
  import { EN, HE, SOURCES } from './sample';

  let { route }: ViewProps = $props();
  void data.load('index', 'speakers').catch(() => {});

  const FIRST: [string, string][] = [
    ['What is bittul, in simple words?', 'מהו ביטול, במילים פשוטות?'],
    ['How can a person be happy when things are hard?', 'איך אפשר להיות בשמחה כשקשה?'],
    ['Why was the world created?', 'למה נברא העולם?'],
  ];
  const answers = SITE.search !== null && SITE.accounts_host !== null;
  const off = $derived(ai.mode === 'off');

  /** The question of the address. */
  const given = $derived(route.query.get('q')?.trim() ?? '');
  let text = $state('');
  $effect.pre(() => {
    text = given;
  });
  const q = $derived(text.trim());

  let saved = $state.raw<Saved[]>([]);
  let all = $state(false);
  let opened = $state<number | null>(null);
  $effect(() => {
    if (answers && !off) void savedList(SITE.search!.host).then((x) => (saved = x));
  });
  // Only the question of the address: while somebody types, no answer takes the place of the box.
  const mine = $derived(q && q === given ? savedFor(q, saved) : null);

  let answer = $state<ReturnType<typeof Answer> | null>(null);
  let written = $state(false);
  let box = $state<HTMLTextAreaElement | null>(null);

  /** A class that was taken off the site is not quoted here either. */
  const example = $derived(data.index !== null && SOURCES.every((s) => data.ordinalOf(s.id) !== undefined));

  function another(): void {
    opened = null;
    box?.focus();
  }
  function onkeydown(e: KeyboardEvent): void {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    answer?.submit();
  }
  function onlink(id: number, link: string | null): void {
    saved = saved.map((x) => (x.id === id ? { ...x, link } : x));
  }
</script>

<div class="ask" data-testid="ask">
  <h1>{tr('Ask the classes', 'שאלו את השיעורים')}</h1>
  {#if !written}
    <p class="lead">{tr('Short answers written by AI from recorded classes. Tap a number to hear the class itself. You can share any answer you get with a link.', 'תשובות קצרות שנכתבו בידי AI מתוך שיעורים מוקלטים. לחצו על מספר כדי לשמוע את השיעור עצמו. כל תשובה שתקבלו אפשר לשתף בקישור.')}</p>
  {/if}

  <p data-ai-off>{tr('AI notes are off', 'סיכומי ה-AI כבויים')} · <button class="on" onclick={() => setNotesMode('line', SITE.ui)}>{tr(...SETTING_WORDS.turnOn)}</button></p>

  {#if answers && !off}
    <div data-ai-part>
      <!-- It stays over an answer, so that the next question is asked where this one was. -->
      <label for="ask-q">{tr('Your question', 'השאלה שלכם')}</label>
      <textarea id="ask-q" rows="2" maxlength="300" dir="auto" bind:this={box} bind:value={text} {onkeydown}></textarea>
      {#if written}
        <p class="next">
          <a class="again" href="/ask" onclick={another}>{tr('Ask another question', 'לשאול שאלה נוספת')}</a>
          <a class="again" href={`/search?q=${encodeURIComponent(q)}`}>{tr('Search the classes for this', 'לחפש את זה בשיעורים')}</a>
        </p>
      {/if}
      <Answer bind:this={answer} bind:written {q} page saved={mine} focus={opened !== null && opened === mine?.id}
        onask={() => { if (q !== given) router.updateQuery({ q }, { replace: false }); }}
        onleave={() => { if (q !== given) router.updateQuery({ q }); }}
        onsaved={(x) => (saved = withSaved(x, saved))}
        {onlink}
        onreported={(key) => (saved = saved.map((x) => (x.key === key ? { ...x, reported: true, link: null } : x)))} />
      {#if !written}
        <p class="quiet">{tr('For a question of practice, ask a rav.', 'בשאלה למעשה, שאלו רב.')}</p>
        {#if !given}
          <h2>{tr('Or start with one of these', 'או התחילו באחת מאלה')}</h2>
          <ul class="first">
            {#each FIRST as [en, he] (en)}<li><a href={`/ask?q=${encodeURIComponent(tr(en, he))}`}>{tr(en, he)}</a></li>{/each}
          </ul>
        {/if}
        <History list={saved} to="/ask" bind:all {opened} onopen={(id) => (opened = id)} onempty={() => box?.focus()}
          ongone={(id) => (saved = id === null ? [] : saved.filter((x) => x.id !== id))} {onlink} />
        {#if example && !saved.length}
          {@const s = ui.lang === 'he' ? HE : EN}
          <section class="example" aria-labelledby="ask-example" data-testid="ask-example">
            <h2 id="ask-example">{tr('What an answer looks like', 'כך נראית תשובה')}</h2>
            <p class="quoted">{s.q}</p>
            <p class="quiet" role="note">{tr('Written by AI from the AI notes on these classes. Expect mistakes: tap a number to hear the class itself.', 'נכתב בידי AI לפי סיכומי ה-AI של השיעורים האלה. צפויות טעויות: לחצו על מספר כדי לשמוע את השיעור עצמו.')}</p>
            <Cited paragraphs={s.paragraphs} sources={SOURCES} />
          </section>
        {/if}
      {/if}
    </div>
  {/if}

  <p class="else">{tr('Looking for a title or a teacher?', 'מחפשים כותרת או מגיד שיעור?')} <a href="/search">{tr('Search', 'חיפוש')}</a></p>
  <p class="else own-ai">{tr('Already use Claude or ChatGPT?', 'כבר משתמשים ב-Claude או ב-ChatGPT?')} <a href={OWN_AI}>{tr('Connect your own AI', 'חיבור ה-AI שלכם')}</a></p>
</div>

<style>
  .ask {
    max-width: 46rem;
    margin-inline: auto;
  }
  h1 {
    margin: 0 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-2xl);
  }
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-m);
  }
  p {
    margin: 0;
  }
  .lead {
    margin-block-end: var(--wa-space-l);
    color: var(--wa-color-text-quiet);
  }
  .quiet {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  label {
    display: block;
    margin: 0 0 var(--wa-space-2xs);
    font-weight: var(--wa-font-weight-semibold);
  }
  textarea {
    display: block;
    width: 100%;
    margin: 0;
    padding: var(--wa-space-s) var(--wa-space-m);
    font-size: var(--wa-font-size-l);
    line-height: 1.5;
    resize: vertical;
  }
  .first {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .first li {
    margin: 0;
  }
  .next {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    margin-block-start: var(--wa-space-xs);
  }
  .first a,
  .again {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: var(--wa-space-2xs) var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    text-decoration: none;
  }
  .example {
    margin-block-start: var(--wa-space-xl);
    padding: var(--wa-space-l);
    background: var(--wa-color-surface-raised);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
  }
  .example h2 {
    margin-block-start: 0;
  }
  .quoted {
    margin-block-end: var(--wa-space-2xs);
    font-weight: var(--wa-font-weight-semibold);
  }
  .else {
    margin-block-start: var(--wa-space-m);
  }
  .else + .else {
    margin-block-start: var(--wa-space-2xs);
  }
  /* In the family app the AI's site doesn't open. */
  :global(html.tlt-family) .own-ai {
    display: none;
  }
  .on {
    width: auto;
    height: auto;
    min-height: 2.75rem;
    padding: 0;
    color: var(--wa-color-text-link);
    background: none;
    border: 0;
    box-shadow: none;
  }
</style>
