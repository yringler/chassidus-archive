<!--
  Search inside classes (docs/transcript-features.md#search): moments grouped by recording, each playing from its own
  second, with the people, sefarim and series of that name above them. The whole state is the query string: `q`, `kind`,
  `sp`, `language`, `se`. While no class notes are published, or with the "AI notes" setting off, only names and titles
  are searched.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { untrack } from 'svelte';
  import type { EntityHit } from '@tlt/data-client';
  import { NotesSearch, entriesOf, sortClasses, type NoteEntry, type NotesFound } from '@tlt/data/notes-search';
  import type { LangCode, Ordinal, RecordingNotes, TextPair } from '@tlt/data/types';
  import { MOMENT_KIND, NOTES_WORDS as W, notice } from '@tlt/ui/notes';
  import { SETTING_WORDS, setNotesMode } from '@tlt/ui/notes-setting';
  import type { ViewProps } from '../../lib/view';
  import { ai } from '../../lib/ai.svelte';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { player } from '../../lib/player.svelte';
  import { router } from '../../lib/router.svelte';
  import { nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl, CONTACT, NOTES_BASE, recordingPage, SITE } from '../../lib/config';
  import { formatCount, formatTime } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import Answer from './Answer.svelte';
  import History from './History.svelte';
  import { savedFor, savedList, withSaved, type Saved } from './answer';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import { KIND_KEYS, KINDS, FIRST, MOST, ROWS, STEP, entityHref, narrow, type Choice, type Facts, type KindKey } from './model';

  let { route }: ViewProps = $props();
  void data.load('index', 'speakers', 'subjects', 'series').catch(() => {});

  const q = $derived(route.query.get('q')?.trim() ?? '');
  const by = $derived.by(() => {
    const k = route.query.get('kind') as KindKey | null;
    const l = route.query.get('language');
    const sp = route.query.get('sp');
    return { kind: k && KIND_KEYS.includes(k) ? k : null, sp: sp ? Number(sp) : null, l: l === 'he' || l === 'yi' || l === 'en' ? (l as LangCode) : null, se: route.query.get('se') };
  });
  const n = (x: number) => formatCount(x, ui.lang);
  const words = (t: TextPair | null) => (t ? tr(t[0] ?? t[1] ?? '', t[1] ?? t[0] ?? '') : '');

  // --- the search ------------------------------------------------------------
  const file = <T,>(name: string): Promise<T> =>
    fetch(`${NOTES_BASE}${name}?b=${data.build ?? ''}`).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));
  const search = new NotesSearch((f) => file(`search/${f}`), SITE.search && `https://${SITE.search.host}`);

  let found = $state.raw<NotesFound | null>(null);
  /** Without an index there is nothing inside classes to search yet. */
  let none = $state(false);
  let failed = $state(false);
  /** How many recordings can be searched inside so far, of how many. */
  let covered = $state.raw<{ n: number; of: number } | null>(null);
  const share = $derived(covered?.of ? Math.min(100, Math.max(1, Math.floor((covered.n / covered.of) * 100))) : null);
  let names = $state.raw<EntityHit[]>([]);
  let titles = $state.raw<{ total: number; rows: readonly Ordinal[] }>({ total: 0, rows: [] });
  let busy = $state(false);
  let step = $state(1);

  /** What is marked `data-ai-part` is hidden by the site's CSS; nothing is loaded for it either. */
  const off = $derived(ai.mode === 'off');
  $effect(() => {
    if (!data.build || off) return;
    search.index().then((x) => (covered = { n: x.ids.length, of: x.of ?? 0 }), () => (none = true));
  });
  $effect(() => {
    const text = q;
    if (!data.build) return;
    let stale = false;
    step = 1;
    failed = false;
    if (!text) {
      found = null;
      names = [];
      titles = { total: 0, rows: [] };
      return;
    }
    busy = true;
    const inside = none || off ? Promise.resolve() : search.find(text).then((r) => void (stale || (found = r)), () => void (stale || none || (failed = true)));
    const named = engine.entities(text, 4).then((r) => void (stale || (names = r)));
    const titled = engine.query({ text, limit: 10 }).then((r) => void (stale || (titles = { total: r.total, rows: r.rows })));
    void Promise.allSettled([inside, named, titled]).then(() => stale || (busy = false));
    return () => (stale = true);
  });
  $effect(() => {
    void by;
    step = 1;
  });

  const facts = (id: string): Facts | null => {
    const x = data.index;
    const o = data.ordinalOf(id);
    return !x || o === undefined ? null : { sp: x.sp[o] ?? null, l: x.l[o] ?? null, se: x.se[o] ?? null };
  };
  const res = $derived(found && data.index ? narrow(found.classes, by, facts) : null);
  const classes = $derived(res ? (by.kind ? sortClasses([...res.classes]) : res.classes) : []);
  /** A longer list is divided by teacher, then by series; one that neither divides goes on. */
  const split = $derived(classes.length <= MOST || !res ? null : by.sp === null && res.speakers.length > 1 ? 'sp' : by.se === null && res.series.length > 1 ? 'se' : null);
  const most = $derived(split ? MOST : classes.length);
  const shown = $derived(classes.slice(0, Math.min(FIRST + (step - 1) * STEP, most)));

  // --- what this visitor asked the AI before --------------------------------------
  const answers = SITE.search !== null && SITE.accounts_host !== null;
  let saved = $state.raw<Saved[]>([]);
  let allSaved = $state(false);
  /** The question that was opened from the list: its answer takes the focus, and on the way back its row does. */
  let opened = $state<number | null>(null);
  $effect(() => {
    if (answers && !off) void savedList(SITE.search!.host).then((x) => (saved = x));
  });
  // While another search runs, `found` is still the one before.
  const meant = $derived(q && !off && !busy ? found?.meant ?? null : null);
  /** All the classes on that parsha or day, also those that can't be searched inside yet. */
  const onIt = $derived(meant && data.subjects ? data.subjects.filter((s) => (s.total?.recordings ?? s.canonical) > 0 && meant.sids.includes(s.sid)) : []);
  /** An answer about "this week's parsha" is saved under the parsha's name. */
  const mine = $derived(q ? savedFor(q, saved) ?? (meant && savedFor(meant.q, saved)) : null);

  // --- the texts of the classes on screen ---------------------------------------
  interface Loaded {
    rough: boolean;
    entries: NoteEntry[];
  }
  let loaded = $state.raw(new Map<string, Loaded>());
  const asked = new Set<string>();
  $effect(() => {
    for (const c of shown) {
      if (asked.has(c.id)) continue;
      asked.add(c.id);
      file<RecordingNotes>(`${encodeURIComponent(c.id)}.json`).then(
        (x) => (loaded = new Map(loaded).set(c.id, { rough: x.rough, entries: entriesOf(x) })),
        () => asked.delete(c.id),
      );
    }
  });
  let whole = $state.raw(new Set<string>());

  // --- controls -------------------------------------------------------------------
  let input = $state<HTMLInputElement | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!route.query.get('q') && untrack(() => opened) === null) input?.focus({ preventScroll: true });
  });
  function typed(now = false): void {
    opened = null;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const v = input?.value.trim() ?? '';
      if (v !== q) router.updateQuery({ q: v || null, kind: null, sp: null, language: null, se: null });
    }, now ? 0 : 300);
  }
  const link = (patch: Record<string, string>): string => {
    const p = new URLSearchParams(route.query);
    for (const [k, v] of Object.entries(patch)) p.set(k, v);
    return `${route.path}?${p}`;
  };
  const LANG: Record<LangCode, [string, string]> = { he: ['Hebrew audio', 'שמע בעברית'], yi: ['Yiddish audio', 'שמע באידיש'], en: ['English audio', 'שמע באנגלית'] };
  /** The Rebbe first, then the teachers as they were. */
  const byRebbe = <T extends { v: number },>(l: readonly T[]): T[] => [...l].sort((a, b) => data.rebbeFirst(a.v, b.v));
  const speaker = (id: number) => nameOf(data.speaker(id)) || tr('No teacher listed', 'ללא שם מגיד');
  const series = (id: string) => data.seriesOf(id)?.name || id;
  const chips = $derived(names.flatMap((h) => { const href = entityHref(h.entity, (i) => data.subjects?.[i]); return href ? [{ href, h }] : []; }));
  const kindOf = (e: NoteEntry) => (e.kind === 'part' ? '' : e.kind === 'ask' ? tr('Question', 'שאלה') : e.kind === 'class' ? tr('The whole class', 'השיעור כולו') : tr(...MOMENT_KIND[e.kind]));
  function onlink(id: number, link: string | null): void {
    saved = saved.map((x) => (x.id === id ? { ...x, link } : x));
  }
