<!--
  "Answer with AI", above the results, and with `page` what stands under the box of /ask (docs/transcript-features.md#answers). Never by itself: it costs money, and the
  classes are what the page is for. Nothing is shown where there are no answers to be had. A question that was answered
  for this visitor before (`saved`) has its answer here at once, however they came to it.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { tr, ui } from '../../lib/i18n.svelte';
  import { CONTACT, OWN_AI, SITE } from '../../lib/config';
  import Cited from './Cited.svelte';
  import Share from './Share.svelte';
  import { ask, back, report, status, until, type Answer, type Failure, type Refusal, type Saved, type Status } from './answer';

  let { q, saved, focus, page = false, written = $bindable(false), onask, onleave, onsaved, onreported, onlink }: {
    q: string;
    saved: Saved | null;
    /** Opened from the list of questions: the answer takes the focus. */
    focus: boolean;
    /** On /ask, whose box is the question's own: the answer is what the page is for. */
    page?: boolean;
    /** Whether an answer with something in it is on screen. */
    written?: boolean;
    /** The question is being sent. */
    onask?: () => void;
    /** On /ask: the visitor goes to the search instead, with the question. */
    onleave?: () => void;
    onsaved: (s: Saved) => void;
    onreported: (key: string) => void;
    /** The answer of this id was made public, or with null taken down. */
    onlink: (id: number, link: string | null) => void;
  } = $props();
  const host = SITE.search!.host;

  let now = $state.raw<Status | null>(null);
  /** The Worker has said, or failed to say, whether there are answers. */
  let known = $state(false);
  let fresh = $state.raw<Answer | null>(null);
  const answer = $derived<Answer | null>(fresh ?? saved);
  /** The question that this is the answer to. */
  const asked = $derived(answer?.q ?? q);
  let failed = $state<Failure | null>(null);
  let busy = $state(false);
  let reported = $state<boolean | null>(null);
  /** The one they reported had a public page. */
  let wasPublic = $state(false);
  let running: AbortController | null = null;

  void status(host).then((s) => {
    now = s;
    known = true;
  });
  $effect(() => {
    written = !!answer?.paragraphs.length;
  });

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
    if (busy) return;
    if (q.length < 3) {
      failed = 'short';
      return;
    }
    onask?.();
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
      if (key && id !== undefined && at !== undefined) onsaved({ ...r.answer, key, id, at, q: r.answer.q ?? q, reported: false });
      if (now && r.answer.left) now = { ...now, left: r.answer.left };
    } else failed = r.error;
  }

  async function wrong(key: string): Promise<void> {
    const now = q;
    const had = !!answer?.link;
    const ok = await report(host, asked, key);
    if (ok) onreported(key);
    if (q !== now) return;
    reported = ok;
    wasPublic = ok && had;
  }

  let from = $state<HTMLElement | null>(null);
  $effect(() => {
    if (focus) from?.focus();
  });
  const day = (at: number | Date): string => new Date(at).toLocaleDateString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric' });
  const told = $derived(reported ?? (!fresh && saved?.reported ? true : null));

  function linked(id: number, link: string | null): void {
    if (fresh?.id === id) fresh = { ...fresh, link };
    onlink(id, link);
  }

  const signIn = $derived(`https://${SITE.accounts_host}/sign-in?to=${encodeURIComponent(`${location.origin}${location.pathname}${q ? `?q=${encodeURIComponent(q)}` : ''}`)}`);
  const out = $derived.by(() => {
    const used = (x: Failure | null | undefined): Refusal | null => (x === 'month' || x === 'day' || x === 'user_month' || x === 'user_day' ? x : null);
    return used(failed) ?? used(now?.why);
  });
  // With the hour: the Worker's day ends at midnight UTC, which is the evening of the same day in America.
  const when = $derived(out ? back(out, new Date()).toLocaleString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const signedOut = $derived(failed === 'signin' || now?.signed_in === false);
  /** From the box of /ask: what its button does. */
  export function submit(): void {
    if (!now || answer) return;
    if (signedOut && !out) location.assign(signIn);
    else void go();
  }
</script>

<!-- The other choice, as in the app: the classes alone, which needs no account. The question stays in the address, for the way back. -->
{#snippet noAi()}<a class="go" href={q ? `/search?q=${encodeURIComponent(q)}` : '/search'} onclick={() => onleave?.()}>{tr('Search without AI answer', 'חיפוש בלי תשובת AI')}</a>{/snippet}

{#if now || answer}
  <section class="ans" data-testid="answer" aria-label={tr('Answer with AI', 'תשובה של AI')} aria-busy={busy}>
    {#if answer}
      {#if !fresh && saved}
        <p class="note from" tabindex="-1" bind:this={from}>{saved.link ? tr(`Your saved answer from ${day(saved.at)}. Kept while it’s public.`, `התשובה השמורה שלכם מ־${day(saved.at)}. תישמר כל עוד היא ציבורית.`) : tr(`Your saved answer from ${day(saved.at)}. Kept until ${day(until(saved.at))}.`, `התשובה השמורה שלכם מ־${day(saved.at)}. תישמר עד ${day(until(saved.at))}.`)}</p>
      {/if}
      <!-- Over the words: under them, or under the classes, nobody saw it. -->
      {#if answer.paragraphs.length && !told && answer.id !== undefined}<Share id={answer.id} q={asked} link={answer.link ?? null} onlink={linked} />{/if}
      {#if page && asked !== q}<p class="note" data-testid="meant">{tr('Answered for:', 'התשובה היא על:')} <bdi dir="auto">{asked}</bdi></p>{/if}
      {#if answer.paragraphs.length}
        <p class="note" role="note">{tr('Written by AI from the AI notes on the classes below. Expect mistakes: tap a number to hear the class itself. For a question of practice, ask a rav.', 'נכתב בידי AI לפי סיכומי ה-AI של השיעורים שלמטה. צפויות טעויות: לחצו על מספר כדי לשמוע את השיעור עצמו. בשאלה למעשה, שאלו רב.')}</p>
        <div role="status"><Cited paragraphs={answer.paragraphs} sources={answer.sources} /></div>
        {#if told}
          <p class="note" role="status">{tr('Reported. Thank you. This answer won’t be given to anyone else. Your own copy stays until you delete it or its 30 days are up.', 'הדיווח נשלח. תודה. התשובה הזאת לא תינתן לאחרים. העותק שלכם יישאר עד שתמחקו אותו או עד תום 30 הימים.')}{#if wasPublic}{' '}{tr('Its public link no longer works.', 'הקישור הציבורי שלה אינו פועל עוד.')}{/if}</p>
          {#if now?.signed_in && !now.why}
            <button class="go" onclick={go} disabled={busy}>{busy ? tr('Reading the classes…', 'קורא בשיעורים…') : tr('Ask again', 'לשאול שוב')}</button>
            {#if now.left && !busy}<span class="note">{tr(`${now.left.day} left today`, `נותרו ${now.left.day} היום`)}</span>{/if}
          {/if}
          {#if failed}<p class="note" role="status">{tr('No answer came. Try again in a moment.', 'לא התקבלה תשובה. נסו שוב בעוד רגע.')}</p>{/if}
        {:else if answer.key}
          {@const key = answer.key}
          <p class="note">{tr('Notice anything off, or something that shouldn’t be here? Report it and we’ll look into it, or write to', 'משהו לא נכון, או שלא אמור להיות כאן? דווחו ונבדוק, או כתבו אל')} <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('AI answer')}&body=${encodeURIComponent(`${asked}\n\n`)}`} dir="ltr">{CONTACT}</a>.</p>
          <button class="wrong" onclick={() => wrong(key)}>{tr('Report this answer', 'דיווח על התשובה')}</button>
          {#if told === false}<span class="note" role="status">{tr('That didn’t go through. Try again in a moment.', 'הדיווח לא נשלח. נסו שוב בעוד רגע.')}</span>{/if}
        {/if}
      {:else}
        <p role="status">{tr('Nothing in the classes is close enough to answer this from.', 'אין בשיעורים דבר קרוב דיו כדי לענות על כך.')}</p>
        {#if page}<p class="note">{tr('Not every class can be searched inside yet. Try other words, or', 'עדיין אי אפשר לחפש בתוך כל השיעורים. נסו מילים אחרות, או')} <a href={`/search?q=${encodeURIComponent(q)}`}>{tr('search titles and teachers', 'חפשו בכותרות ובשמות מגידי השיעור')}</a>.</p>{/if}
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
        <!-- An answer that was written already costs nothing, and the Worker gives it also now. -->
        {#if now?.signed_in && q.length > 2}
          {#if failed === out}<p role="status">{tr('This question has no answer written yet.', 'לשאלה הזאת עוד לא נכתבה תשובה.')}</p>
          {:else}
            <p>{tr('If somebody already asked this, you can still have the answer.', 'אם מישהו כבר שאל את זה, עדיין אפשר לקבל את התשובה.')}</p>
            <button class="go" onclick={go} disabled={busy}>{busy ? tr('Looking…', 'בודק…') : tr('See if it was answered', 'לבדוק אם יש תשובה')}</button>
            {#if failed}<p role="status">{tr('That didn’t go through. Try again in a moment.', 'הבדיקה לא הצליחה. נסו שוב בעוד רגע.')}</p>{/if}
          {/if}
        {/if}
        {#if page}<p><a href={q ? `/search?q=${encodeURIComponent(q)}` : '/search'}>{tr('Search inside the classes', 'חיפוש בתוך השיעורים')}</a></p>{/if}
        <p class="own-ai">{tr('You can also ask in your own AI, such as Claude or ChatGPT, and it will look inside these classes for you.', 'אפשר גם לשאול ב-AI שלכם, כמו Claude או ChatGPT, והוא יחפש בשבילכם בתוך השיעורים.')} <a href={OWN_AI}>{tr('How to connect it', 'איך מחברים')}</a></p>
        {#if SITE.support_url && (out === 'day' || out === 'month')}<p class="support"><a href={SITE.support_url}>{tr('Help pay for more', 'עזרו לממן עוד')}</a></p>{/if}
        <!-- What everyone shares, support pays for; it gives nobody more of their own. Who wants that is asked whether they would pay for it, as in the app: nothing is sold yet. -->
        {#if out === 'user_day' || out === 'user_month'}<p class="support" data-testid="want-more"><strong>{tr('Want more?', 'רוצים עוד?')}</strong> {tr('We’re thinking of offering extra AI for a fee. It isn’t available yet, but if enough people want it, we’ll build it. Interested? Write to', 'אנו שוקלים להציע שימוש נוסף ב-AI בתשלום. זה עדיין לא קיים, אבל אם יהיו מספיק מעוניינים, נבנה את זה. מעוניינים? כתבו אל')} <a href={`mailto:${CONTACT}?subject=${encodeURIComponent('More AI')}`} dir="ltr">{CONTACT}</a>.</p>{/if}
      </div>
    {:else if signedOut}
      {#if page}
        <div class="do"><a class="go main" href={signIn}>{tr('Sign in to get an answer', 'להתחבר כדי לקבל תשובה')}</a> {@render noAi()}</div>
        <p class="note">{tr('Free, a few answers a day. Your question will be waiting when you come back.', 'ללא תשלום, כמה תשובות ביום. השאלה תחכה לכם כשתחזרו.')}</p>
      {:else}
        <a class="go" href={signIn}>{tr('Sign in for an answer with AI', 'להתחבר כדי לקבל תשובה של AI')}</a>
      {/if}
    {:else if now}
      <div class="do"><button class={['go', page && 'main']} onclick={go} disabled={busy}>{busy ? tr('Reading the classes…', 'קורא בשיעורים…') : page ? tr('Get an answer', 'לקבלת תשובה') : tr('Answer with AI', 'תשובה של AI')}</button>
      {#if page}{@render noAi()}{/if}
      {#if now.left && !busy}<span class="note">{tr(`${now.left.day} AI answers left today`, `נותרו ${now.left.day} תשובות AI היום`)}</span>{/if}</div>
      <p class="note">{tr('The question and its answer are saved for you for 30 days. You can delete them at any time.', 'השאלה והתשובה נשמרות עבורכם 30 יום. תוכלו למחוק אותן בכל עת.')}</p>
      {#if failed}<p class="note" role="status">{failed === 'short' ? tr('Ask in a few words more.', 'שאלו בעוד כמה מילים.') : tr('No answer came. Try again in a moment.', 'לא התקבלה תשובה. נסו שוב בעוד רגע.')}</p>{/if}
    {/if}
  </section>
{:else if page && known}
  <p class="ans" role="status">{tr('Answers are off right now. Search works as always.', 'התשובות אינן פעילות כעת. החיפוש פועל כרגיל.')} <a href={q ? `/search?q=${encodeURIComponent(q)}` : '/search'}>{tr('Search inside the classes', 'חיפוש בתוך השיעורים')}</a></p>
{/if}

<style>
  .ans {
    margin-block: var(--wa-space-m);
  }
  p {
    margin: 0;
  }
  .note {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .from {
    scroll-margin-block-start: 5rem;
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
  .do {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-xs);
    margin-block-end: var(--wa-space-2xs);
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
  .main {
    font-weight: var(--wa-font-weight-semibold);
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border-color: transparent;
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
</style>
