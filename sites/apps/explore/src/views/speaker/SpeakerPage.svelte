<!--
  One speaker (concept-interactive.md §5): what he teaches. Three linked charts (hours by
  rebbe, hours by work, the years of the texts he teaches) crossfilter each other and the list
  beneath; the selection is in the URL (`rebbe`, `work` slugs or `none`, `from`/`to` years,
  `tbl` per chart shown as a table). Aggregated from the index in the browser: one pass over
  36,017 rows, then only this speaker's canonical rows (at most ~5,600).
  The list: at most 400 rows in full; above that, outlines (by work, series, genre, …: the levels
  that split the rows) whose entries open Browse with the count Browse shows, and only the rows
  no entry holds are listed (AGENTS.md "Pagination and counts"). Every series is shown, grouped by
  sefer when there are more than 8.
-->
<script lang="ts">
  import type { Series, SpeakerId, Subject } from '@tlt/data/types';
  import { formatHours, formatCount } from '../../lib/format';
  import { nameOf, labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { browseHref, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { href, router, type Route } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import T from '../../lib/T.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import { bySeries, getFacts, getLook, groupBy, h1, NONE, pass, planList, readRange, yearLabel, yearStacks, type Bar, type Dim, type Fact, type OutlineSection, type Sel } from './model';
  import Bars from './Bars.svelte';
  import Treemap from './Treemap.svelte';
  import YearChart from './YearChart.svelte';

  let { route, id }: { route: Route; id: SpeakerId } = $props();

  const sp = $derived(data.speaker(id));
  const look = $derived(data.subjects ? getLook(data.subjects) : null);
  const rows = $derived(data.index && look ? getFacts(data.index, look, id) : null);

  function readKey(facet: 'rebbe' | 'work', v: string | null): number | null {
    if (v === null || !look) return null;
    if (v === 'none') return NONE;
    return look.bySlug.get(`${facet}:${v}`)?.i ?? null;
  }
  const sel: Sel = $derived({
    rebbe: readKey('rebbe', route.query.get('rebbe')),
    work: readKey('work', route.query.get('work')),
    ...readRange(route.query),
  });
  const tables = $derived(new Set(route.query.getAll('tbl')));

  const label = (k: number, facet: 'rebbe' | 'work') =>
    k === NONE ? (facet === 'rebbe' ? tr('No rebbe tagged', 'ללא רבי') : tr('No work tagged', 'ללא ספר')) : labelOf(look?.subjects[k]);
  const color = (k: number) => look?.color.get(k) ?? 'var(--wa-color-gray-60)';

  const sub = (skip: Dim | null) => (rows ?? []).filter((f) => pass(f, sel, skip));
  const rebbeBars = $derived.by((): Bar[] => {
    if (!look) return [];
    const m = groupBy(sub('rebbe'), (f) => f.r);
    const order = [...look.rebbes.map((r) => r.i), NONE];
    return order.filter((k) => m.has(k)).map((k) => ({ k, label: label(k, 'rebbe'), h: h1(m.get(k)!.h), n: m.get(k)!.n, color: color(k) }));
  });
  const workTiles = $derived.by((): Bar[] => {
    if (!look) return [];
    const m = groupBy(sub('work'), (f) => f.w);
    return [...m.entries()]
      .map(([k, a]) => {
        const g = k === NONE ? NONE : look.rebbeOf[k]!;
        return { k, g, label: label(k, 'work'), h: h1(a.h), n: a.n, color: color(g) };
      })
      .sort((a, b) => b.h - a.h || a.k - b.k);
  });
  const yearRows = $derived(sub('year'));
  const stacks = $derived(yearStacks(yearRows));
  const yearKeys = $derived(look ? [...look.rebbes.map((r) => r.i), NONE] : []);
  const withYear = $derived(yearRows.filter((f) => f.y.length).length);
  const listed = $derived(sub(null));
  const listedHours = $derived(listed.reduce((s, f) => s + f.h, 0));

  // At most FULL rows in full; above that, outlines into Browse (model.ts `planList`).
  const plan = $derived(data.index && look ? planList(data.index, look, listed, sel) : { sections: [], rest: listed });
  // A remainder no tag can split stays paged, 200 a page, until the data improves (AGENTS.md exception).
  let restPage = $state(1);
  const restPages = $derived(plan.rest.length > 400 ? Math.ceil(plan.rest.length / 200) : 1);
  $effect(() => {
    void plan;
    restPage = 1;
  });
  const restShown = $derived(restPages > 1 ? plan.rest.slice((restPage - 1) * 200, restPage * 200) : plan.rest);
  const restGroups = $derived(data.index ? bySeries(data.index, restShown) : [{ se: null, rows: restShown }]);

  // Selection → URL (each selection is a history entry, so Back undoes it).
  const slugOf = (k: number | null) => (k === null ? null : k === NONE ? 'none' : (look?.subjects[k]?.slug ?? null));
  const pick = (dim: 'rebbe' | 'work', k: number) => router.updateQuery({ [dim]: sel[dim] === k ? null : slugOf(k) }, { replace: false });
  const setRange = (from: number | null, to: number | null) => router.updateQuery({ from, to: from === null ? null : to }, { replace: false });
  const toggleTable = (t: string) => {
    const s = new Set(tables);
    if (s.has(t)) s.delete(t);
    else s.add(t);
    router.updateQuery({ tbl: [...s] }, { replace: false });
  };
  const clearAll = () => router.updateQuery({ rebbe: null, work: null, from: null, to: null }, { replace: false });
  const active = $derived(sel.rebbe !== null || sel.work !== null || sel.from !== null);

  /** The selection as a Browse filter, plus one more group (an outline entry). */
  function browseFor(extra?: [string, number | string]): string {
    if (!data.subjects || !look) return '/browse?sp=' + id;
    const filter: Record<string, (number | string)[]> = { sp: [id] };
    if (sel.rebbe !== null && sel.rebbe !== NONE) filter['rebbe'] = [sel.rebbe];
    if (sel.work !== null && sel.work !== NONE) filter['work'] = [sel.work];
    if (sel.from !== null) {
      const ys = data.subjects.filter((s: Subject) => s.facet === 'year' && look.yearOf[s.i]! >= sel.from! && look.yearOf[s.i]! <= (sel.to ?? sel.from!));
      filter['year'] = ys.map((s) => s.i);
    }
    if (extra) filter[extra[0]] = [extra[1]];
    return browseHref({ filter }, slugMap(data.subjects));
  }
  const browse = $derived(browseFor());

  const seriesById = $derived(new Map((data.series ?? []).map((s) => [s.id, s])));
  const LEVEL_NAMES: Record<OutlineSection['level'], [string, string]> = {
    work: ['By work', 'לפי ספר'],
    se: ['By series', 'לפי סדרה'],
    genre: ['By genre', 'לפי סוג'],
    calendar: ['By date', 'לפי תאריך'],
    parsha: ['By parsha', 'לפי פרשה'],
    year: ['By year of the text', 'לפי שנת הטקסט'],
    topic: ['By topic', 'לפי נושא'],
    person: ['By person', 'לפי אישיות'],
  } as Record<OutlineSection['level'], [string, string]>;
  LEVEL_NAMES.page = LEVEL_NAMES.year;
  function entryLabel(level: OutlineSection['level'], v: number | string): string {
    if (level === 'page') return yearLabel(v as number, ui.lang);
    if (level === 'se') {
      const s = seriesById.get(String(v));
      return s ? seriesName(s) : String(v);
    }
    return labelOf(look?.subjects[v as number]);
  }
  function entryHref(level: OutlineSection['level'], v: number | string): string {
    if (level === 'page') {
      const q = new URLSearchParams(route.query);
      q.set('from', String(v));
      q.set('to', String(v));
      return href(route.path, q);
    }
    return browseFor([level, v]);
  }
  const queueRows = (rows: readonly Fact[]) => player.enqueue(rows.map((f) => f.o), 'end');

  // His series and teacher folders, largest first; progress from the player's finished marks.
  const mySeries = $derived((data.series ?? []).filter((s) => s.speaker_id === id).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)));
  /** Every series; grouped by sefer (top-level work) when there are more than 8. */
  const seriesGroups = $derived.by((): { key: string; label: string; list: Series[] }[] => {
    if (mySeries.length <= 8 || !look) return [{ key: '', label: '', list: mySeries }];
    const m = new Map<string, { key: string; label: string; list: Series[]; n: number }>();
    for (const s of mySeries) {
      const w = s.work ? data.subjectBySid(s.work) : undefined;
      const top = w ? look.subjects[look.topWork[w.i]! >= 0 ? look.topWork[w.i]! : w.i] : undefined;
      const key = top ? String(top.i) : '';
      let g = m.get(key);
      if (!g) m.set(key, (g = { key, label: top ? labelOf(top) : tr('Other', 'אחר'), list: [], n: 0 }));
      g.list.push(s);
      g.n += s.count;
    }
    return [...m.values()].sort((a, b) => Number(a.key === '') - Number(b.key === '') || b.n - a.n);
  });
  const start = $derived(mySeries[0]?.r[0] ?? null);
  function progress(s: Series): { done: number; started: boolean; next: number | null } {
    void player.time;
    const ids = data.index?.id;
    if (!ids) return { done: 0, started: false, next: null };
    let done = 0;
    let started = false;
    let next: number | null = null;
    for (const o of s.r) {
      const rid = ids[o]!;
      if (player.isDone(rid)) {
        done++;
        started = true;
      } else {
        if (next === null) next = o;
        if (player.position(rid) > 0) started = true;
      }
    }
    return { done, started, next };
  }
  /** A short series name: its work, then the label's last distinguishing parts (not the speaker). */
  function seriesName(s: Series): string {
    const parts = s.label_parts.filter((p) => !p.startsWith('work:') && p !== sp?.name_he && p !== sp?.name_en && p !== 'ספרים');
    if (s.kind === 'teacher_folder') return parts.join(' / ') || s.label;
    const work = s.work ? labelOf(data.subjectBySid(s.work)) : '';
    const tail = parts.slice(-2).filter((p) => p !== work);
    return [work, ...tail].filter(Boolean).join(' · ') || s.label;
  }
