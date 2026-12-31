<!--
  A public playlist (docs/transcript-features.md#playlists), for somebody who was sent its link and may never have been
  here: the topic, that AI chose the parts, and one button that plays them all. Only saving it asks them to sign in.
-->
<svelte:options css="injected" />
<script lang="ts">
  import type { LangCode, TextPair } from '@tlt/data/types';
  import { SETTING_WORDS, setNotesMode } from '@tlt/ui/notes-setting';
  import { ai } from '../../lib/ai.svelte';
  import { recordingPage, SITE, WEB_APP_PLAYLISTS } from '../../lib/config';
  import { data } from '../../lib/data.svelte';
  import { formatTime } from '../../lib/format';
  import { nameOf, tr } from '../../lib/i18n.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { player } from '../../lib/player.svelte';
  import type { ViewProps } from '../../lib/view';
  import { reportPlaylist, saveShared, sharedPlaylist, type SharedPlaylist } from './playlist';

  let { route }: ViewProps = $props();
  void data.load('index', 'speakers').catch(() => {});

  const host = SITE.search!.host;
  const slug = $derived(route.params['slug'] ?? '');
  const off = $derived(ai.mode === 'off');
  /** Null: there is none. */
  let list = $state.raw<SharedPlaylist | null | undefined>(undefined);
  let failed = $state(false);
  let reported = $state<boolean | null>(null);
  let saving = $state<'no' | 'busy' | 'saved' | 'failed'>('no');
  let again = $state(0);

  /** That the visitor pressed Save before they went to sign in: it is saved when they are back, and by nothing else. */
  const PENDING = 'tlt:save-playlist';

  $effect(() => {
    void again;
    let stale = false;
    list = undefined;
    failed = false;
    reported = null;
    saving = 'no';
    const mine = slug;
    sharedPlaylist(host, mine).then((x) => {
      if (stale) return;
      list = x;
      if (x && sessionStorage.getItem(PENDING) === mine) {
        sessionStorage.removeItem(PENDING);
        void save(false);
      }
    }, () => void (stale || (failed = true)));
    return () => (stale = true);
  });

  async function save(signIn = true): Promise<void> {
    saving = 'busy';
    const r = await saveShared(host, slug);
    if (r === 'signin' && signIn && SITE.accounts_host) {
      sessionStorage.setItem(PENDING, slug);
      location.assign(`https://${SITE.accounts_host}/sign-in?to=${encodeURIComponent(`${location.origin}/p/${slug}`)}`);
      return;
    }
    // Back from there without signing in: as it was.
    saving = r === 'signin' ? 'no' : r;
  }

  const words = (t: TextPair): string => tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '');
  const LANG: Record<LangCode, [string, string]> = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] };
  const minutes = $derived(Math.max(1, Math.round((list?.parts ?? []).reduce((n, p) => n + p.e - p.s, 0) / 60)));
  const here = $derived(player.parts?.key === slug ? player.parts : null);
  const playing = $derived(player.state === 'playing' || player.state === 'loading');

  function play(at: number): void {
    if (list) void player.playParts({ key: slug, title: list.topic, parts: list.parts.map((p) => ({ id: p.id, s: p.s, e: p.e, title: words(p.title) })) }, at);
  }
</script>

