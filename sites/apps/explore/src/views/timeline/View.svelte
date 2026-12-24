<!--
  The Timeline (concept-interactive.md §6): the texts by year. Bars over 5547–5787, stacked by
  rebbe, height = recordings teaching a text of that year (the data has no class dates; the
  year is the year of the text). Pick a year (`/timeline/5729`) to list its pieces in calendar
  order, or brush a range (`?from=5720&to=5740`). `hide` toggles rebbes off (slugs, `none`),
  `tbl=1` shows the table.
-->
<script lang="ts">
  import type { Piece, Subject } from '@tlt/data/types';
  import type { ViewProps } from '../../lib/view';
  import { formatCount } from '../../lib/format';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { browseHref, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { router, href } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import T from '../../lib/T.svelte';
  import Icon from '../../lib/Icon.svelte';
  import { getFacts, getLook, NONE, readRange, yearLabel, yearStacks } from '../speaker/model';
  import YearChart from '../speaker/YearChart.svelte';
  import { place } from '../../lib/place.svelte';
  import { kindOf } from '../stories/model';

  let { route }: ViewProps = $props();

  $effect(() => {
    void data.load('pieces', 'zichronos', 'speakers').catch(() => {});
  });

  const look = $derived(data.subjects ? getLook(data.subjects) : null);
  const all = $derived(data.index && look ? getFacts(data.index, look) : null);

  const year = $derived.by(() => {
    const y = Number.parseInt(route.params['year'] ?? '', 10);
    return Number.isFinite(y) ? y : null;
  });
  const range = $derived(year !== null ? { from: year, to: year } : readRange(route.query));
  const hide = $derived(new Set(route.query.getAll('hide')));
  const asTable = $derived(route.query.get('tbl') === '1');

  const slugOf = (k: number) => (k === NONE ? 'none' : (look?.subjects[k]?.slug ?? String(k)));
  const keys = $derived(look ? [...look.rebbes.map((r) => r.i), NONE] : []);
  const shownKeys = $derived(keys.filter((k) => !hide.has(slugOf(k))));
  const name = (k: number) => (k === NONE ? tr('No rebbe tagged', 'ללא רבי') : labelOf(look?.subjects[k]));
  /** Teachers on a piece; the Rebbe is named, not counted. */
  const taught = (ids: readonly number[]) => ids.filter((x) => !data.isRebbe(x)).length;
  const color = (k: number) => look?.color.get(k) ?? 'var(--wa-color-gray-60)';

  const rows = $derived(all ? all.filter((f) => f.y.length && !hide.has(slugOf(f.r[0]!))) : []);
  const stacks = $derived(yearStacks(rows));
  const totalOf = (y: number) => {
    let s = 0;
    for (const v of stacks.get(y)?.values() ?? []) s += v;
    return s;
  };
  const inRange = $derived(range.from === null ? [] : [...stacks.keys()].filter((y) => y >= range.from! && y <= range.to!).sort((a, b) => a - b));
  const rangeTotal = $derived(rows.filter((f) => range.from !== null && f.y.some((y) => y >= range.from! && y <= range.to!)).length);

  function toggle(k: number) {
    const s = new Set(hide);
    const slug = slugOf(k);
    if (s.has(slug)) s.delete(slug);
    else s.add(slug);
    router.updateQuery({ hide: [...s] }, { replace: false });
  }
  function keep(): URLSearchParams {
    const q = new URLSearchParams(route.query);
    q.delete('from');
    q.delete('to');
    return q;
  }
  const yearHref = (y: number) => href(`/timeline/${y}`, keep());
  function onrange(a: number | null, b: number | null) {
    const q = keep();
    if (a === null) router.navigate(href('/timeline', q), { scroll: false });
    else if (a === b) router.navigate(href(`/timeline/${a}`, q), { scroll: false });
    else {
      q.set('from', String(a));
      q.set('to', String(b));
      router.navigate(href('/timeline', q), { scroll: false });
    }
  }

  /** Rabbi Seligson's index subjects of the year (zichronos.app; their `year` sids), linked to Stories. */
  const stories = $derived(year === null ? [] : (data.zichronos ?? []).filter((z) => z.year.includes(`year:${year}`)));
  const yearSubject = (y: number): Subject | undefined => data.subjectBySid(`year:${y}`);
  const browse = $derived.by(() => {
    if (!data.subjects || !look || range.from === null) return null;
    const ys = data.subjects.filter((s) => s.facet === 'year' && look.yearOf[s.i]! >= range.from! && look.yearOf[s.i]! <= range.to!);
    return browseHref({ filter: { year: ys.map((s) => s.i) } }, slugMap(data.subjects));
  });

  /** The year's pieces in calendar order where their recordings carry a date, then by label. */
  const pieces = $derived.by(() => {
    if (year === null || !data.pieces || !data.index || !look) return null;
    const x = data.index;
    const out: { p: Piece; s: Subject | undefined; date: Subject | null; rebbe: number; book: Subject | null }[] = [];
    for (const p of data.pieces) {
      if (p.year !== year || !p.r.length || (p.kind && p.kind !== 'maamar' && p.kind !== 'sicha')) continue;
      const owner = p.owner ? data.subjectBySid(p.owner) : undefined;
      const rebbe = owner ? look.rebbeOf[owner.i]! : NONE;
      if (hide.has(slugOf(rebbe))) continue;
      let date: Subject | null = null;
      let book: Subject | null = null;
      for (const o of p.r)
        for (const i of x.f[o] ?? []) {
          const s = look.subjects[i]!;
          if (s.facet === 'calendar' && /^\d\d-\d\d$/.test(s.slug) && (!date || s.slug < date.slug)) date = s;
          if (s.facet === 'parsha' && !book) book = s.parent != null ? look.subjects[s.parent]! : s;
        }
      out.push({ p, s: data.subject(p.i), date, rebbe, book });
    }
    return out.sort((a, b) => (a.date && b.date ? a.date.slug.localeCompare(b.date.slug) : a.date ? -1 : b.date ? 1 : 0) || labelOf(a.s).localeCompare(labelOf(b.s), 'he'));
  });

  /** The pieces in groups: dated ones by month, the rest by the chumash of their parsha, then "Other". */
  const groups = $derived.by(() => {
    if (!pieces) return [];
    const m = new Map<string, { id: string; label: string; list: NonNullable<typeof pieces> }>();
    for (const it of pieces) {
      const mo = it.date ? data.subjectBySid(`cal:${it.date.slug.slice(0, 2)}`) : undefined;
      const [id, label] = it.date ? [`m-${it.date.slug.slice(0, 2)}`, labelOf(mo) || it.date.slug.slice(0, 2)] : it.book ? [`b-${it.book.slug}`, labelOf(it.book)] : ['other', tr('Other', 'אחר')];
      let g = m.get(id);
      if (!g) m.set(id, (g = { id, label, list: [] }));
      g.list.push(it);
    }
    const gs = [...m.values()];
    return gs.filter((g) => g.id !== 'other').concat(gs.filter((g) => g.id === 'other'));
  });
  const shut = $derived((pieces?.length ?? 0) > 15 && groups.length > 1);

  // Breadcrumb: Timeline › 5670s › 5679, with the years on either side written out.
  $effect(() => {
    if (year === null) {
      if (range.from !== null) place.set({ trail: [{ href: '/timeline', label: tr('Timeline', 'ציר זמן') }], current: `${yearLabel(range.from, ui.lang)}–${yearLabel(range.to!, ui.lang)}` });
      return;
    }
    const d = year - (year % 10);
    const y = (n: number) => ({ href: yearHref(n), label: yearLabel(n, ui.lang) });
    place.set({
      trail: [
        { href: '/timeline', label: tr('Timeline', 'ציר זמן') },
        { href: href('/timeline', { from: d, to: d + 9 }), label: ui.lang === 'he' ? `${yearLabel(d, 'he')}–${yearLabel(d + 9, 'he')}` : `${d}s` },
      ],
      current: yearLabel(year, ui.lang),
      prev: y(year - 1),
      next: y(year + 1),
      sibs: tr('Years', 'שנים'),
    });
  });
</script>

<section class="xp-timeline" data-view="timeline">
  <h1><T en="Texts by year" he="הטקסטים לפי שנה" /></h1>
  <p class="quiet">
    <T en="Bars count the recordings that teach a maamar, sicha or letter of each year: the year of the text, not the date of the class (the catalog has no class dates)." he="העמודות סופרות את ההקלטות המלמדות מאמר, שיחה או מכתב מכל שנה: שנת הטקסט, לא תאריך השיעור (בקטלוג אין תאריכי שיעורים)." />
    <T en="Copies are counted once." he="עותקים נספרים פעם אחת." />
  </p>

  <div class="legend" role="group" aria-label={tr('Rebbes shown', 'רבותינו המוצגים')}>
    {#each keys as k (k)}
      <button aria-pressed={!hide.has(slugOf(k))} onclick={() => toggle(k)}><span class="sw" style:background={color(k)}></span>{name(k)}</button>
    {/each}
    <button class="link" aria-pressed={asTable} onclick={() => router.updateQuery({ tbl: !asTable }, { replace: false })}>{asTable ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button>
  </div>

  {#if !all}
    <p class="quiet"><T en="Loading the catalog…" he="טוען את הקטלוג…" /></p>
  {:else if asTable}
    <div class="tw">
      <table>
        <thead><tr><th><T en="Year" he="שנה" /></th><th><T en="Recordings" he="הקלטות" /></th>{#each shownKeys as k (k)}<th>{name(k)}</th>{/each}</tr></thead>
        <tbody>
          {#each [...stacks.keys()].sort((a, b) => a - b) as y (y)}
            <tr class:on={range.from !== null && y >= range.from && y <= range.to!}>
              <td><a href={yearHref(y)}>{yearLabel(y, ui.lang)}</a></td><td>{totalOf(y)}</td>
              {#each shownKeys as k (k)}<td>{stacks.get(y)?.get(k) ?? ''}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <YearChart {stacks} keys={shownKeys} {color} {name} from={range.from} to={range.to} {onrange} height={240} label={tr('Recordings by year of the text; arrow keys move, Shift extends, Enter selects a year', 'הקלטות לפי שנת הטקסט; חיצים לתזוזה, Shift להרחבה, Enter לבחירת שנה')} />
  {/if}
  {#if all}
    <p class="quiet small">{formatCount(rows.length, ui.lang)} <T en="recordings carry a year of the text, across" he="הקלטות נושאות שנת טקסט, על פני" /> {stacks.size} <T en="years." he="שנים." /></p>
  {/if}

  {#if year !== null}
    {@const ys = yearSubject(year)}
    <section class="panel">
      <h2>
        {#if ys}<a href={archiveUrl(ys.path)}>{yearLabel(year, 'en')} · {yearLabel(year, 'he')}</a>{:else}{yearLabel(year, 'en')} · {yearLabel(year, 'he')}{/if}
      </h2>
      <p class="quiet">
        {formatCount(totalOf(year), ui.lang)} <T en="recordings teach a text of this year." he="הקלטות מלמדות טקסט משנה זו." />
        <a href={href('/timeline', keep())}><T en="Clear" he="נקה" /></a>
        {#if browse}· <a href={browse}><T en="Open in Browse" he="פתח בעיון" /></a>{/if}
      </p>
      {#if stories.length}
        <p class="quiet small" data-testid="timeline-stories">
          <T en="Stories of this year (Rabbi Seligson’s index):" he="סיפורים משנה זו (המפתח של הרב סליגסון):" />
          {#each stories as z, k (z.key)}{k ? ' · ' : ' '}<a href="/stories/{kindOf(z.kind).slug}/{z.key}"><bdi dir="auto">{z.name}</bdi></a> {z.refs.length}{/each}
        </p>
      {/if}
      {#if pieces === null}
        <p class="quiet"><T en="Loading pieces…" he="טוען מאמרים…" /></p>
      {:else if !pieces.length}
        <p class="quiet"><T en="No named pieces of this year have recordings." he="אין מאמרים בשם משנה זו עם הקלטות." /></p>
      {:else}
        <h3><T en="Pieces of this year" he="מאמרים ושיחות משנה זו" /> ({pieces.length})</h3>
        <div class="gs">
        {#each groups as g (g.id)}
          <details data-sec id={g.id} open={!shut}>
            <summary><h4 dir="auto">{g.label}</h4> <span class="quiet small">{formatCount(g.list.length, ui.lang)}</span></summary>
            <ul class="pieces">
              {#each g.list as it (it.p.sid)}
                <li>
                  <span class="sw" style:background={color(it.rebbe)}></span>
                  <span class="date">{it.date ? labelOf(it.date) : ''}</span>
                  <a class="pl" dir="auto" href="/voices/{it.s?.slug ?? ''}">{labelOf(it.s) || it.p.label_he}</a>
                  <span class="quiet small">{it.p.r.length} <T en="rec." he="הקל׳" /> {#if it.p.speakers.some((x) => data.isRebbe(x))}· <T en="the Rebbe himself" he="הרבי עצמו" />{/if}{#if taught(it.p.speakers)} · {taught(it.p.speakers)} {#if taught(it.p.speakers) === 1}<T en="speaker" he="מגיד" />{:else}<T en="speakers" he="מגידים" />{/if}{/if}</span>
                  <button class="play" onclick={() => player.play(it.p.r[0]!)} aria-label={tr('Play the first recording', 'נגן את ההקלטה הראשונה')}><Icon name="play" /></button>
                </li>
              {/each}
            </ul>
          </details>
        {/each}
        </div>
        <p class="quiet small"><T en="Dates are the day a piece is tied to in the catalog (when it was said, or its occasion)." he="התאריכים הם היום שאליו המאמר משויך בקטלוג (מתי נאמר, או המועד שלו)." /></p>
      {/if}
    </section>
  {:else if range.from !== null}
    <section class="panel">
      <h2>{yearLabel(range.from, ui.lang)}–{yearLabel(range.to!, ui.lang)}</h2>
      <p class="quiet">
        {formatCount(rangeTotal, ui.lang)} <T en="recordings in" he="הקלטות ב־" /> {inRange.length} <T en="years." he="שנים." />
        <a href={href('/timeline', keep())}><T en="Clear" he="נקה" /></a>
        {#if browse}· <a href={browse}><T en="Open in Browse" he="פתח בעיון" /></a>{/if}
      </p>
      <ul class="years">
        {#each inRange as y (y)}
          <li><a href={yearHref(y)}>{yearLabel(y, ui.lang)}</a> <span class="quiet small">{totalOf(y)}</span></li>
        {/each}
      </ul>
    </section>
  {:else}
    <p class="quiet"><T en="Pick a year, or drag across the bars to choose a range." he="בחרו שנה, או גררו על העמודות כדי לבחור טווח." /></p>
  {/if}
</section>

<style>
  .quiet {
    color: var(--wa-color-text-quiet);
  }
  .small {
    font-size: var(--wa-font-size-s);
  }
  .gs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    align-items: start;
    gap: var(--wa-space-2xs) var(--wa-space-s);
  }
  details {
    margin: 0;
  }
  details[open] {
    grid-column: 1 / -1;
  }
  summary {
    justify-content: start;
    gap: var(--wa-space-s);
    padding: var(--wa-space-xs) var(--wa-space-s);
  }
  summary h4 {
    margin: 0;
    font-size: var(--wa-font-size-m);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs) var(--wa-space-xs);
    margin: var(--wa-space-s) 0;
    align-items: center;
  }
  .legend button:not(.link) {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    font: inherit;
    font-size: var(--wa-font-size-s);
    padding: 0.15em 0.6em;
    height: auto;
    min-height: 0;
    box-shadow: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    background: var(--wa-color-surface-raised);
    color: inherit;
    cursor: pointer;
  }
  .legend button[aria-pressed='false']:not(.link) {
    opacity: 0.45;
    text-decoration: line-through;
  }
  .link {
    background: none;
    border: 0;
    box-shadow: none;
    border-radius: 0;
    height: auto;
    min-height: 0;
    padding: 0;
    margin-inline-start: auto;
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    cursor: pointer;
    text-decoration: underline;
  }
  .sw {
    display: inline-block;
    flex: none;
    width: 0.7em;
    height: 0.7em;
    border-radius: 2px;
  }
  .panel {
    margin-top: var(--wa-space-m);
  }
  h2 {
    margin: 0 0 var(--wa-space-2xs);
  }
  h3 {
    font-size: var(--wa-font-size-m);
  }
  .pieces,
  .years {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .pieces li {
    display: grid;
    grid-template-columns: auto 6.5rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: 0.15em 0;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  .pl {
    text-align: match-parent;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .date {
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }
  .play {
    display: inline-grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: var(--wa-border-radius-pill);
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    cursor: pointer;
  }
  .years {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs) var(--wa-space-m);
  }
  .tw {
    max-height: 28rem;
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--wa-font-size-s);
  }
  th,
  td {
    text-align: end;
    padding: 0.2em 0.5em;
    border-bottom: 1px solid var(--wa-color-surface-border);
    font-variant-numeric: tabular-nums;
  }
  th:first-child,
  td:first-child {
    text-align: start;
  }
  tr.on {
    background: color-mix(in oklab, var(--wa-color-pink-60) 15%, transparent);
  }
  @media (max-width: 520px) {
    .pieces li {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }
    .pieces .date,
    .pieces .small {
      display: none;
    }
  }
</style>
