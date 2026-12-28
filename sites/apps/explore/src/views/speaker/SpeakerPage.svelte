<!--
  One speaker (concept-interactive.md §5): what he teaches. Three linked charts (hours by
  rebbe, hours by work, the years of the texts he teaches) crossfilter each other and the list
  beneath; the selection is in the URL (`rebbe`, `work` slugs or `none`, `from`/`to` years,
  `tbl` per chart shown as a table). Aggregated from the index in the browser: one pass over
  36,017 rows, then only this speaker's canonical rows (at most ~5,600).
  The list: at most 400 rows in full; above that, outlines (by work, series, genre, …: the levels
  that split the rows) whose entries open Browse with the count Browse shows, and only the rows
  no entry holds are listed (AGENTS.md "Pagination and counts"). Every series with recordings is
  shown, grouped by sefer when there are more than 8. On arrival the page is the charts and closed
  groups (`details[data-sec]`): series by sefer, the outlines, the rows grouped by series or by 25.
  The Rebbe's own pages (owner decision 23): every recording is his, so there are no charts by rebbe or by
  work, and the years are not split by rebbe; Sicha Yomi has no year chart, its years being the program's.
-->
<script lang="ts">
  import { isRebbe, type Series, type SpeakerId, type Subject } from '@tlt/data/types';
  import { formatHours, formatCount } from '../../lib/format';
  import { nameOf, labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { browseHref, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { href, router, type Route } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import { place } from '../../lib/place.svelte';
  import T from '../../lib/T.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import { bySeries, getFacts, getFolded, getLook, groupBy, h1, NONE, pass, planList, readRange, yearLabel, yearStacks, type Bar, type Dim, type Fact, type OutlineSection, type Sel } from './model';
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
  /** The Rebbe's own recordings: nothing here divides them by rebbe or by work. */
  const his = $derived(isRebbe(sp));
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
  const stacks = $derived.by(() => {
    const m = yearStacks(yearRows);
    return his ? new Map([...m].map(([y, s]) => [y, new Map([[NONE, [...s.values()].reduce((a, b) => a + b, 0)]])])) : m;
  });
  const yearKeys = $derived(his ? [NONE] : look ? [...look.rebbes.map((r) => r.i), NONE] : []);
  const yearColor = (k: number) => (his ? 'var(--wa-color-brand-60)' : color(k));
  const yearName = (k: number) => (his ? tr('Recordings', 'הקלטות') : label(k, 'rebbe'));
  /** The table's columns beside the total. */
  const yearCols = $derived(his ? [] : yearKeys.filter((k) => [...stacks.values()].some((m) => m.has(k))));
  const withYear = $derived(yearRows.filter((f) => f.y.length).length);
  const listed = $derived(sub(null));
  const listedHours = $derived(listed.reduce((s, f) => s + f.h, 0));

  // At most FULL rows in full; above that, outlines into Browse (model.ts `planList`).
  // Beyond the counted recordings: zichronos pieces inside his own longer recordings (index `pc`), then copies.
  const pieces = $derived(sp && data.index && look ? getFolded(data.index, look, sp.id).length : 0);
  const copies = $derived(sp ? Math.max(0, sp.recordings - (sp.total?.recordings ?? sp.canonical) - pieces) : 0);
  const plan = $derived(data.index && look ? planList(data.index, look, listed, sel, undefined, getFolded(data.index, look, id)) : { sections: [], rest: listed });
  // A remainder no tag can split stays paged, 200 a page, until the data improves (AGENTS.md exception).
  let restPage = $state(1);
  const restPages = $derived(plan.rest.length > 400 ? Math.ceil(plan.rest.length / 200) : 1);
  $effect(() => {
    void plan;
    restPage = 1;
  });
  const restShown = $derived(restPages > 1 ? plan.rest.slice((restPage - 1) * 200, restPage * 200) : plan.rest);
  /** The listed rows in closed groups: by series, or by 25 when one series holds them all. */
  const restGroups = $derived.by((): { key: string; label: string; rows: Fact[] }[] => {
    const gs = data.index ? bySeries(data.index, restShown) : [{ se: null, rows: restShown }];
    if (gs.length > 1) return gs.map((g) => ({ key: g.se ?? '-', label: g.se ? entryLabel('se', g.se) : tr('Not in a series', 'לא בסדרה'), rows: g.rows }));
    const out = [];
    for (let k = 0; k < restShown.length; k += 25) out.push({ key: String(k), label: `${k + 1}–${Math.min(k + 25, restShown.length)}`, rows: restShown.slice(k, k + 25) });
    return out;
  });
  /** Groups start closed once the list is longer than a screen. */
  const closed = $derived(restShown.length > 15);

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

  // His series and teacher folders with recordings, largest first; progress from the player's finished marks.
  const mySeries = $derived((data.series ?? []).filter((s) => s.speaker_id === id && s.r.length).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)));
  /** Every series; grouped by sefer (top-level work) when there are more than 8. */
  const seriesGroups = $derived.by((): { key: string; label: string; list: Series[]; n: number }[] => {
    if (mySeries.length <= 8 || !look) return [{ key: '', label: '', list: mySeries, n: 0 }];
    const m = new Map<string, { key: string; label: string; list: Series[]; n: number }>();
    for (const s of mySeries) {
      const w = s.work ? data.subjectBySid(s.work) : undefined;
      const top = w ? look.subjects[look.topWork[w.i]! >= 0 ? look.topWork[w.i]! : w.i] : undefined;
      const key = top ? String(top.i) : '';
      let g = m.get(key);
      if (!g) m.set(key, (g = { key, label: top ? labelOf(top) : tr('Other', 'אחר'), list: [], n: 0 }));
      g.list.push(s);
      g.n += s.r.length;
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
  /**
   * A short series name from its fields: its work (left out inside its sefer's group), then for HM the
   * typed category path below the work without the speaker's category, for otzer the language; a
   * teacher folder's own name.
   */
  const LANGS: Record<string, [string, string]> = { he: ['Hebrew', 'לשון הקודש'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] };
  function seriesName(s: Series, inGroup = false): string {
    if (s.kind === 'teacher_folder') return s.name || s.label;
    const work = s.work ? labelOf(data.subjectBySid(s.work)) : '';
    let tail: string[];
    if (s.src === 'otzer') {
      const ln = s.lang ? LANGS[s.lang] : undefined;
      tail = ln ? [tr(ln[0], ln[1])] : [];
    } else if (s.segments) {
      const k = s.segments.findLastIndex((x) => x.seg === 'work');
      tail = s.segments
        .slice(k + 1)
        .filter((x) => x.seg !== 'speaker' && x.seg !== 'structural')
        .slice(-2)
        .map((x) => x.label);
    } else return s.name || s.label;
    return (inGroup && tail.length ? tail : [work, ...tail]).filter(Boolean).join(' · ') || s.name || s.label;
  }
  const hrs = (h: number) => `${formatHours(h, ui.lang)} ${tr('h', 'ש׳')}`;
  const recs = (n: number) => `${formatCount(n, ui.lang)} ${n === 1 ? tr('recording', 'הקלטה') : tr('recordings', 'הקלטות')}`;

  // Breadcrumb, and the speakers ranked by hours on either side.
  const ranked = $derived((data.speakers ?? []).filter((s) => s.canonical > 0 && !isRebbe(s)).sort((a, b) => b.hours - a.hours || a.id - b.id));
  $effect(() => {
    if (!sp) return;
    // The Rebbe is not one of the speakers: no "Speakers" above him, no next and previous; Sicha Yomi is under him.
    if (isRebbe(sp)) {
      const r = (data.speakers ?? []).find((s) => s.role === 'rebbe');
      place.set({ trail: [{ href: '/', label: tr('Explore', 'סייר') }, ...(sp.role === 'rebbe_collection' && r ? [{ href: `/speakers/${r.id}`, label: nameOf(r) }] : [])], current: nameOf(sp) });
      return;
    }
    const k = ranked.findIndex((s) => s.id === id);
    const link = (s: typeof sp | undefined) => (s ? { href: `/speakers/${s.id}`, label: nameOf(s) } : null);
    place.set({ trail: [{ href: '/speakers', label: tr('Speakers', 'מגידי שיעור') }], current: nameOf(sp), prev: link(ranked[k - 1]), next: link(ranked[k + 1]), sibs: tr('Speakers by hours', 'מגידי שיעור לפי שעות') });
  });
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
    <h1><a href={archiveUrl(sp.path)} title={tr('Speaker page on the archive', 'דף מגיד השיעור בארכיון')}><bdi dir="auto">{nameOf(sp)}</bdi></a></h1>
    {#if sp.sites?.length}
      <div class="own">
        <span>{#if sp.sites.length > 1}<T en="His own sites:" he="האתרים שלו:" />{:else}<T en="His own site:" he="האתר שלו:" />{/if}</span>
        <ul>
          {#each sp.sites as s (s.url)}
            <li><a href={s.url} rel="external noopener"><T en={s.name.en} he={s.name.he} />{#if s.kind !== 'youtube'}{' '}<span class="host" dir="ltr">{new URL(s.url).hostname.replace(/^www\./, '')}</span>{/if} <span aria-hidden="true">↗</span></a></li>
          {/each}
        </ul>
      </div>
    {/if}
    <p class="quiet">
      {formatCount(sp.total?.recordings ?? sp.canonical, ui.lang)} <T en="recordings" he="הקלטות" /> · {formatHours(sp.total?.hours ?? sp.hours, ui.lang)} <T en="hours" he="שעות" />
      {#if copies > 0}· {formatCount(copies, ui.lang)} <T en="more are copies, counted once" he="נוספות הן עותקים, נספרות פעם אחת" />{/if}
      {#if pieces > 0}· {formatCount(pieces, ui.lang)} <T en="more are parts of his longer recordings, listed with them" he="נוספות הן חלקים מהקלטות ארוכות שלו, ומופיעות איתן" />{/if}
    </p>
    {#if sp.role === 'rebbe_collection'}<p><T en="Sichos of the Rebbe, in his own voice: a short selection for each day." he="שיחות של הרבי, בקולו: קטע קצר לכל יום." /> <a href="https://thedailysicha.com/" rel="external noopener">thedailysicha.com</a></p>{/if}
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
      {:else if sp.role === 'rebbe'}
        <span class="quiet"><T en="Select a range of years to filter the rest." he="בחרו טווח שנים כדי לסנן את השאר." /></span>
      {:else if !his}
        <span class="quiet"><T en="Select a bar, a tile or a range of years to filter the rest." he="בחרו עמודה, אריח או טווח שנים כדי לסנן את השאר." /></span>
      {/if}
      <a class="browse" href={browse}><T en="Open in Browse" he="פתח בעיון" /></a>
    </div>

    {#if sp.role !== 'rebbe_collection'}
    <div class="charts">
      {#if !his}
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
      {/if}
      <section class="card wide">
        <div class="ch">
          <h2>{#if his}<T en="By year" he="לפי שנה" />{:else}<T en="Year of the text taught" he="שנת הטקסט הנלמד" />{/if}</h2>
          <button class="link" aria-pressed={tables.has('year')} onclick={() => toggleTable('year')}>{tables.has('year') ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button>
        </div>
        <p class="note">
          {#if !his}<T en="The year a maamar or sicha was said or written, not the date of the class." he="השנה שבה נאמר או נכתב המאמר או השיחה, לא תאריך השיעור." />{/if}
          {formatCount(withYear, ui.lang)} <T en="of these recordings carry a year." he="מההקלטות האלה נושאות שנה." />
        </p>
        {#if tables.has('year')}
          <div class="tw">
            <table>
              <thead><tr><th><T en="Year" he="שנה" /></th><th><T en="Recordings" he="הקלטות" /></th>{#each yearCols as k (k)}<th>{label(k, 'rebbe')}</th>{/each}</tr></thead>
              <tbody>
                {#each [...stacks.entries()].sort((a, b) => a[0] - b[0]) as [yr, m] (yr)}
                  <tr class:on={sel.from !== null && yr >= sel.from && yr <= (sel.to ?? sel.from)}>
                    <td><button class="link" onclick={() => setRange(yr, yr)}>{yearLabel(yr, ui.lang)}</button></td>
                    <td>{[...m.values()].reduce((a, b) => a + b, 0)}</td>
                    {#each yearCols as k (k)}<td>{m.get(k) ?? ''}</td>{/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <YearChart {stacks} keys={yearKeys} color={yearColor} name={yearName} from={sel.from} to={sel.to} onrange={setRange} height={150} label={tr('Recordings by year of the text taught; arrow keys move, Shift extends, Enter selects', 'הקלטות לפי שנת הטקסט; חיצים לתזוזה, Shift להרחבה, Enter לבחירה')} />
        {/if}
      </section>
    </div>
    {/if}

    {#if mySeries.length}
      <section class="series" id="series">
        <div class="ch">
          <h2><T en="Series" he="סדרות" /> <span class="quiet">({formatCount(mySeries.length, ui.lang)})</span></h2>
          {#if start !== null}<span class="quiet note"><T en="Start here: the first part of his largest series." he="התחילו כאן: החלק הראשון של הסדרה הגדולה שלו." /></span>{/if}
        </div>
        {#if start !== null}<RecordingRow o={start} showSpeaker={false} />{/if}
        {#if seriesGroups.length > 1}
          <div class="gs">
            {#each seriesGroups as g (g.key)}
              <details data-sec id="g-w{g.key || 'x'}">
                <summary><h3 dir="auto">{g.label}</h3> <span class="quiet n">{formatCount(g.list.length, ui.lang)} {g.list.length === 1 ? tr('series', 'סדרה') : tr('series', 'סדרות')} · {formatCount(g.n, ui.lang)}</span></summary>
                {@render cards(g.list, true)}
              </details>
            {/each}
          </div>
        {:else}
          {@render cards(mySeries, false)}
        {/if}
      </section>
    {/if}

    <section class="list" id="recordings">
      <div class="ch">
        <h2><T en="Recordings" he="הקלטות" /> <span class="quiet">({formatCount(listed.length, ui.lang)} · {hrs(h1(listedHours))})</span></h2>
        {#if plan.rest.length}
          <button class="link" onclick={() => queueRows(plan.rest)}><T en="Queue the listed" he="הוסף לתור את הרשומות" /></button>
        {/if}
      </div>
      {#if !plan.sections.length && !plan.rest.length}
        <p class="quiet"><T en="No recordings match." he="אין הקלטות מתאימות." /></p>
      {/if}
      <div class="gs">
        {#each plan.sections as sec (sec.level)}
          <details data-sec id="o-{sec.level}">
            <summary><h3>{his && (sec.level === 'year' || sec.level === 'page') ? tr('By year', 'לפי שנה') : tr(...LEVEL_NAMES[sec.level])}</h3> <span class="quiet n">{formatCount(sec.entries.length, ui.lang)}</span></summary>
            <ul class="ol">
              {#each sec.entries as e (e.v)}
                <li><a dir="auto" href={entryHref(sec.level, e.v)}>{entryLabel(sec.level, e.v)}</a> <span class="quiet">{formatCount(e.n, ui.lang)}</span></li>
              {/each}
            </ul>
          </details>
        {/each}
        {#if plan.sections.length && plan.rest.length}
          <details data-sec id="o-rest">
            <summary><h3>{tr('Not in these groups', 'לא בקבוצות אלה')}</h3> <span class="quiet n">{recs(plan.rest.length)}</span></summary>
            {@render rest()}
          </details>
        {/if}
      </div>
      {#if !plan.sections.length}{@render rest()}{/if}
    </section>
  {/if}
{/if}

{#snippet rest()}
  {#each restGroups as g (g.key)}
    {#if closed || restGroups.length > 1}
      <details data-sec id="r-{g.key}" open={!closed}>
        <summary><h4 dir="auto">{g.label}</h4> <span class="quiet n">{recs(g.rows.length)}</span></summary>
        {#each g.rows as f (f.o)}<RecordingRow o={f.o} showSpeaker={false} />{/each}
      </details>
    {:else}
      {#each g.rows as f (f.o)}<RecordingRow o={f.o} showSpeaker={false} />{/each}
    {/if}
  {/each}
  {#if restPages > 1}
    <p class="quiet" data-paged-why><T en="No tag groups these recordings, so they are paged:" he="אין תיוג שמקבץ הקלטות אלה, לכן הן מחולקות לעמודים:" />
      {#each Array.from({ length: restPages }, (_, k) => k + 1) as p (p)}
        <button class="link" aria-current={p === restPage ? 'page' : undefined} disabled={p === restPage} onclick={() => (restPage = p)}>{p}</button>
      {/each}
    </p>
  {/if}
{/snippet}

{#snippet cards(list: Series[], inGroup: boolean)}
  <ul class="sl">
    {#each list as s (s.id)}
      {@const p = progress(s)}
      <li>
        <svg class="ring" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
          <circle cx="18" cy="18" r="15" class="rt" />
          {#if p.started}<circle cx="18" cy="18" r="15" class="rf" stroke-dasharray="{(p.done / Math.max(1, s.r.length)) * 94.25} 94.25" transform="rotate(-90 18 18)" />{/if}
        </svg>
        <div class="sm">
          <a dir="auto" href={browseHref({ filter: { se: [s.id] } }, null)} title={seriesName(s)}>{seriesName(s, inGroup)}</a>
          <span class="quiet">
            {#if p.started}{p.done}/{s.r.length} <T en="finished" he="נשמעו" />{:else}{recs(s.r.length)}{/if} · {hrs(s.hours)}
          </span>
        </div>
        {#if p.next !== null}
          <button class="play" onclick={() => player.play(p.next!)} aria-label={p.started ? tr('Continue', 'המשך') : tr('Play the first part', 'נגן את החלק הראשון')}>{p.started ? tr('Continue', 'המשך') : tr('Play', 'נגן')}</button>
        {/if}
      </li>
    {/each}
  </ul>
{/snippet}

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
  .own,
  .own ul {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .own {
    margin-block-end: var(--wa-space-xs);
  }
  .own li {
    margin: 0;
  }
  .own a {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.5em;
    padding: var(--wa-space-2xs) var(--wa-space-m);
    border: 1px solid var(--wa-color-brand-border-loud);
    border-radius: 999px;
    background: var(--wa-color-brand-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
    font-weight: 600;
    text-decoration: none;
  }
  .own a:hover {
    text-decoration: underline;
  }
  .own .host {
    font-size: var(--wa-font-size-s);
    font-weight: normal;
  }
  .gs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    align-items: start;
    gap: var(--wa-space-2xs) var(--wa-space-m);
  }
  details {
    margin: 0;
  }
  details::details-content {
    padding: 0;
  }
  details[open]::details-content {
    padding: var(--wa-space-xs) var(--wa-space-s);
  }
  details[open] {
    grid-column: 1 / -1;
  }
  summary {
    gap: var(--wa-space-s);
    padding: var(--wa-space-xs) var(--wa-space-s);
  }
  summary > :is(h3, h4) {
    display: inline;
    margin: 0;
    font-size: var(--wa-font-size-m);
  }
  .n {
    font-size: var(--wa-font-size-s);
    white-space: nowrap;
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
