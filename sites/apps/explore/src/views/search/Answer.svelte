<!--
  "Answer with AI", above the results (docs/transcript-features.md#answers). Never by itself: it costs money, and the
  classes are what the page is for. Nothing is shown where there are no answers to be had.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { data } from '../../lib/data.svelte';
  import { formatTime } from '../../lib/format';
  import { tr, ui } from '../../lib/i18n.svelte';
  import { player } from '../../lib/player.svelte';
  import { recordingPage, SITE } from '../../lib/config';
  import { ask, back, report, status, type Answer, type Failure, type Status } from './answer';

  let { q }: { q: string } = $props();
  const host = SITE.search!.host;

  let now = $state.raw<Status | null>(null);
  let answer = $state.raw<Answer | null>(null);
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
      answer = failed = reported = null;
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
      answer = r.answer;
      if (now && r.answer.left) now = { ...now, left: r.answer.left };
    } else failed = r.error;
  }

  async function wrong(key: string): Promise<void> {
    const of = answer;
    const ok = await report(host, q, key);
    if (answer === of) reported = ok;
  }

  const signIn = $derived(`https://${SITE.accounts_host}/sign-in?to=${encodeURIComponent(`${location.origin}${location.pathname}?q=${encodeURIComponent(q)}`)}`);
  const out = $derived.by(() => {
    const why = failed ?? now?.why;
    return why === 'month' || why === 'day' || why === 'user_month' || why === 'user_day' ? why : null;
  });
  const when = $derived(out ? back(out, new Date()).toLocaleString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric' }) : '');
  const signedOut = $derived(failed === 'signin' || now?.signed_in === false);
  const source = (n: number) => answer?.sources[n - 1];
  function play(n: number): void {
    const s = source(n);
    const o = s && data.ordinalOf(s.id);
    if (s && o !== undefined) player.from(o, s.s);
  }
</script>

{#if now}
  <section class="ans" data-testid="answer" aria-label={tr('Answer with AI', 'תשובה של AI')} aria-busy={busy}>
    {#if answer}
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
        {#if reported}
          <p class="note" role="status">{tr('Reported. Thank you.', 'הדיווח נשלח. תודה.')}</p>
        {:else if answer.key}
          {@const key = answer.key}
          <button class="wrong" onclick={() => wrong(key)}>{tr('Report this answer', 'דיווח על התשובה')}</button>
          {#if reported === false}<span class="note" role="status">{tr('That didn’t go through. Try again in a moment.', 'הדיווח לא נשלח. נסו שוב בעוד רגע.')}</span>{/if}
        {/if}
      {:else}
        <p role="status">{tr('Nothing in the classes is close enough to answer this from.', 'אין בשיעורים דבר קרוב דיו כדי לענות על כך.')}</p>
      {/if}
    {:else if out}
      <p class="note" role="status">
        {#if out === 'month' || out === 'day'}{tr(`AI answers are used up for now. They are back on ${when}. Search works as always.`, `תשובות ה-AI נוצלו לעת עתה. הן יחזרו ב־${when}. החיפוש פועל כרגיל.`)}
        {:else}{tr(`You have used your AI answers for now. You get more on ${when}. Search works as always.`, `ניצלתם את תשובות ה-AI שלכם לעת עתה. תקבלו עוד ב־${when}. החיפוש פועל כרגיל.`)}{/if}
      </p>
    {:else if signedOut}
      <a class="go" href={signIn}>{tr('Sign in for an answer with AI', 'להתחבר כדי לקבל תשובה של AI')}</a>
    {:else}
      <button class="go" onclick={go} disabled={busy}>{busy ? tr('Reading the classes…', 'קורא בשיעורים…') : tr('Answer with AI', 'תשובה של AI')}</button>
      {#if now.left && !busy}<span class="note">{tr(`${now.left.day} left today`, `נותרו ${now.left.day} היום`)}</span>{/if}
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
