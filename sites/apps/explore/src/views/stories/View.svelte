<!--
  Stories (concept-interactive.md §8): zichronos.app, Zichronos of the Rebbe, told by Rabbi
  Michoel A. Seligson. Its levels:

  - `/stories`: the stories for this week (each luach day's `cal` and `named` sids; the stories of a
    day are the zichronos rows carrying one, each recording once), the whole month's, and Rabbi
    Seligson's index by kind;
  - `/stories/told`, `/stories/told/<speaker id>`: the stories teachers told inside classes (Told.svelte);
  - `/stories/<kind>`: the index subjects of one kind (`ZichronosSubject.kind`), each with its
    number of references;
  - `/stories/<kind>/<key>`: one subject's references in the index's order, with the index's note,
    the recording's description and its chapters (installments, `at_sec`) to play from.

  Fields only (model.ts); counts are exactly what their link opens.
-->
<script lang="ts">
  import type { Ordinal, RecordingDetail, Sid, ZichronosSubject } from '@tlt/data/types';
  import { listOnce } from '@tlt/data-client';
  import type { ViewProps } from '../../lib/view';
  import { data, todayIso } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { player } from '../../lib/player.svelte';
  import { place } from '../../lib/place.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { browseHref, slugMap } from '../../lib/browse';
  import { formatCount, formatHours, formatTime } from '../../lib/format';
  import { chaptersOf, pieceStart } from '../../lib/chapters';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import Told from './Told.svelte';
  import { KINDS, TOLD, daySubjects, kindBySlug, kindOf, storyFilter, subjectsOf } from './model';

  let { route }: ViewProps = $props();

  $effect(() => {
    data.load('index', 'speakers', 'subjects', 'luach', 'zichronos').catch(() => {});
  });

  const kind = $derived(kindBySlug(route.params['kind']));
  const key = $derived(route.params['key'] ?? null);
  const bySid = (sid: Sid) => data.subjectBySid(sid);
  const index = $derived(data.zichronos);
  const subject = $derived(key && index ? index.find((z) => String(z.key) === key && z.kind === kind?.kind) : undefined);
  const list = $derived(kind && index && data.subjects ? subjectsOf(index, kind.kind, bySid) : []);
  const look = $derived(data.subjects ? slugMap(data.subjects) : null);
  const fmt = (n: number) => formatCount(n, ui.lang);

  // ---- the whole collection: each recording once, and who tells it ---------------------------
  const all = $derived.by(() => {
    const x = data.index;
    if (!x) return null;
    const rows: Ordinal[] = [];
    for (let o = 0; o < x.n; o++) if (x.src[o] === 'zichronos') rows.push(o);
    const once = listOnce(x, rows);
    const bySp = new Map<number, number>();
    for (const o of once) if (x.sp[o] != null) bySp.set(x.sp[o]!, (bySp.get(x.sp[o]!) ?? 0) + 1);
    const sp = [...bySp].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { n: once.length, h: once.reduce((s, o) => s + (x.d[o] ?? 0), 0) / 3600, sp };
  });
  const teller = $derived(all?.sp != null ? data.speaker(all.sp) : undefined);

  // ---- this week ----------------------------------------------------------------------------
  const week = $derived.by(() => {
    const days = data.luach?.days;
    if (!days || !data.subjects) return [];
    const t = Math.max(0, days.findIndex((d) => d.d === todayIso()));
    return days.slice(t, t + 7).map((d) => ({ d, subs: daySubjects(d, bySid) }));
  });
  const month = $derived.by(() => {
    const first = week[0]?.subs[0];
    const m = first ? data.subject(first.parent) : undefined;
    return m && m.facet === 'calendar' ? m : undefined;
  });
  let found = $state.raw<Map<string, Ordinal[]>>(new Map());
  $effect(() => {
    if (key || kind || !week.length) return;
    const asks: [string, Parameters<typeof storyFilter>[0]][] = week.map((w) => [w.d.d, w.subs]);
    if (month) asks.push(['month', [month]]);
    let stale = false;
    const one = async ([k, subs]: (typeof asks)[number]): Promise<[string, Ordinal[]]> => [k, subs.length ? Array.from(await engine.select({ filter: storyFilter(subs) })) : []];
    Promise.all(asks.map(one)).then(
      (r) => !stale && (found = new Map(r)),
      () => {},
    );
    return () => (stale = true);
  });
  /** The first day of the week with stories opens. */
  const firstWith = $derived(week.find((w) => found.get(w.d.d)?.length)?.d.d ?? null);
  const civil = $derived(new Intl.DateTimeFormat(ui.lang === 'he' ? 'he-IL' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const browseOf = (subs: Parameters<typeof storyFilter>[0]) => (look ? browseHref({ filter: storyFilter(subs) }, look) : '/browse');

  // ---- a subject's references, with their detail rows ----------------------------------------
  const refs = $derived(subject ? subject.refs.map((r) => ({ r, o: data.ordinalOf(r.id) })).filter((x): x is { r: (typeof x)['r']; o: Ordinal } => x.o !== undefined) : []);
  let details = $state.raw<Map<Ordinal, RecordingDetail>>(new Map());
  $effect(() => {
    const os = refs.map((x) => x.o);
    if (!os.length) return;
    let stale = false;
    Promise.all(os.map((o) => data.detail(o).catch(() => null))).then((ds) => {
      if (!stale) details = new Map(ds.filter((d): d is RecordingDetail => !!d).map((d) => [d.o, d]));
    });
    return () => (stale = true);
  });

  /** Where a subject sits on the calendar and the timeline: links into Today and Timeline. */
  const places = (z: ZichronosSubject) => [
    ...z.cal.map((sid) => {
      const s = bySid(sid);
      const day = s && /^\d\d(-\d\d)?$/.test(s.slug) ? `/day/${s.slug}` : null;
      return { href: day, label: labelOf(s) || sid };
    }),
    ...z.year.map((sid) => {
      const s = bySid(sid);
      return { href: s ? `/timeline/${s.slug}` : null, label: labelOf(s) || sid };
    }),
  ];

  // ---- where you are --------------------------------------------------------------------------
  const home = { href: '/stories', label: tr('Stories', 'סיפורים') };
  $effect(() => {
    if (!kind) return; // the top of a nav section has no breadcrumb, as /timeline
    const k = KINDS.indexOf(kind);
    if (!key) {
      const sib = (j: number) => (KINDS[j] ? { href: `/stories/${KINDS[j]!.slug}`, label: pick(KINDS[j]!.name) } : null);
      place.set({ trail: [home], current: pick(kind.name), prev: sib(k - 1), next: sib(k + 1), sibs: tr('Kinds', 'סוגים') });
      return;
    }
    if (!subject) return;
    const at = list.indexOf(subject);
    const sib = (j: number) => (list[j] ? { href: `/stories/${kind.slug}/${list[j]!.key}`, label: list[j]!.name } : null);
    place.set({ trail: [home, { href: `/stories/${kind.slug}`, label: pick(kind.name) }], current: subject.name, prev: sib(at - 1), next: sib(at + 1), sibs: pick(kind.name) });
  });
</script>

<section class="st" data-view="stories">
  {#if route.params['kind'] === TOLD}
    <Told teller={key} />
  {:else if route.params['kind'] && !kind}
    <h1>{tr('Stories', 'סיפורים')}</h1>
    <p>{tr('There is no such part of the index.', 'אין חלק כזה במפתח.')} <a href="/stories">{tr('Stories', 'סיפורים')}</a></p>
  {:else if data.status.zichronos === 'ready' && !index}
    <h1>{tr('Stories', 'סיפורים')}</h1>
    <p data-testid="stories-missing">{tr('This build of the catalog has no stories.', 'בבניית הקטלוג הזו אין סיפורים.')}</p>
  {:else if !kind}
    <!-- /stories -->
    <h1>{tr('Stories of the Rebbe', 'זכרונות פון רבי׳ן')}</h1>
    <p class="lede">
      {tr('Stories and insights of the Rebbe from zichronos.app, told by', 'סיפורים ותובנות על הרבי מ־zichronos.app, מפי')}
      {#if teller}<a href="/speakers/{teller.id}"><bdi>{nameOf(teller)}</bdi></a>{/if}.
      {#if all}<a href={look ? browseHref({ filter: { src: ['zichronos'] } }, look) : '/browse?src=zichronos'} data-testid="stories-all">{fmt(all.n)} {tr('recordings', 'הקלטות')}</a> · {formatHours(all.h, ui.lang)} {tr('hours', 'שעות')}.{/if}
      {tr('Many are told in chapters; open a story from the index below to play any chapter.', 'רבים מסופרים בפרקים; פתחו סיפור מהמפתח למטה כדי לנגן כל פרק.')}
    </p>

    <Told door />

    <h2>{tr('This week', 'השבוע')}</h2>
    <div class="week" data-testid="stories-week">
      {#each week as w (w.d.d)}
        {@const os = found.get(w.d.d)}
        {#if os?.length}
          <details open={w.d.d === firstWith} data-sec id="d-{w.d.d}">
            <summary>
              <span class="when"><strong><bdi>{pick(w.d.dm ?? w.d.hd)}</bdi></strong> <span class="quiet">{civil.format(new Date(`${w.d.d}T00:00:00Z`))}</span></span>
              <a class="n" href={browseOf(w.subs)} title={tr('Open these in Browse', 'פתח בעיון')}>{fmt(os.length)} {os.length === 1 ? tr('story', 'סיפור') : tr('stories', 'סיפורים')}</a>
            </summary>
            {#each os as o (o)}<RecordingRow {o} showSpeaker={false} />{/each}
          </details>
        {:else}
          <p class="empty">
            <span class="when"><strong><bdi>{pick(w.d.dm ?? w.d.hd)}</bdi></strong> <span class="quiet">{civil.format(new Date(`${w.d.d}T00:00:00Z`))}</span></span>
            <span class="quiet">{os ? tr('No stories for this day', 'אין סיפורים ליום זה') : '…'}</span>
          </p>
        {/if}
      {/each}
      {#if month && found.get('month')?.length}
        {@const os = found.get('month')!}
        <details data-sec id="d-month">
          <summary>
            <span class="when"><strong>{tr('All of', 'כל חודש')} <bdi>{labelOf(month)}</bdi></strong></span>
            <a class="n" href={browseOf([month])}>{fmt(os.length)} {os.length === 1 ? tr('story', 'סיפור') : tr('stories', 'סיפורים')}</a>
          </summary>
          {#each os as o (o)}<RecordingRow {o} showSpeaker={false} />{/each}
        </details>
      {/if}
    </div>

    <h2>{tr('Rabbi Seligson’s index', 'המפתח של הרב סליגסון')}</h2>
    {#if index}
      <ul class="kinds" data-testid="stories-kinds">
        {#each KINDS as k (k.kind)}
          {@const zs = index.filter((z) => z.kind === k.kind)}
          <li>
            <a href="/stories/{k.slug}"><strong>{pick(k.name)}</strong> <span class="n">{fmt(zs.length)}</span></a>
            <span class="quiet">{pick(k.about)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="quiet" aria-busy="true">{tr('Loading the index…', 'טוען את המפתח…')}</p>
    {/if}
  {:else if !key}
    <!-- /stories/<kind> -->
    <h1>{pick(kind.name)} <span class="quiet">· {tr('Rabbi Seligson’s index', 'המפתח של הרב סליגסון')}</span></h1>
    <p class="lede">{pick(kind.about)} {tr('Each count is the recordings the index lists for it.', 'כל מספר הוא ההקלטות שהמפתח מונה לו.')}</p>
    {#if list.length}
      <ul class="subjects" class:dense={list.length > 30} data-testid="stories-list">
        {#each list as z (z.key)}
          <li><a href="/stories/{kind.slug}/{z.key}"><bdi dir="auto">{z.name}</bdi> <span class="n">{fmt(z.refs.length)}</span></a></li>
        {/each}
      </ul>
    {:else}
      <p class="quiet" aria-busy="true">{tr('Loading the index…', 'טוען את המפתח…')}</p>
    {/if}
  {:else if subject}
    <!-- /stories/<kind>/<key> -->
    <h1><bdi dir="auto">{subject.name}</bdi></h1>
    <p class="lede">
      {pick(kindOf(subject.kind).name)} · {fmt(refs.length)} {refs.length === 1 ? tr('recording', 'הקלטה') : tr('recordings', 'הקלטות')}
      {#each places(subject) as p}
        {' · '}{#if p.href}<a href={p.href}><bdi>{p.label}</bdi></a>{:else}<bdi>{p.label}</bdi>{/if}
      {/each}
      {#if refs.length > 1}{' · '}<button class="link" onclick={() => player.enqueue(refs.map((x) => x.o))}>{tr('Queue all', 'הוסף הכול לתור')}</button>{/if}
    </p>
    <ol class="refs" data-testid="stories-refs">
      {#each refs as { r, o } (r.pos)}
        {@const d = details.get(o)}
        {@const ch = chaptersOf(d)}
        {@const ps = pieceStart(d)}
        <li>
          <RecordingRow {o} showSpeaker={false} />
          <div class="more">
            {#if r.label}<p class="note"><span class="quiet">{tr('In the index', 'במפתח')}:</span> <bdi dir="auto">{r.label}</bdi></p>{/if}
            {#if d?.zichronos?.desc}<p class="desc" dir="auto">{d.zichronos.desc}</p>{/if}
            {#if ch.length}
              <details class="chapters" data-testid="stories-chapters">
                <summary>{fmt(ch.length)} {tr('chapters', 'פרקים')}</summary>
                <ol>
                  {#each ch as c (c.i)}
                    <li><button onclick={() => player.from(o, c.at_sec)} data-at={c.at_sec} aria-label={`${tr('Play from', 'נגן מ־')} ${formatTime(c.at_sec)}: ${c.title}`}><span class="t" dir="ltr">{formatTime(c.at_sec)}</span><bdi dir="auto">{c.title}</bdi></button></li>
                  {/each}
                </ol>
              </details>
            {/if}
            {#if ps}
              {@const full = data.ordinalOf(ps.id)}
              {#if full !== undefined}
                <p class="note">
                  {tr('Also inside', 'גם בתוך')}{' '}<bdi dir="auto">{data.row(full)?.title}</bdi>{' · '}
                  <button class="link" onclick={() => player.from(full, ps.at)}>{tr('play there from', 'נגן שם מ־')}{' '}<span dir="ltr">{formatTime(ps.at)}</span></button>
                </p>
              {/if}
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  {:else if index}
    <h1>{pick(kind.name)}</h1>
    <p>{tr('This subject is not in the index.', 'נושא זה אינו במפתח.')} <a href="/stories/{kind.slug}">{pick(kind.name)}</a></p>
  {:else}
    <p aria-busy="true">{tr('Loading the index…', 'טוען את המפתח…')}</p>
  {/if}
</section>

<style>
  .st {
    max-width: 72rem;
  }
  .week,
  .refs {
    max-width: 56rem;
  }
  li {
    margin: 0;
  }
  .quiet {
    color: var(--wa-color-text-quiet);
  }
  .lede {
    color: var(--wa-color-text-quiet);
    max-width: 44rem;
  }
  h1 .quiet {
    font-size: var(--wa-font-size-m);
    font-weight: normal;
  }
  h2 {
    margin: var(--wa-space-l) 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-l);
  }
  .week details,
  .week .empty {
    margin: 0;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  .week summary,
  .week .empty {
    display: flex;
    align-items: baseline;
    justify-content: start;
    gap: var(--wa-space-s);
    padding: var(--wa-space-xs) var(--wa-space-s);
  }
  .week details[open] {
    padding-block-end: var(--wa-space-xs);
  }
  .week .n,
  .week .empty > .quiet {
    margin-inline-start: auto;
  }
  .n {
    font-size: var(--wa-font-size-s);
    font-variant-numeric: tabular-nums;
  }
  .kinds,
  .subjects,
  .refs,
  .chapters ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .kinds {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
    gap: var(--wa-space-s);
  }
  .kinds li {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-3xs);
    padding: var(--wa-space-s) var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    background: var(--wa-color-surface-raised);
    font-size: var(--wa-font-size-s);
  }
  .kinds a {
    font-size: var(--wa-font-size-m);
  }
  /* Columns read down, so the calendar and the index's order run down each column. */
  .subjects {
    columns: 15rem;
    column-gap: var(--wa-space-xl);
  }
  .subjects li {
    break-inside: avoid;
  }
  .subjects.dense {
    columns: 12.5rem;
    column-gap: var(--wa-space-l);
    font-size: var(--wa-font-size-s);
    line-height: 1.3;
  }
  .subjects.dense a {
    padding: 1px 0;
  }
  .subjects a {
    display: flex;
    justify-content: space-between;
    gap: var(--wa-space-s);
    padding: var(--wa-space-3xs) 0;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  .subjects .n {
    color: var(--wa-color-text-quiet);
  }
  .refs > li {
    padding-block: var(--wa-space-2xs);
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  .more {
    padding-inline-start: calc(2.25rem + 2 * var(--wa-space-s));
    font-size: var(--wa-font-size-s);
  }
  .more p {
    margin: 0 0 var(--wa-space-2xs);
  }
  .desc {
    white-space: pre-line;
    display: -webkit-box;
    -webkit-line-clamp: 4;
    line-clamp: 4;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .chapters summary {
    cursor: pointer;
    padding: var(--wa-space-3xs) 0;
  }
  .chapters button {
    display: grid;
    grid-template-columns: 3.5rem minmax(0, 1fr);
    justify-items: start;
    align-items: baseline;
    gap: var(--wa-space-xs);
    width: 100%;
    white-space: normal;
    line-height: var(--wa-line-height-normal);
    padding: var(--wa-space-3xs) var(--wa-space-2xs);
    color: inherit;
    font: inherit;
    text-align: start;
    background: none;
    border: 0;
    border-radius: var(--wa-border-radius-s);
    box-shadow: none;
    height: auto;
    cursor: pointer;
  }
  .chapters button:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .chapters .t {
    color: var(--wa-color-text-quiet);
    font-variant-numeric: tabular-nums;
  }
  .link {
    display: inline;
    padding: 0;
    height: auto;
    min-height: 0;
    color: var(--wa-color-text-link);
    font: inherit;
    text-decoration: underline;
    background: none;
    border: 0;
    box-shadow: none;
    cursor: pointer;
  }
</style>