</script>

{#snippet pickOne(key: string, label: string, all: string, now: string | null, list: Choice<string | number>[], name: (v: never) => string)}
  {#if list.length > 1 || now !== null}
    <label><span class="wa-vh">{label}</span>
      <select value={now ?? ''} onchange={(e) => router.updateQuery({ [key]: e.currentTarget.value || null })} data-filter={key}>
        <option value="">{all}</option>
        {#each list as c (c.v)}<option value={String(c.v)}>{name(c.v as never)} ({n(c.moments)})</option>{/each}
      </select>
    </label>
  {/if}
{/snippet}

<div class="sx" data-testid="search" data-busy={busy}>
  <h1>{tr('Search', 'חיפוש')}</h1>
  <form role="search" onsubmit={(e) => { e.preventDefault(); typed(true); }}>
    <input bind:this={input} type="search" name="q" value={q} oninput={() => typed()} autocomplete="off"
      aria-label={off ? tr('Search', 'חיפוש') : tr('Search inside classes', 'חיפוש בתוך השיעורים')} placeholder={off ? tr('A title, a teacher, a sefer', 'כותרת, מגיד שיעור, ספר') : tr('An idea, a story, a question', 'רעיון, סיפור, שאלה')} />
  </form>
  {#if answers && !q}
    <div data-ai-part>
      <History list={saved} bind:all={allSaved} {opened} onopen={(id) => (opened = id)} onempty={() => input?.focus()}
        ongone={(id) => (saved = id === null ? [] : saved.filter((x) => x.id !== id))} {onlink} />
    </div>
  {/if}
  {#if covered}
    <div class="cover" data-ai-part data-testid="search-cover">
      {#if share === null}
        <p class="quiet">{tr(`Searches inside ${n(covered.n)} recordings; the rest by title.`, `החיפוש הוא בתוך ${n(covered.n)} הקלטות; בשאר לפי הכותרת.`)}</p>
      {:else}
        <p class="quiet">{tr(`Searches inside ${n(covered.n)} of ${n(covered.of)} recordings so far (${share}%), and finds the rest by title.`, `החיפוש הוא בתוך ${n(covered.n)} מתוך ${n(covered.of)} הקלטות עד כה (${share}%), ובשאר לפי הכותרת.`)}</p>
        <div class="bar" aria-hidden="true"><span style:width={`${share}%`}></span></div>
        {#if !q}
          <p class="quiet">{tr('Each class has to be prepared before it can be searched inside. We add more every week, and it will take a few months until all of them are in.', 'צריך להכין כל שיעור לפני שאפשר לחפש בתוכו. בכל שבוע מתווספים עוד, וייקח כמה חודשים עד שכולם יהיו כאן.')}</p>
          <p class="quiet help">{tr('Preparing them costs money.', 'ההכנה עולה כסף.')} {#if SITE.support_url}<a href={SITE.support_url}>{tr('Help it go faster', 'עזרו לזרז אותה')}</a>.{/if} {tr('To ask about helping, write to', 'לשאלות על עזרה במימון, כתבו אל')} <a href={`mailto:${CONTACT}`} dir="ltr">{CONTACT}</a>.</p>
        {/if}
      {/if}
    </div>
  {/if}

  <p class="quiet" data-ai-off>{tr('AI notes are off', 'סיכומי ה-AI כבויים')} · <button class="more" onclick={() => setNotesMode('line', SITE.ui)}>{tr(...SETTING_WORDS.turnOn)}</button></p>

  {#if chips.length}
    <ul class="chips" aria-label={tr('People, sefarim and series', 'אנשים, ספרים וסדרות')}>
      {#each chips as c (c.href)}<li><a href={c.href}><bdi dir="auto">{pick(c.h.entity)}</bdi> <span class="quiet">{n(c.h.entity.r)}</span></a></li>{/each}
    </ul>
  {/if}

  {#if q}
    <p role="status" class="sum">
      {#if !off && res && classes.length}
        <strong>{tr(`${n(res.moments)} moments in ${n(classes.length)} classes`, `${n(res.moments)} קטעים ב־${n(classes.length)} שיעורים`)}</strong>
      {:else if !off && failed}
        {tr('Search inside classes is not available right now.', 'החיפוש בתוך השיעורים אינו זמין כעת.')}
      {:else if busy}
        {tr('Searching…', 'מחפש…')}
      {:else if (off || found) && !titles.total && !chips.length}
        {tr('Nothing found. Try fewer words.', 'לא נמצא דבר. נסו פחות מילים.')}
      {:else if !off && found}
        {tr('Nothing found inside classes.', 'לא נמצא דבר בתוך השיעורים.')}
      {/if}
      {#if !off && res && classes.length && found?.partial}<span class="quiet">{tr('No place has all the words. These have the most of them.', 'אין קטע שיש בו כל המילים. באלה יש רוב המילים.')}</span>{' '}{/if}
      {#if !off && res && classes.length && found?.meaning}<span class="quiet">{tr('Nearest in meaning first. Put it in quotes to search by the words alone.', 'הקרובים בתוכנם תחילה. לחיפוש לפי המילים בלבד, כתבו בתוך מירכאות.')}</span>{' '}{/if}
      {#if !off && found?.common.length && !found.meaning}<span class="quiet">{tr('Too common to search:', 'שכיח מכדי לחפש:')} <bdi>{found.common.join(', ')}</bdi></span>{/if}
    </p>
  {/if}

  {#if meant}
    <p class="quiet" data-testid="meant">{tr('Searched for:', 'החיפוש היה על:')} <bdi dir="auto">{meant.q}</bdi>{#if meant.israel !== null}{' '}{meant.israel ? tr('(as read in Israel)', '(לפי הקריאה בארץ ישראל)') : tr('(as read outside Israel)', '(לפי הקריאה בחוץ לארץ)')}{/if}{#each onIt as s (s.sid)}{' · '}<a href={`/browse?${s.facet}=${encodeURIComponent(s.slug)}`}>{tr(`All ${n((s.total?.recordings ?? s.canonical))} recordings on ${pick({ he: s.label_he, en: s.label_en })}`, `כל ${n((s.total?.recordings ?? s.canonical))} ההקלטות על ${pick({ he: s.label_he, en: s.label_en })}`)}</a>{/each}</p>
  {/if}

  {#if answers && !off && q && (mine || (res && found?.total && found.meaning))}
    <div data-ai-part>
      <Answer {q} saved={mine} focus={opened !== null && opened === mine?.id} onsaved={(x) => (saved = withSaved(x, saved))}
        {onlink}
        onreported={(key) => (saved = saved.map((x) => (x.key === key ? { ...x, reported: true, link: null } : x)))} />
    </div>
  {/if}

  {#if res && found?.total}
    <div data-ai-part>
    <div class="filters">
      {@render pickOne('kind', tr('Kind', 'סוג'), tr('All kinds', 'כל הסוגים'), by.kind, res.kinds, (k: KindKey) => tr(KINDS[k].label[0], KINDS[k].label[1]))}
      {@render pickOne('sp', tr('Teacher', 'מגיד שיעור'), tr('All teachers', 'כל מגידי השיעור'), by.sp === null ? null : String(by.sp), byRebbe(res.speakers), speaker)}
      {@render pickOne('language', tr('Audio language', 'שפת השמע'), tr('All languages', 'כל השפות'), by.l, res.langs, (l: LangCode) => tr(...LANG[l]))}
      {#if by.se}<button class="off" onclick={() => router.updateQuery({ se: null })}><bdi dir="auto">{series(by.se)}</bdi> ✕</button>{/if}
    </div>
    <p class="by" role="note">{tr(...notice().short)} <a href={archiveUrl('/about#ai-notes')}>{tr(...W.about)}</a></p>
    <ol class="list">
      {#each shown as c (c.id)}
        {@const o = data.ordinalOf(c.id)}
        {@const row = o === undefined ? null : data.row(o)}
        {@const x = loaded.get(c.id)}
        {#if row && o !== undefined}
          <li class="cls" data-id={c.id}>
            <h2><a href={recordingPage(c.id)} dir="auto">{row.title}</a></h2>
            <p class="quiet meta">{#if row.sp !== null}<bdi dir="auto">{speaker(row.sp)}</bdi>{/if}{#if row.l}{' · '}{tr(...LANG[row.l as LangCode])}{/if}{#if x?.rough}{' · '}{tr('poor transcript', 'תמלול ירוד')}{/if}</p>
            <ul>
              {#each whole.has(c.id) ? c.hits : c.hits.slice(0, ROWS) as h (h.i)}
                {@const e = x?.entries[h.i]}
                {@const next = e && x ? Math.min(...x.entries.filter((y) => y.s > e.s).map((y) => y.s)) : 0}
                <li class="hit" aria-current={e && player.now?.id === c.id && player.time >= e.s - 0.5 && player.time < next ? 'true' : undefined}>
                  {#if e}
                    <button class="go" onclick={() => player.from(o, e.s)} data-at={e.s}>
                      <span class="t"><Icon name="play" /><span dir="ltr">{formatTime(e.s)}</span></span>
                      <span dir="auto" class="w">{#if kindOf(e)}<small>{kindOf(e)}</small>{' '}{/if}{words(e.title)}</span>
                    </button>
                    {#if words(e.gist)}
                      <details><summary aria-label={tr('What is said there', 'מה נאמר שם')}></summary><p dir="auto">{words(e.gist)}</p></details>
                    {/if}
                  {:else}<span class="wait" aria-hidden="true"></span>{/if}
                </li>
              {/each}
            </ul>
            {#if c.hits.length > ROWS && !whole.has(c.id)}
              <button class="more" onclick={() => (whole = new Set(whole).add(c.id))}>{tr(`All ${n(c.hits.length)} in this class`, `כל ${n(c.hits.length)} הקטעים בשיעור זה`)}</button>
            {/if}
          </li>
        {/if}
      {/each}
    </ol>
    {#if shown.length < most}
      <button class="more next" onclick={() => step++} data-testid="search-more">{tr('Show more classes', 'עוד שיעורים')}</button>
    {:else if split}
      <section class="split" aria-labelledby="sx-split">
        <h2 id="sx-split">{split === 'sp' ? tr(`These are the best ${MOST} classes. All of them, by teacher`, `אלה ${MOST} השיעורים המתאימים ביותר. כולם, לפי מגיד השיעור`) : tr(`These are the best ${MOST} classes. All of them, by series`, `אלה ${MOST} השיעורים המתאימים ביותר. כולם, לפי סדרה`)}</h2>
        <ul>
          {#each split === 'sp' ? byRebbe(res.speakers) : res.series as c (c.v)}
            <li><a href={link(split === 'sp' ? { sp: String(c.v) } : { se: String(c.v) })}><bdi dir="auto">{split === 'sp' ? speaker(c.v as number) : series(c.v as string)}</bdi></a> <span class="quiet">{n(c.classes)}</span></li>
          {/each}
        </ul>
      </section>
    {/if}
    </div>
  {/if}

  {#if titles.total}
    <section aria-labelledby="sx-titles">
      <h2 id="sx-titles"><a href={`/browse?q=${encodeURIComponent(q)}`}>{tr(`${n(titles.total)} ${titles.total === 1 ? 'recording' : 'recordings'} by title`, `${n(titles.total)} הקלטות לפי הכותרת`)}</a></h2>
      {#if off || !classes.length}{#each titles.rows as o (o)}<RecordingRow {o} />{/each}{/if}
    </section>
  {/if}
</div>

<style>
  .sx {
    max-width: 52rem;
    margin-inline: auto;
  }
  h1 {
    margin: 0 0 var(--wa-space-s);
    font-size: var(--wa-font-size-xl);
  }
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  p,
  ul,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    margin: 0;
  }
  input {
    width: 100%;
    height: 3rem;
    padding-inline: var(--wa-space-m);
  }
  .quiet {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }
  .cover {
    display: grid;
    gap: var(--wa-space-2xs);
    margin-block-start: var(--wa-space-xs);
  }
  .bar {
    height: 0.375rem;
    overflow: hidden;
    background: var(--wa-color-neutral-fill-normal);
    border-radius: var(--wa-border-radius-pill);
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--wa-color-brand-fill-loud);
    border-radius: inherit;
  }
  /* Its store allows the family app no request for money. */
  :global(html.tlt-family) .help {
    display: none;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    margin-block: var(--wa-space-s);
  }
  .chips a {
    display: block;
    padding: var(--wa-space-2xs) var(--wa-space-s);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    text-decoration: none;
  }
  .sum {
    margin-block: var(--wa-space-m) var(--wa-space-xs);
  }
  .filters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 13rem));
    align-items: center;
    gap: var(--wa-space-xs);
    margin-block-end: var(--wa-space-xs);
  }
  .filters label {
    min-width: 0;
    margin: 0;
  }
  .filters select {
    width: 100%;
    height: 2.75rem;
    margin: 0;
    padding-inline: var(--wa-space-s) 2.75rem;
    text-overflow: ellipsis;
    font-size: var(--wa-font-size-s);
  }
  /* Three in a row on a phone put the arrow over the words. */
  @media (max-width: 30rem) {
    .filters {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .wa-vh {
    position: absolute;
    clip-path: inset(50%);
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .by {
    font-size: var(--wa-font-size-s);
  }
  .cls h2 a {
    color: inherit;
    text-decoration: none;
  }
  .cls h2 a:hover {
    text-decoration: underline;
  }
  .hit {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    border-block-start: 1px solid var(--wa-color-surface-border);
  }
  .hit[aria-current] {
    background: var(--wa-color-brand-fill-quiet);
  }
  .go {
    display: grid;
    grid-template-columns: 5rem minmax(0, 1fr);
    align-items: baseline;
    gap: var(--wa-space-xs);
    width: 100%;
    height: auto;
    min-height: 44px;
    padding: var(--wa-space-xs) 0;
    font: inherit;
    color: inherit;
    text-align: start;
    white-space: normal;
    background: none;
    border: 0;
    box-shadow: none;
  }
  .go:hover .w {
    text-decoration: underline;
  }
  .t {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-2xs);
    font-variant-numeric: tabular-nums;
    color: var(--wa-color-text-link);
  }
  small {
    color: var(--wa-color-text-quiet);
  }
  .hit details {
    display: contents;
  }
  .hit summary {
    grid-column: 2;
    grid-row: 1;
    display: grid;
    place-items: center;
    width: 44px;
    margin: 0;
    padding: 0;
    list-style: none;
    cursor: pointer;
  }
  .hit details p {
    grid-column: 1 / -1;
    padding: 0 0 var(--wa-space-s) calc(5rem + var(--wa-space-xs));
  }
  :global(:dir(rtl)) .hit details p {
    padding: 0 calc(5rem + var(--wa-space-xs)) var(--wa-space-s) 0;
  }
  .wait {
    height: 44px;
  }
  .more,
  .off {
    width: auto;
    max-width: 100%;
    height: auto;
    min-height: 2.75rem;
    white-space: normal;
    padding: 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-link);
    background: none;
    border: 0;
    box-shadow: none;
  }
  .next {
    margin-block-start: var(--wa-space-m);
    padding-inline: var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
  }
  .split ul {
    columns: 16rem;
  }
  .split li {
    padding-block: var(--wa-space-3xs);
  }
</style>
