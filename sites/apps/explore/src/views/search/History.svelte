<!--
  "Your recent questions", under the empty box of /search and of /ask: what this visitor asked the AI in the last 30 days
  (docs/transcript-features.md#answers). A question opens its answer by being searched again. Nothing is shown of it to
  whoever has none.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { SITE } from '../../lib/config';
  import { formatCount } from '../../lib/format';
  import { tr, ui } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import Share from './Share.svelte';
  import { drop, type Saved } from './answer';

  let { list, to = '/search', all = $bindable(), opened, ongone, onempty, onopen, onlink }: {
    list: readonly Saved[];
    /** The page a question opens on. */
    to?: '/search' | '/ask';
    /** Whether all of them are shown; kept outside, so that Back comes to the list as it was. */
    all: boolean;
    /** The one that was opened, to come back to. */
    opened: number | null;
    /** Deleted: one, or with null all. */
    ongone: (id: number | null) => void;
    /** The last one is gone, and the focus has nowhere to stay. */
    onempty: () => void;
    onopen: (id: number) => void;
    /** The answer of this id was made public. */
    onlink: (id: number, link: string | null) => void;
  } = $props();

  const FEW = 3;
  const shown = $derived(all ? list : list.slice(0, FEW));
  const day = (at: number): string => new Date(at).toLocaleDateString(ui.lang === 'he' ? 'he' : 'en', { month: 'long', day: 'numeric' });

  let rows = $state<HTMLOListElement | null>(null);
  const focusRow = (k: number): void => rows?.querySelectorAll<HTMLElement>('a')[k]?.focus();
  onMount(() => {
    if (opened !== null) focusRow(shown.findIndex((x) => x.id === opened));
  });

  // --- deleting ------------------------------------------------------------
  let dialog = $state<HTMLDialogElement | null>(null);
  let target = $state.raw<Saved | 'all' | null>(null);
  let busy = $state(false);
  let failed = $state(false);
  let gone = $state(false);

  function confirm(what: Saved | 'all'): void {
    target = what;
    busy = failed = gone = false;
    dialog?.showModal();
  }
  async function remove(): Promise<void> {
    const what = target;
    if (!what || busy) return;
    busy = true;
    failed = false;
    const id = what === 'all' ? null : what.id;
    const ok = await drop(SITE.search!.host, id);
    busy = false;
    if (!ok) {
      failed = true;
      return;
    }
    const at = shown.findIndex((x) => x.id === id);
    dialog?.close();
    ongone(id);
    gone = true;
    await tick();
    if (list.length) focusRow(Math.min(Math.max(at, 0), shown.length - 1));
    else onempty();
  }
</script>

<div data-testid="history">
  <p class="vh" role="status">{gone ? tr('Deleted.', 'נמחק.') : ''}</p>
  {#if list.length}
    <section aria-labelledby="sx-history">
      <h2 id="sx-history">{tr('Your recent questions', 'השאלות האחרונות שלכם')}</h2>
      <p class="quiet">{tr('Each answer is kept for 30 days from when you asked.', 'כל תשובה נשמרת 30 יום מיום השאלה.')}{#if list.some((x) => x.link)}{' '}{tr('Public ones stay until you take them down.', 'תשובות ציבוריות נשארות עד שתסירו אותן.')}{/if}</p>
      <ol bind:this={rows}>
        {#each shown as x (x.id)}
          <li>
            <a href={`${to}?q=${encodeURIComponent(x.q)}`} onclick={() => onopen(x.id)}><span class="q"><bdi dir="auto">{x.q}</bdi></span><span class="quiet">{day(x.at)}{#if x.link}{' · '}{tr('Public', 'ציבורי')}{/if}</span></a>
            {#if x.paragraphs.length && !x.reported}<Share id={x.id} q={x.q} link={x.link ?? null} row {onlink} />{/if}
            <button class="bin" onclick={() => confirm(x)} aria-label={tr(`Delete the question: ${x.q}`, `מחיקת השאלה: ${x.q}`)}><Icon name="trash" /></button>
          </li>
        {/each}
      </ol>
      {#if shown.length < list.length}
        <button class="more" onclick={() => (all = true)}>{tr(`All ${formatCount(list.length, 'en')} questions`, `כל ${formatCount(list.length, 'he')} השאלות`)}</button>
      {:else if list.length > 1}
        <button class="more" onclick={() => confirm('all')}>{tr('Delete all', 'מחיקת הכול')}</button>
      {/if}
    </section>
  {/if}
  <dialog bind:this={dialog} aria-labelledby="sx-del" aria-describedby="sx-del-more" onclick={(e) => e.target === dialog && dialog?.close()}>
    <div class="in">
      <h2 id="sx-del">{target === 'all' ? tr('Delete all your questions and their answers?', 'למחוק את כל השאלות והתשובות שלכם?') : tr('Delete this question and its answer?', 'למחוק את השאלה ואת התשובה?')}</h2>
      {#if target && target !== 'all'}<p class="q"><bdi dir="auto">{target.q}</bdi></p>{/if}
      <p id="sx-del-more" class="quiet">{tr('They will be gone from the site and from the app.', 'הן יימחקו מהאתר ומהאפליקציה.')}{#if target === 'all' ? list.some((x) => x.link) : target?.link}{' '}{target === 'all' ? tr('Their public links will stop working too.', 'גם הקישורים הציבוריים שלהן יפסיקו לפעול.') : tr('The public link will stop working too.', 'גם הקישור הציבורי יפסיק לפעול.')}{/if}</p>
      {#if failed}<p role="alert">{tr('Not deleted. Try again in a moment.', 'המחיקה לא הצליחה. נסו שוב בעוד רגע.')}</p>{/if}
      <div class="do">
        <!-- svelte-ignore a11y_autofocus -->
        <button autofocus onclick={() => dialog?.close()}>{tr('Cancel', 'ביטול')}</button>
        <button class="del" onclick={remove} aria-disabled={busy}>{tr('Delete', 'מחיקה')}</button>
      </div>
    </div>
  </dialog>
</div>

<style>
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  p,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .vh {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .quiet {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  ol {
    margin-block-start: var(--wa-space-xs);
  }
  li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    margin: 0;
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  .bin {
    grid-column: 3;
  }
  li a {
    display: grid;
    padding-block: var(--wa-space-xs);
    color: inherit;
    text-decoration: none;
  }
  li a:hover .q {
    text-decoration: underline;
  }
  .q {
    display: -webkit-box;
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  button {
    width: auto;
    height: auto;
    min-width: 2.75rem;
    min-height: 2.75rem;
    margin: 0;
    padding: 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
    background: none;
    border: 0;
    box-shadow: none;
  }
  .more {
    padding: 0;
    color: var(--wa-color-text-link);
  }
  dialog {
    width: min(26rem, calc(100vw - 2rem));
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
    display: grid;
    gap: var(--wa-space-s);
    padding: var(--wa-space-l);
  }
  .in h2 {
    margin: 0;
  }
  .do {
    display: flex;
    justify-content: flex-end;
    gap: var(--wa-space-s);
  }
  .do button {
    padding-inline: var(--wa-space-m);
    color: var(--wa-color-text-normal);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .do .del {
    color: var(--wa-color-danger-on-loud);
    background: var(--wa-color-danger-fill-loud);
    border-color: transparent;
  }
</style>
