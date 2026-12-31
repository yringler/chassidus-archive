<!--
  "Answer with AI", above the results (docs/transcript-features.md#answers). Never by itself: it costs money, and the
  classes are what the page is for. Nothing is shown where there are no answers to be had. A question that was answered
  for this visitor before (`saved`) has its answer here at once, however they came to it.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { formatTime } from '../../lib/format';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { player } from '../../lib/player.svelte';
  import { CONTACT, OWN_AI, recordingPage, SITE } from '../../lib/config';
  import { ask, back, report, status, until, type Answer, type Failure, type Saved, type Status } from './answer';

  let { q, saved, focus, onsaved, onreported }: {
    q: string;
    saved: Saved | null;
    /** Opened from the list of questions: the answer takes the focus. */
    focus: boolean;
    onsaved: (s: Saved) => void;
    onreported: (key: string) => void;
  } = $props();
  const host = SITE.search!.host;

  let now = $state.raw<Status | null>(null);
  let fresh = $state.raw<Answer | null>(null);
  const answer = $derived<Answer | null>(fresh ?? saved);
  let failed = $state<Failure | null>(null);
  let busy = $state(false);
  let reported = $state<boolean | null>(null);
  let running: AbortController | null = null;

  void status(host).then((s) => (now = s));

  // Another question: what was answered belongs to the one before.
  $effect(() => {
    void q;
    return () => {
      running?.abort();
      running = null;
      fresh = failed = reported = null;
      busy = false;
    };
  });

  async function go(): Promise<void> {
    const mine = (running = new AbortController());
    busy = true;
    failed = null;
    const r = await ask(host, q, mine.signal);
    if (running !== mine) return;
    busy = false;
    if (r.ok) {
      const { key, id, at } = r.answer;
      // Asked again, and this time there is nothing: the answer they have stays.
      if (!r.answer.paragraphs.length && saved) failed = 'failed';
      else {
        fresh = r.answer;
        reported = null;
      }
      if (key && id !== undefined && at !== undefined) onsaved({ ...r.answer, key, id, at, q, reported: false });
      if (now && r.answer.left) now = { ...now, left: r.answer.left };
    } else failed = r.error;
  }

  async function wrong(key: string): Promise<void> {
    const asked = q;
    const ok = await report(host, q, key);
    if (ok) onreported(key);
    if (q === asked) reported = ok;
  }

  let from = $state<HTMLElement | null>(null);
  $effect(() => {
    if (focus) from?.focus();
  });
  const day = (at: number | Date): string => new Date(at).toLocaleDateString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric' });
  const told = $derived(reported ?? (!fresh && saved?.reported ? true : null));

  const signIn = $derived(`https://${SITE.accounts_host}/sign-in?to=${encodeURIComponent(`${location.origin}${location.pathname}?q=${encodeURIComponent(q)}`)}`);
  const out = $derived.by(() => {
    const why = failed ?? now?.why;
    return why === 'month' || why === 'day' || why === 'user_month' || why === 'user_day' ? why : null;
  });
  // With the hour: the Worker's day ends at midnight UTC, which is the evening of the same day in America.
  const when = $derived(out ? back(out, new Date()).toLocaleString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const signedOut = $derived(failed === 'signin' || now?.signed_in === false);
  const source = (n: number) => answer?.sources[n - 1];
  function play(n: number): void {
    const s = source(n);
    const o = s && data.ordinalOf(s.id);
    if (s && o !== undefined) player.from(o, s.s);
  }
</script>

{#if now || answer}
  <section class="ans" data-testid="answer" aria-label={tr('Answer with AI', 'תשובה של AI')} aria-busy={busy}>
    {#if answer}
      {#if !fresh && saved}
        <p class="note from" tabindex="-1" bind:this={from}>{tr(`Your saved answer from ${day(saved.at)}. Kept until ${day(until(saved.at))}.`, `התשובה השמורה שלכם מ־${day(saved.at)}. תישמר עד ${day(until(saved.at))}.`)}</p>
      {/if}
      {#if answer.paragraphs.length}
        <p class="note" role="note">{tr('Written by AI from the AI notes on the classes below. Expect mistakes: tap a number to hear the class itself. For a question of practice, ask a rav.', 'נכתב בידי AI לפי סיכומי ה-AI של השיעורים שלמטה. צפויות טעויות: לחצו על מספר כדי לשמוע את השיעור עצמו. בשאלה למעשה, שאלו רב.')}</p>
        <div role="status">
          {#each answer.paragraphs as p, k (k)}
            <p dir="auto" class="text">{#each p as x, j (j)}{#if typeof x === 'number'}{@const s = source(x)}<button class="num" onclick={() => play(x)} aria-label={tr(`Source ${x}, play from ${formatTime(s?.s ?? 0)}`, `מקור ${x}, השמעה מ־${formatTime(s?.s ?? 0)}`)}>{x}</button>{:else}{x}{/if}{/each}</p>
          {/each}
        </div>
        <ol>
          {#each answer.sources as s (s.n)}
            {@const o = data.ordinalOf(s.id)}
            <li>
              <button class="src" onclick={() => play(s.n)}><b>{s.n}</b> <span dir="ltr">{formatTime(s.s)}</span> <span dir="auto">{tr(s.title[0] ?? s.title[1] ?? '', s.title[1] ?? s.title[0] ?? '')}</span></button>
              {#if o !== undefined}<a href={recordingPage(s.id, s.s)} dir="auto">{data.row(o)?.title}</a>{/if}
            </li>
          {/each}
        </ol>
        {#if told}
          <p class="note" role="status">{tr('Reported. Thank you. This answer won’t be given to anyone else. Your own copy stays until you delete it or its 30 days are up.', 'הדיווח נשלח. תודה. התשובה הזאת לא תינתן לאחרים. העותק שלכם יישאר עד שתמחקו אותו או עד תום 30 הימים.')}</p>
          {#if now?.signed_in && !now.why}
            <button class="go" onclick={go} disabled={busy}>{busy ? tr('Reading the classes…', 'קורא בשיעורים…') : tr('Ask again', 'לשאול שוב')}</button>
            {#if now.left && !busy}<span class="note">{tr(`${now.left.day} left today`, `נותרו ${now.left.day} היום`)}</span>{/if}
          {/if}
          {#if failed}<p class="note" role="status">{tr('No answer came. Try again in a moment.', 'לא התקבלה תשובה. נסו שוב בעוד רגע.')}</p>{/if}
        {:else if answer.key}
          {@const key = answer.key}
          <p class="note">{tr('Notice anything off, or something that shouldn’t be here? Report it and we’ll look into it, or write to', 'משהו לא נכון, או שלא אמור להיות כאן? דווחו ונבדוק, או כתבו אל')} <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('AI answer')}&body=${encodeURIComponent(`${q}\n\n`)}`} dir="ltr">{CONTACT}</a>.</p>
          <button class="wrong" onclick={() => wrong(key)}>{tr('Report this answer', 'דיווח על התשובה')}</button>
          {#if told === false}<span class="note" role="status">{tr('That didn’t go through. Try again in a moment.', 'הדיווח לא נשלח. נסו שוב בעוד רגע.')}</span>{/if}
        {/if}
      {:else}
        <p role="status">{tr('Nothing in the classes is close enough to answer this from.', 'אין בשיעורים דבר קרוב דיו כדי לענות על כך.')}</p>
      {/if}
    {:else if out}
      <div class="out" role="status">
        <p>
          {#if out === 'day'}{tr('Today’s AI answers are used up. Each one costs us money, so there is a small daily budget for everyone together.', 'תשובות ה-AI של היום נוצלו. כל תשובה עולה לנו כסף, ולכן יש תקציב יומי קטן לכולם יחד.')}
          {:else if out === 'month'}{tr('This month’s AI answers are used up. Each one costs us money, so there is a small monthly budget for everyone together.', 'תשובות ה-AI של החודש נוצלו. כל תשובה עולה לנו כסף, ולכן יש תקציב חודשי קטן לכולם יחד.')}
          {:else if out === 'user_day'}{tr('You have used all your AI answers for today.', 'ניצלתם את כל תשובות ה-AI שלכם להיום.')}
          {:else}{tr('You have used all your AI answers for this month.', 'ניצלתם את כל תשובות ה-AI שלכם לחודש זה.')}{/if}
          {tr(`There will be more from ${when}. Until then, search works as always.`, `תשובות נוספות יהיו החל מ־${when}. בינתיים החיפוש פועל כרגיל.`)}
        </p>
        <p class="own-ai">{tr('You can also ask in your own AI, such as Claude or ChatGPT, and it will look inside these classes for you.', 'אפשר גם לשאול ב-AI שלכם, כמו Claude או ChatGPT, והוא יחפש בשבילכם בתוך השיעורים.')} <a href={OWN_AI}>{tr('How to connect it', 'איך מחברים')}</a></p>
        {#if SITE.support_url && (out === 'day' || out === 'month')}<p class="support"><a href={SITE.support_url}>{tr('Help pay for more', 'עזרו לממן עוד')}</a></p>{/if}
      </div>
    {:else if signedOut}
      <a class="go" href={signIn}>{tr('Sign in for an answer with AI', 'להתחבר כדי לקבל תשובה של AI')}</a>
    {:else if now}
      <button class="go" onclick={go} disabled={busy}>{busy ? tr('Reading the classes…', 'קורא בשיעורים…') : tr('Answer with AI', 'תשובה של AI')}</button>
      {#if now.left && !busy}<span class="note">{tr(`${now.left.day} left today`, `נותרו ${now.left.day} היום`)}</span>{/if}
      <p class="note">{tr('The question and its answer are saved for you for 30 days. You can delete them at any time.', 'השאלה והתשובה נשמרות עבורכם 30 יום. תוכלו למחוק אותן בכל עת.')}</p>
      {#if failed}<p class="note" role="status">{failed === 'short' ? tr('Ask in a few words more.', 'שאלו בעוד כמה מילים.') : tr('No answer came. Try again in a moment.', 'לא התקבלה תשובה. נסו שוב בעוד רגע.')}</p>{/if}
    {/if}
  </section>
{/if}

<style>
  .ans {
    margin-block: var(--wa-space-m);
  }
  p,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .note {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .from:focus {
    outline: none;
  }
  .out {
    display: grid;
    gap: var(--wa-space-xs);
    padding: var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  /* In the family app the AI's site doesn't open, and its store allows no request for money. */
  :global(html.tlt-family) .own-ai,
  :global(html.tlt-family) .support {
    display: none;
  }
  .text {
    margin-block: var(--wa-space-s);
    line-height: 1.6;
  }
  .go {
    display: inline-flex;
    align-items: center;
    width: auto;
    height: auto;
    min-height: 2.75rem;
    padding: 0 var(--wa-space-m);
    color: var(--wa-color-text-link);
    background: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: none;
    text-decoration: none;
    white-space: normal;
  }
  .wrong {
    width: auto;
    height: auto;
    min-height: 2.75rem;
    padding: 0;
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
    text-decoration: underline;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .num {
    width: auto;
    height: auto;
    min-width: 1.75rem;
    margin-inline: 0.2em 0;
    padding: 0.1em 0.4em;
    font-size: var(--wa-font-size-xs);
    line-height: 1.4;
    color: var(--wa-color-text-link);
    background: var(--wa-color-brand-fill-quiet);
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    box-shadow: none;
    vertical-align: 0.1em;
  }
  li {
    margin: 0;
    padding-block: var(--wa-space-2xs);
    border-block-start: 1px solid var(--wa-color-surface-border);
    font-size: var(--wa-font-size-s);
  }
  .src {
    display: block;
    width: 100%;
    height: auto;
    min-height: 2.75rem;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: start;
    white-space: normal;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .src [dir='ltr'] {
    font-variant-numeric: tabular-nums;
    color: var(--wa-color-text-link);
  }
  li a {
    color: var(--wa-color-text-quiet);
  }
</style>