</script>

{#if !sp}
  {#if data.status.speakers === 'ready'}
    <h1><T en="Speaker not found" he="מגיד השיעור לא נמצא" /></h1>
    <p><a href="/speakers"><T en="All speakers" he="כל מגידי השיעור" /></a></p>
  {:else}
    <p class="quiet"><T en="Loading…" he="טוען…" /></p>
  {/if}
{:else}
  <header class="head">
    <p class="crumb"><a href="/speakers"><T en="Speakers" he="מגידי שיעור" /></a></p>
    <h1><a href={archiveUrl(sp.path)} title={tr('Speaker page on the archive', 'דף מגיד השיעור בארכיון')}><bdi dir="auto">{nameOf(sp)}</bdi></a></h1>
    <p class="quiet">
      {formatCount(sp.total?.recordings ?? sp.canonical, ui.lang)} <T en="recordings" he="הקלטות" /> · {formatHours(sp.total?.hours ?? sp.hours, ui.lang)} <T en="hours" he="שעות" />
      {#if sp.recordings > (sp.total?.recordings ?? sp.canonical)}· {formatCount(sp.recordings - (sp.total?.recordings ?? sp.canonical), ui.lang)} <T en="more are copies, counted once" he="נוספות הן עותקים, נספרות פעם אחת" />{/if}
    </p>
  </header>

  {#if !rows}
    <p class="quiet"><T en="Loading the catalog…" he="טוען את הקטלוג…" /></p>
  {:else}
    <div class="selbar" role="status">
      {#if active}
        <span><T en="Showing" he="מוצגות" /> {formatCount(listed.length, ui.lang)} <T en="of" he="מתוך" /> {formatCount(rows.length, ui.lang)}:</span>
        {#if sel.rebbe !== null}<button class="chip" onclick={() => pick('rebbe', sel.rebbe!)}>{label(sel.rebbe, 'rebbe')} ✕</button>{/if}
        {#if sel.work !== null}<button class="chip" onclick={() => pick('work', sel.work!)}>{label(sel.work, 'work')} ✕</button>{/if}
        {#if sel.from !== null}<button class="chip" onclick={() => setRange(null, null)}>{yearLabel(sel.from, ui.lang)}{sel.to !== sel.from ? '–' + yearLabel(sel.to ?? sel.from, ui.lang) : ''} ✕</button>{/if}
        <button class="link" onclick={clearAll}><T en="Clear all" he="נקה הכול" /></button>
      {:else}
        <span class="quiet"><T en="Select a bar, a tile or a range of years to filter the rest." he="בחרו עמודה, אריח או טווח שנים כדי לסנן את השאר." /></span>
      {/if}
      <a class="browse" href={browse}><T en="Open in Browse" he="פתח בעיון" /></a>
    </div>

    <div class="charts">
      <section class="card">
        <div class="ch"><h2><T en="Hours by rebbe" he="שעות לפי רבי" /></h2><button class="link" aria-pressed={tables.has('rebbe')} onclick={() => toggleTable('rebbe')}>{tables.has('rebbe') ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button></div>
        {#if tables.has('rebbe')}
          {@render table(rebbeBars, tr('Rebbe', 'רבי'))}
 {:else if !rebbeBars.length}
          {@render empty()}
        {:else}
          <Bars bars={rebbeBars} selected={sel.rebbe} onpick={(k) => pick('rebbe', k)} label={tr('Hours by rebbe', 'שעות לפי רבי')} />
        {/if}
      </section>
      <section class="card">
        <div class="ch"><h2><T en="Hours by work" he="שעות לפי ספר" /></h2><button class="link" aria-pressed={tables.has('work')} onclick={() => toggleTable('work')}>{tables.has('work') ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button></div>
        {#if tables.has('work')}
          {@render table(workTiles, tr('Work', 'ספר'))}
        {:else if !workTiles.length}
          {@render empty()}
        {:else}
          <Treemap tiles={workTiles} selected={sel.work} onpick={(k) => pick('work', k)} label={tr('Hours by work', 'שעות לפי ספר')} />
        {/if}
        <p class="note"><T en="A recording on two works counts in both." he="הקלטה על שני ספרים נספרת בשניהם." /></p>
      </section>
      <section class="card wide">
        <div class="ch">
          <h2><T en="Year of the text taught" he="שנת הטקסט הנלמד" /></h2>
          <button class="link" aria-pressed={tables.has('year')} onclick={() => toggleTable('year')}>{tables.has('year') ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button>
        </div>
        <p class="note">
          <T en="The year a maamar or sicha was said or written, not the date of the class." he="השנה שבה נאמר או נכתב המאמר או השיחה, לא תאריך השיעור." />
          {formatCount(withYear, ui.lang)} <T en="of these recordings carry a year." he="מההקלטות האלה נושאות שנה." />
        </p>
        {#if tables.has('year')}
          <div class="tw">
            <table>
              <thead><tr><th><T en="Year" he="שנה" /></th><th><T en="Recordings" he="הקלטות" /></th>{#each yearKeys.filter((k) => [...stacks.values()].some((m) => m.has(k))) as k (k)}<th>{label(k, 'rebbe')}</th>{/each}</tr></thead>
              <tbody>
                {#each [...stacks.entries()].sort((a, b) => a[0] - b[0]) as [yr, m] (yr)}
                  <tr class:on={sel.from !== null && yr >= sel.from && yr <= (sel.to ?? sel.from)}>
                    <td><button class="link" onclick={() => setRange(yr, yr)}>{yearLabel(yr, ui.lang)}</button></td>
                    <td>{[...m.values()].reduce((a, b) => a + b, 0)}</td>
                    {#each yearKeys.filter((k) => [...stacks.values()].some((mm) => mm.has(k))) as k (k)}<td>{m.get(k) ?? ''}</td>{/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <YearChart {stacks} keys={yearKeys} {color} name={(k) => label(k, 'rebbe')} from={sel.from} to={sel.to} onrange={setRange} label={tr('Recordings by year of the text taught; arrow keys move, Shift extends, Enter selects', 'הקלטות לפי שנת הטקסט; חיצים לתזוזה, Shift להרחבה, Enter לבחירה')} />
        {/if}
      </section>
    </div>

    {#if mySeries.length}
      <section class="series">
        <h2><T en="Series" he="סדרות" /></h2>
        {#if start !== null}
          <p class="quiet"><T en="Start here: the first part of his largest series." he="התחילו כאן: החלק הראשון של הסדרה הגדולה שלו." /></p>
          <RecordingRow o={start} showSpeaker={false} />
        {/if}
        {#each seriesGroups as g (g.key)}
        {#if g.label}<h3 class="sg" dir="auto">{g.label} <span class="quiet">({formatCount(g.list.length, ui.lang)})</span></h3>{/if}
        <ul class="sl">
          {#each g.list as s (s.id)}
            {@const p = progress(s)}
            <li>
              <svg class="ring" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
                <circle cx="18" cy="18" r="15" class="rt" />
                {#if p.started}<circle cx="18" cy="18" r="15" class="rf" stroke-dasharray="{(p.done / Math.max(1, s.r.length)) * 94.25} 94.25" transform="rotate(-90 18 18)" />{/if}
              </svg>
              <div class="sm">
                <a dir="auto" href={browseHref({ filter: { se: [s.id] } }, null)}>{seriesName(s)}</a>
                <span class="quiet">
                  {#if p.started}{p.done}/{s.r.length} <T en="finished" he="נשמעו" />{:else}{s.r.length} <T en="recordings" he="הקלטות" />{/if} · {formatHours(s.hours, ui.lang)} <T en="h" he="ש׳" />
                </span>
              </div>
              {#if p.next !== null}
                <button class="play" onclick={() => player.play(p.next!)} aria-label={p.started ? tr('Continue', 'המשך') : tr('Play the first part', 'נגן את החלק הראשון')}>{p.started ? tr('Continue', 'המשך') : tr('Play', 'נגן')}</button>
              {/if}
            </li>
          {/each}
        </ul>
        {/each}
      </section>
    {/if}

    <section class="list">
      <div class="ch">
        <h2><T en="Recordings" he="הקלטות" /> <span class="quiet">({formatCount(listed.length, ui.lang)} · {formatHours(h1(listedHours), ui.lang)} <T en="h" he="ש׳" />)</span></h2>
        {#if plan.rest.length}
          <button class="link" onclick={() => queueRows(plan.rest)}><T en="Queue the listed" he="הוסף לתור את הרשומות" /></button>
        {/if}
      </div>
      {#if plan.sections.length}
        {#each plan.sections as sec (sec.level)}
          <h3 class="sg">{tr(...LEVEL_NAMES[sec.level])}</h3>
          <ul class="ol">
            {#each sec.entries as e (e.v)}
              <li><a dir="auto" href={entryHref(sec.level, e.v)}>{entryLabel(sec.level, e.v)}</a> <span class="quiet">{formatCount(e.n, ui.lang)}</span></li>
            {/each}
          </ul>
        {/each}
        {#if plan.rest.length}
          <h3 class="sg">{tr('Not in these groups', 'לא בקבוצות אלה')} <span class="quiet">({formatCount(plan.rest.length, ui.lang)})</span></h3>
        {/if}
      {/if}
      {#each restGroups as g (g.se)}
        {#if restGroups.length > 1}
          <h4 class="ss" dir="auto">{g.se ? entryLabel('se', g.se) : tr('Not in a series', 'לא בסדרה')} <span class="quiet">({formatCount(g.rows.length, ui.lang)})</span></h4>
        {/if}
        {#each g.rows as f (f.o)}
          <RecordingRow o={f.o} showSpeaker={false} />
        {/each}
      {:else}
        <p class="quiet"><T en="No recordings match." he="אין הקלטות מתאימות." /></p>
      {/each}
      {#if restPages > 1}
        <p class="quiet"><T en="No tag groups these recordings, so they are paged:" he="אין תיוג שמקבץ הקלטות אלה, לכן הן מחולקות לעמודים:" />
          {#each Array.from({ length: restPages }, (_, k) => k + 1) as p (p)}
            <button class="link" aria-current={p === restPage ? 'page' : undefined} disabled={p === restPage} onclick={() => (restPage = p)}>{p}</button>
          {/each}
        </p>
      {/if}
    </section>
  {/if}
{/if}

{#snippet empty()}
  <p class="quiet"><T en="Nothing matches the other selections." he="אין התאמה לבחירות האחרות." /></p>
{/snippet}

{#snippet table(items: Bar[], head: string)}
  <div class="tw">
    <table>
      <thead><tr><th>{head}</th><th><T en="Hours" he="שעות" /></th><th><T en="Recordings" he="הקלטות" /></th></tr></thead>
      <tbody>
        {#each items as b (b.k)}
          <tr><td><span class="sw" style:background={b.color}></span><bdi dir="auto">{b.label}</bdi></td><td>{formatHours(b.h, ui.lang)}</td><td>{b.n}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

<style>
  .head h1 {
    margin: 0 0 var(--wa-space-2xs);
  }
  .head h1 a {
    color: inherit;
    text-decoration: none;
  }
  .head h1 a:hover {
    text-decoration: underline;
  }
  .crumb {
    margin: 0;
    font-size: var(--wa-font-size-s);
  }
  .quiet,
  .note {
    color: var(--wa-color-text-quiet);
  }
  .note {
    font-size: var(--wa-font-size-s);
    margin: var(--wa-space-2xs) 0;
  }
  .selbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-xs);
    margin: var(--wa-space-m) 0;
  }
  .browse {
    margin-inline-start: auto;
  }
  .chip {
    border: 1px solid var(--wa-color-pink-60);
    border-radius: var(--wa-border-radius-pill);
    background: transparent;
    color: inherit;
    padding: 0.1em 0.7em;
    height: auto;
    min-height: 0;
    box-shadow: none;
    font: inherit;
    cursor: pointer;
  }
  .link {
    background: none;
    border: 0;
    box-shadow: none;
    border-radius: 0;
    height: auto;
    min-height: 0;
    padding: 0;
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    cursor: pointer;
    text-decoration: underline;
  }
  .charts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--wa-space-m);
  }
  @media (max-width: 760px) {
    .charts {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .card {
    min-width: 0;
    padding: var(--wa-space-s) var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    background: var(--wa-color-surface-raised);
  }
  .wide {
    grid-column: 1 / -1;
  }
  .ch {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--wa-space-s);
  }
  h2 {
    font-size: var(--wa-font-size-l);
    margin: var(--wa-space-xs) 0;
  }
  .tw {
    max-height: 22rem;
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--wa-font-size-s);
  }
  th,
  td {
    text-align: start;
    padding: 0.2em 0.5em;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  td + td,
  th + th {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  tr.on {
    background: color-mix(in oklab, var(--wa-color-pink-60) 15%, transparent);
  }
  .sw {
    display: inline-block;
    width: 0.7em;
    height: 0.7em;
    border-radius: 2px;
    margin-inline-end: 0.4em;
  }
  .series,
  .list {
    margin-top: var(--wa-space-l);
  }
  .sg {
    font-size: var(--wa-font-size-m);
    margin: var(--wa-space-s) 0 var(--wa-space-2xs);
  }
  .ss {
    font-size: var(--wa-font-size-s);
    margin: var(--wa-space-s) 0 0;
    padding-inline-start: var(--wa-space-m);
  }
  .ol {
    list-style: none;
    padding: 0;
    margin: 0 0 var(--wa-space-s);
    columns: 16rem auto;
    column-gap: var(--wa-space-l);
  }
  .ol li {
    break-inside: avoid;
    padding: 0.1em 0;
  }
  .sl {
    list-style: none;
    padding: 0;
    margin: var(--wa-space-s) 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    gap: var(--wa-space-xs) var(--wa-space-m);
  }
  .sl li {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    min-width: 0;
  }
  .sm {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }
  .sm a {
    text-align: match-parent;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sm span {
    font-size: var(--wa-font-size-s);
  }
  .ring {
    flex: none;
  }
  .rt {
    fill: none;
    stroke: var(--wa-color-surface-border);
    stroke-width: 4;
  }
  .rf {
    fill: none;
    stroke: var(--wa-color-brand-fill-loud);
    stroke-width: 4;
    stroke-linecap: round;
  }
  .play {
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    background: var(--wa-color-surface-raised);
    color: inherit;
    font: inherit;
    font-size: var(--wa-font-size-s);
    padding: 0.2em 0.8em;
    height: auto;
    min-height: 0;
    box-shadow: none;
    cursor: pointer;
  }
</style>
