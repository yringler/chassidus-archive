<!--
  "Share" under a visitor's own answer (docs/transcript-features.md#shared). A link is for anybody who has it, so making
  one is confirmed first, with the question in full: it may say more about somebody than they mean to tell. The link is
  passed on by a second tap: a browser lets a page open its sharing only right after one. With `row` it is a button in the
  list of recent questions, and taking down is left to the answer itself.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { SITE } from '../../lib/config';
  import { tr } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { share, unshare } from './answer';

  let { id, q, link, row = false, onlink }: {
    id: number;
    q: string;
    /** Of its public page; null while there is none. */
    link: string | null;
    row?: boolean;
    onlink: (id: number, link: string | null) => void;
  } = $props();
  const title = $props.id();
  const host = SITE.search!.host;

  let dialog = $state<HTMLDialogElement | null>(null);
  let step = $state<'make' | 'pass' | 'down'>('make');
  let busy = $state(false);
  let failed = $state(false);
  let copied = $state(false);
  const native = typeof navigator.share === 'function';

  function open(what: typeof step): void {
    step = what;
    busy = failed = copied = false;
    dialog?.showModal();
  }
  async function make(): Promise<void> {
    if (busy) return;
    busy = true;
    failed = false;
    const mine = id;
    const made = await share(host, mine);
    busy = false;
    if (!made) failed = true;
    else {
      onlink(mine, made);
      step = 'pass';
    }
  }
  async function down(): Promise<void> {
    if (busy) return;
    busy = true;
    failed = false;
    const mine = id;
    const ok = await unshare(host, mine);
    busy = false;
    if (!ok) failed = true;
    else {
      dialog?.close();
      onlink(mine, null);
    }
  }
  async function pass(): Promise<void> {
    // Refused when they close it: nothing to say.
    if (link) await navigator.share({ title: q, text: q, url: link }).catch(() => {});
  }
  async function copy(): Promise<void> {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      copied = false;
    }
  }
</script>

<div class={['share', row && 'row']} data-testid={row ? 'share-row' : 'share'}>
  <button class="go" onclick={() => open(link ? 'pass' : 'make')} aria-label={row ? tr(`Share the answer to: ${q}`, `שיתוף התשובה על: ${q}`) : undefined}><Icon name="share" /> {#if !row}{tr('Share this answer', 'שיתוף התשובה')}{/if}</button>
  {#if link && !row}
    <span class="note">{tr('Public: anyone with the link can see it.', 'ציבורי: כל מי שיש לו הקישור יכול לראות.')}</span>
    <button class="plain" onclick={() => open('down')}>{tr('Take down', 'הסרה')}</button>
  {/if}
  <dialog bind:this={dialog} aria-labelledby={title} onclick={(e) => e.target === dialog && dialog?.close()}>
    <div class="in">
      {#if step === 'make'}
        <h2 id={title}>{tr('Make this answer public?', 'לפרסם את התשובה?')}</h2>
        <p class="q"><bdi dir="auto">{q}</bdi></p>
        <p>{tr('Anyone with the link will see your question, the answer and its classes, without your name. It stays up until you take it down.', 'כל מי שיש לו הקישור יראה את השאלה, את התשובה ואת השיעורים שלה, בלי שמכם. היא תישאר עד שתסירו אותה.')}</p>
        <p class="note">{tr('If the question says something private, don’t share it.', 'אם יש בשאלה משהו פרטי, אל תשתפו אותה.')}</p>
        {#if failed}<p role="alert">{tr('The link wasn’t made. Try again in a moment.', 'הקישור לא נוצר. נסו שוב בעוד רגע.')}</p>{/if}
        <div class="do">
          <button onclick={() => dialog?.close()}>{tr('Cancel', 'ביטול')}</button>
          <button class="yes" onclick={make} aria-disabled={busy}>{tr('Create link', 'יצירת קישור')}</button>
        </div>
      {:else if step === 'pass'}
        <h2 id={title}>{tr('Your link is ready', 'הקישור מוכן')}</h2>
        <input readonly value={link ?? ''} dir="ltr" aria-label={tr('The link', 'הקישור')} onfocus={(e) => e.currentTarget.select()} />
        <p class="note" role="status">{copied ? tr('Copied.', 'הועתק.') : ''}</p>
        <div class="do">
          <button onclick={() => dialog?.close()}>{tr('Close', 'סגירה')}</button>
          <button class={{ yes: !native }} onclick={copy}>{tr('Copy link', 'העתקת הקישור')}</button>
          {#if native}<button class="yes" onclick={pass}>{tr('Share', 'שיתוף')}</button>{/if}
        </div>
      {:else}
        <h2 id={title}>{tr('Take down this answer?', 'להסיר את התשובה?')}</h2>
        <p>{tr('The link will stop working for everyone you sent it to. Your own copy stays for 30 days from when you asked.', 'הקישור יפסיק לפעול אצל כל מי שקיבל אותו. העותק שלכם יישאר עד 30 יום מיום השאלה.')}</p>
        {#if failed}<p role="alert">{tr('Not taken down. Try again in a moment.', 'ההסרה לא הצליחה. נסו שוב בעוד רגע.')}</p>{/if}
        <div class="do">
          <button onclick={() => dialog?.close()}>{tr('Cancel', 'ביטול')}</button>
          <button class="del" onclick={down} aria-disabled={busy}>{tr('Take down', 'הסרה')}</button>
        </div>
      {/if}
    </div>
  </dialog>
</div>

<style>
  .share {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    margin-block: var(--wa-space-s);
  }
  .row {
    margin: 0;
  }
  p {
    margin: 0;
  }
  .note {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  button {
    width: auto;
    height: auto;
    min-height: 2.75rem;
    margin: 0;
    padding: 0 var(--wa-space-m);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-normal);
    background: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: none;
  }
  .go {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--wa-space-xs);
    font-size: var(--wa-font-size-m);
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border-color: transparent;
  }
  .row .go {
    min-width: 2.75rem;
    padding: 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
    background: none;
  }
  .plain {
    padding: 0;
    color: var(--wa-color-text-quiet);
    text-decoration: underline;
    border: 0;
  }
  dialog {
    width: min(28rem, calc(100vw - 2rem));
    padding: 0;
    color: var(--wa-color-text-normal);
    background: var(--wa-color-surface-raised);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    box-shadow: var(--wa-shadow-l);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
  }
  .in {
    box-sizing: border-box;
    width: 100%;
    display: grid;
    gap: var(--wa-space-s);
    padding: var(--wa-space-l);
  }
  h2 {
    margin: 0;
    font-size: var(--wa-font-size-m);
  }
  .q {
    font-weight: var(--wa-font-weight-semibold);
    overflow-wrap: anywhere;
  }
  input {
    width: 100%;
    margin: 0;
  }
  .do {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--wa-space-s);
  }
  .do .yes {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border-color: transparent;
  }
  .do .del {
    color: var(--wa-color-danger-on-loud);
    background: var(--wa-color-danger-fill-loud);
    border-color: transparent;
  }
</style>