<div class="playlist" data-testid="playlist">
  {#if off}
    <p>{tr('AI chose what is in this playlist, and AI notes are off.', 'את הקטעים ברשימה הזאת בחר AI, וסיכומי ה-AI כבויים.')} <button class="plain" onclick={() => setNotesMode('line', SITE.ui)}>{tr(...SETTING_WORDS.turnOn)}</button></p>
  {:else if failed}
    <p role="alert">{tr('The playlist didn’t load.', 'רשימת ההשמעה לא נטענה.')} <button class="plain" onclick={() => again++}>{tr('Try again', 'לנסות שוב')}</button></p>
  {:else if list === null}
    <h1>{tr('This playlist isn’t here', 'רשימת ההשמעה הזאת אינה כאן')}</h1>
    <p>{tr('It was taken down, or part of the link is missing. The classes are still here to hear.', 'היא הוסרה, או שחסר חלק מהקישור. השיעורים עצמם עדיין כאן.')}</p>
    <nav class="do" aria-label={tr('Where to go next', 'להמשיך מכאן')}><a class="go main" href="/browse">{tr('Browse the classes', 'עיון בשיעורים')}</a></nav>
  {:else if list}
    <p class="quiet">{tr('Parts of recorded classes, one after another, on', 'קטעים משיעורים מוקלטים, זה אחר זה, בנושא')}</p>
    <h1><bdi>{list.topic}</bdi></h1>
    <p>{tr(`${list.parts.length} parts`, `${list.parts.length} קטעים`)}{' · '}{tr(`${minutes} min`, `${minutes} דק׳`)}{' · '}{[...new Set(list.parts.map((p) => p.lang))].map((l) => tr(...LANG[l])).join(', ')}</p>
    <div class="do">
      <button class="go main" onclick={() => (here ? player.toggle() : play(0))} data-testid="play-all">
        <Icon name={here && playing ? 'pause' : 'play'} /> <span>{here ? (playing ? tr('Pause', 'השהיה') : tr('Go on', 'להמשיך')) : tr('Play', 'השמעה')}</span>
      </button>
    </div>
    <p class="notice" role="note">{tr('AI chose these parts and wrote their titles, from AI notes on the classes. It can be mistaken: the class itself is the authority.', 'AI בחר את הקטעים וכתב את כותרותיהם, לפי סיכומי AI של השיעורים. ייתכנו טעויות: השיעור עצמו הוא המקור.')}</p>
    <ol>
      {#each list.parts as p, k (`${p.id}:${p.i}`)}
        {@const o = data.ordinalOf(p.id)}
        {@const row = o === undefined ? null : data.row(o)}
        {@const on = here?.at === k}
        <li aria-current={on ? 'true' : undefined}>
          {#if data.index && !row}
            <p dir="auto">{words(p.title)}</p>
            <p class="quiet">{tr('This recording is no longer here.', 'ההקלטה הזאת כבר אינה כאן.')}</p>
          {:else}
            <button class="part" onclick={() => (on ? player.toggle() : play(k))}>
              <span class="n"><Icon name={on && playing ? 'pause' : 'play'} /></span>
              <span><span class="t"><bdi>{words(p.title)}</bdi></span>
                <span class="quiet">{#if row}<bdi>{nameOf(data.speaker(row.sp))}</bdi>{' · '}{/if}{tr(...LANG[p.lang])}{' · '}<bdi dir="ltr">{formatTime(p.e - p.s)}</bdi></span></span>
            </button>
            <a class="whole" href={recordingPage(p.id, p.s)}>{tr('Whole class', 'השיעור המלא')}</a>
          {/if}
        </li>
      {/each}
    </ol>

    <section>
      <h2>{tr('Want more on this?', 'רוצים עוד בנושא?')}</h2>
      {#if saving === 'saved'}
        <p role="status">{tr('Saved to your playlists. They are in our app, on the Search tab. Sign in there with the same email to hear it, and tap “Another playlist” for more.', 'נשמרה ברשימות ההשמעה שלכם. הן באפליקציה שלנו, בלשונית החיפוש. התחברו שם עם אותו האימייל כדי לשמוע אותה, ולחצו על ״רשימה נוספת״ כדי לקבל עוד.')}</p>
        <div class="do"><a class="go main" href={WEB_APP_PLAYLISTS}>{tr('Open my playlists', 'לרשימות ההשמעה שלי')}</a></div>
      {:else}
        <p>{tr('Save this playlist as your own, and get other ones on the same topic, without the parts you were given already. It’s free. You sign in with your email.', 'שמרו את הרשימה הזאת כשלכם, וקבלו עוד רשימות באותו נושא, בלי הקטעים שכבר קיבלתם. בחינם. מתחברים עם כתובת אימייל.')}</p>
        <div class="do"><button class="go" disabled={saving === 'busy'} onclick={() => save()}>{saving === 'busy' ? tr('Saving…', 'שומר…') : tr('Save and get more', 'לשמור ולקבל עוד')}</button></div>
        {#if saving === 'failed'}<p role="alert">{tr('It wasn’t saved. Try again in a moment.', 'היא לא נשמרה. נסו שוב בעוד רגע.')}</p>{/if}
      {/if}
    </section>
    <p class="quiet">
      {#if reported}<span role="status">{tr('Reported. Thank you. We’ll look into it.', 'הדיווח נשלח. תודה. נבדוק את הדבר.')}</span>
      {:else}
        {tr('Something mistaken, or that shouldn’t be here?', 'משהו לא נכון, או שלא אמור להיות כאן?')}
        <button class="plain" onclick={async () => (reported = await reportPlaylist(host, slug))}>{tr('Report this playlist', 'דיווח על רשימת ההשמעה')}</button>
        {#if reported === false}<span role="status">{tr('That didn’t go through. Try again in a moment.', 'הדיווח לא נשלח. נסו שוב בעוד רגע.')}</span>{/if}
      {/if}
    </p>
  {:else}
    <p aria-busy="true" class="quiet">{tr('Loading…', 'טוען…')}</p>
  {/if}
</div>

<style>
  .playlist {
    max-width: 46rem;
    margin-inline: auto;
  }
  h1 {
    margin: 0 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-xl);
    overflow-wrap: anywhere;
  }
  h2 {
    margin: 0 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-l);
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
  .do {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-s);
    margin-block: var(--wa-space-m);
  }
  .go {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-xs);
    width: auto;
    height: auto;
    min-height: 2.75rem;
    margin: 0;
    padding-inline: var(--wa-space-m);
    color: var(--wa-color-text-normal);
    text-decoration: none;
    background: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: none;
  }
  .main {
    font-weight: var(--wa-font-weight-semibold);
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border-color: transparent;
  }
  ol {
    margin: var(--wa-space-m) 0 var(--wa-space-l);
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--wa-space-s);
    margin: 0;
    padding-block: var(--wa-space-2xs);
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  li[aria-current] {
    background: var(--wa-color-brand-fill-quiet);
  }
  .part {
    display: grid;
    flex: 1 1 16rem;
    grid-template-columns: 2rem minmax(0, 1fr);
    align-items: center;
    justify-items: start;
    height: auto;
    min-height: 2.75rem;
    margin: 0;
    padding: var(--wa-space-2xs);
    font: inherit;
    color: inherit;
    text-align: start;
    white-space: normal;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .part > span:last-child > * {
    display: block;
  }
  .t {
    font-weight: var(--wa-font-weight-semibold);
  }
  .n {
    color: var(--wa-color-brand-on-quiet);
  }
  .whole {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding-inline: var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
  }
  /* Under its part, where it doesn't fit beside it. */
  @media (max-width: 36rem) {
    .whole {
      margin-inline-start: 2rem;
    }
  }
  section {
    margin-block-end: var(--wa-space-m);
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
