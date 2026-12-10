<!--
  Browse (X3, concept-interactive.md §2): narrow all recordings by any combination of facets.
  The whole state is the query string (lib/browse.ts plus model.ts's local keys); every change
  asks the worker for the matching rows and every group's live counts in one round trip.
  The result list is windowed over the page scroll (fixed row height), sortable, groupable.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { tick } from 'svelte';
  import type { FacetGroup, FacetValue, Filter } from '@tlt/data-client';
  import type { ViewProps } from '../../lib/view';
  import type { QueryResult, Sort } from '../../lib/engine-protocol';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { router } from '../../lib/router.svelte';
  import { readBrowse, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { num as formatCount, hrs as formatHours } from './model';
  import T from '../../lib/T.svelte';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import Rail from './Rail.svelte';
  import { place } from '../../lib/place.svelte';
  import { DURS, LANGS, SRCS, RAIL, fullFilter, isOpen, keyOf, readLocal, tokenOf, yearList, type Grouping, type OpenState } from './model';

  let { route }: ViewProps = $props();

  void data.load('index', 'subjects', 'speakers', 'series').catch(() => {});

  // `live` is the URL as it is now and drives the queries and the controls; `shown` is the
  // state of the results on screen (the rail, the chips and the list change together, once,
  // when the results arrive, rather than twice).
  const look = $derived(data.subjects ? slugMap(data.subjects) : null);
  const years = $derived(data.subjects ? yearList(data.subjects) : []);
  const live = $derived.by(() => {
    const bs = readBrowse(route.query, look);
    const local = readLocal(route.query);
    return { bs, local, filter: fullFilter(bs.filter, local, years) };
  });
  let snap = $state.raw<typeof live | null>(null);
  const shown = $derived(snap ?? live);
  const bs = $derived(live.bs);
  const sort = $derived<Sort>(bs.sort ?? (bs.text ? 'relevance' : 'ordinal'));

  let res = $state.raw<QueryResult | null>(null);
  let failed = $state(false);
  /** Results applied so far (`data-seq`: the browser test waits on it). */
  let seq = $state(0);
  let hours = $state<number | null>(null);
  /** Rail groups the user opened or closed; counts are asked only for open groups. */
  let open = $state<OpenState>({});
  const countGroups = $derived([...RAIL.filter((g) => isOpen(open, g, live.filter, live.local)), 'copy', 'pl'] as FacetGroup[]);

  // The list is paged: the first query brings PAGE rows with the counts (a small message, so
  // a filter change paints at once); scrolling asks for further pages. Grouping needs every
  // row, so a grouped list asks for all of them.
  const PAGE = 100;
  const base = $derived({ filter: live.filter, text: bs.text, canonical: !bs.copies, sort, desc: bs.desc });
  let pages = $state.raw(new Map<number, readonly number[]>());
  let pending = new Set<number>();

  $effect(() => {
    if (!look) return;
    const q = base;
    const now = live;
    const all = now.local.group !== null;
    let stale = false;
    pending = new Set();
    engine.query({ ...q, limit: all ? 1e7 : PAGE, counts: countGroups }).then(
      (r) => {
        if (stale) return;
        res = r;
        snap = now;
        pages = new Map([[0, r.rows]]);
        failed = false;
        seq++;
        hours = null;
        // Hours of the whole result, after the paint (a transferred array, no copy).
        setTimeout(() => {
          if (stale) return;
          engine.select(q).then((os) => {
            if (stale || !data.index) return;
            let s = 0;
            for (const o of os) s += data.index.d[o] ?? 0;
            hours = s / 3600;
          });
        }, 50);
      },
      () => !stale && (failed = true),
    );
    return () => (stale = true);
  });
  function need(p: number) {
    if (shown.local.group || pages.has(p) || pending.has(p)) return;
    pending.add(p);
    const q = base;
    const mine = pending;
    engine.query({ ...q, offset: p * PAGE, limit: PAGE }).then((r) => {
      if (mine !== pending) return;
      pages = new Map(pages).set(p, r.rows);
    });
  }
  const rowAt = (i: number): number | undefined => (shown.local.group ? undefined : pages.get(Math.floor(i / PAGE))?.[i % PAGE]);

  const cmap = $derived(new Map(Object.entries(res?.counts ?? {}).map(([g, l]) => [g, new Map(l)])));
  const count = (g: FacetGroup, v: FacetValue) => cmap.get(g)?.get(v) ?? 0;

  // ---- changing the URL -------------------------------------------------------------------

  function toggle(g: FacetGroup, v: FacetValue) {
    const subjects = data.subjects ?? [];
    const key = keyOf(g);
    const tok = tokenOf(g, v, subjects);
    const cur = route.query.getAll(key);
    const on = cur.includes(tok);
    const patch: Record<string, string[]> = { [key]: on ? cur.filter((x) => x !== tok) : [...cur, tok] };
    if (on && g === 'work') {
      // Dropping a work drops its sections.
      const under = (i: number): boolean => {
        for (let p = subjects[i]?.parent ?? null; p !== null; p = subjects[p]?.parent ?? null) if (p === v) return true;
        return false;
      };
      patch['section'] = (bs.filter.section ?? []).filter((s) => !under(s as number)).map((s) => tokenOf('section', s, subjects));
    }
    router.updateQuery(patch, { replace: false });
  }
  const setYears = (r: [number, number] | null) => router.updateQuery({ years: r ? `${r[0]}-${r[1]}` : null }, { replace: false });
  function clearAll() {
    const q = new URLSearchParams();
    if (bs.sort) q.set('sort', bs.sort);
    if (live.local.group) q.set('group', live.local.group);
    router.navigate('/browse' + (q.size ? '?' + q : ''), { scroll: false });
  }

  // ---- chips and the single-entity banner -------------------------------------------------

  type Chip = { g: FacetGroup; v: FacetValue; label: string; href: string | null };
  function describe(g: FacetGroup, v: FacetValue): Chip {
    const s = typeof v === 'number' ? data.subjects?.[v] : undefined;
    let label = String(v);
    let href: string | null = null;
    if (g === 'sp') {
      const sp = data.speaker(v as number);
      label = nameOf(sp) || label;
      href = sp ? sp.path : null;
    } else if (g === 'se') {
      const se = data.seriesOf(String(v));
      label = se ? se.label_parts.slice(-2).join(' / ') || se.label : label;
      href = se ? se.path : null;
    } else if (g === 'l') {
      label = pick({ en: LANGS[v]?.[0] ?? null, he: LANGS[v]?.[1] ?? null }) || label;
      href = `/languages/${v}`;
    } else if (g === 'src') label = pick({ en: SRCS[v]?.[0] ?? null, he: SRCS[v]?.[1] ?? null }) || label;
    else if (g === 'dur') label = pick({ en: DURS[v as number]?.[0] ?? null, he: DURS[v as number]?.[1] ?? null });
    else if (g === 'copy') label = tr('Also on the other site', 'גם באתר השני');
    else if (g === 'pl') label = tr('Plays here', 'ניתן להשמעה כאן');
    else if (s) {
      const parent = s.facet === 'section' && s.parent !== null ? data.subjects?.[s.parent] : undefined;
      label = (parent ? labelOf(parent) + ' ' : '') + (labelOf(s) || s.slug);
      href = s.path;
    }
    return { g, v, label, href };
  }
  const chips = $derived.by(() => {
    void ui.lang;
    const out: Chip[] = [];
    for (const [g, vs] of Object.entries(shown.bs.filter) as [FacetGroup, FacetValue[]][]) for (const v of vs) out.push(describe(g, v));
    if (shown.local.copy) out.push(describe('copy', 1));
    return out;
  });
  const single = $derived(chips.length === 1 && !shown.local.years && !shown.bs.text && chips[0]!.href ? chips[0]! : null);
  function unchip(c: Chip) {
    if (c.g === 'copy') router.updateQuery({ copy: null }, { replace: false });
    else toggle(c.g, c.v);
  }

  // ---- the list: grouping and windowing ---------------------------------------------------

  type Head = { h: string; n: number; g: FacetGroup | null; v: FacetValue | null };
  type Item = number | Head;
  const workDepth = $derived.by(() => {
    const m = new Map<number, number>();
    for (const s of data.subjects ?? [])
      if (s.facet === 'work') {
        let d = 0;
        for (let p = s.parent; p !== null; p = data.subjects![p]!.parent) d++;
        m.set(s.i, d);
      }
    return m;
  });
  function keyFor(o: number, by: Grouping): string | number | null {
    const ix = data.index!;
    if (by === 'speaker') return ix.sp[o] ?? null;
    if (by === 'series') return ix.se[o] ?? null;
    let best: number | null = null;
    for (const s of ix.f[o] ?? []) {
      const d = workDepth.get(s);
      if (d !== undefined && (best === null || d > workDepth.get(best)!)) best = s;
    }
    return best;
  }
  function headLabel(by: Grouping, k: string | number | null): Head {
    if (k === null)
      return {
        h: by === 'speaker' ? tr('No speaker', 'ללא מגיד שיעור') : by === 'work' ? tr('No work', 'ללא ספר') : tr('No series', 'ללא סדרה'),
        n: 0,
        g: null,
        v: null,
      };
    const g: FacetGroup = by === 'speaker' ? 'sp' : by === 'series' ? 'se' : 'work';
    return { h: describe(g, k).label, n: 0, g, v: k };
  }
  /** The grouped list (every row, with a heading per group), or null when not grouped. */
  const grouped = $derived.by((): Item[] | null => {
    const rows = res?.rows ?? [];
    const by = shown.local.group;
    if (!by || !data.index) return null;
    void ui.lang;
    const m = new Map<string | number | null, number[]>();
    for (const o of rows) {
      const k = keyFor(o, by);
      (m.get(k) ?? m.set(k, []).get(k)!).push(o);
    }
    const out: Item[] = [];
    const keys = [...m.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : m.get(b)!.length - m.get(a)!.length));
    for (const k of keys) {
      const l = m.get(k)!;
      out.push({ ...headLabel(by, k), n: l.length }, ...l);
    }
    return out;
  });

  /** The group headings with their place in the list: the "Jump to group" menu and the sticky heading. */
  const heads = $derived(grouped ? grouped.flatMap((it, at) => (typeof it === 'number' ? [] : [{ ...it, at }])) : []);
  const jump = (at: number) => window.scrollTo({ top: top + at * H });

  // Breadcrumb: Browse, and under one work its parents (each opens Browse on that work).
  $effect(() => {
    const w = bs.filter.work;
    const s = w?.length === 1 ? data.subject(Number(w[0])) : undefined;
    const up = [];
    for (let p = s?.parent; p != null && data.subjects; p = data.subjects[p]!.parent) up.unshift(data.subjects[p]!);
    if (!s) place.set({ trail: [], current: tr('Browse', 'עיון') });
    else place.set({ trail: [{ href: '/browse', label: tr('Browse', 'עיון') }, ...up.map((u) => ({ href: `/browse?${u.facet}=${u.slug}`, label: labelOf(u) }))], current: labelOf(s) });
  });

  const H = 60;
  let listEl = $state<HTMLElement | null>(null);
  let top = $state(0);
  let scrollY = $state(0);
  let vh = $state(800);
  function measure() {
    if (!listEl) return;
    scrollY = window.scrollY;
    vh = window.innerHeight;
    top = listEl.getBoundingClientRect().top + window.scrollY;
  }
  // Measured on scroll and resize only (a stale offset is covered by the overscan), so a
  // filter change forces no layout of its own.
  $effect(() => {
    if (listEl) tick().then(measure);
  });
  const length = $derived(grouped ? grouped.length : (res?.total ?? 0));
  const first = $derived(Math.max(0, Math.floor((scrollY - top) / H) - 4));
  const last = $derived(Math.min(length, Math.ceil((scrollY - top + vh) / H) + 4));
  const visible = $derived.by(() => {
    const out: { it: Item | null; at: number }[] = [];
    for (let at = first; at < last; at++) out.push({ it: grouped ? grouped[at]! : (rowAt(at) ?? null), at });
    return out;
  });
  $effect(() => {
    if (grouped) return;
    for (let p = Math.floor(first / PAGE); p * PAGE < last; p++) need(p);
  });

  async function queueAll() {
    const r = await engine.query({ ...base, limit: 500 });
    player.enqueue(r.rows);
  }

  // ---- phone: the rail as a drawer --------------------------------------------------------
  let railOpen = $state(false);
  let closeBtn = $state<HTMLButtonElement | null>(null);
  $effect(() => {
    if (railOpen) closeBtn?.focus();
  });

  const SORTS: [Sort, string, string][] = [
    ['relevance', 'Best match', 'התאמה'],
    ['ordinal', 'Catalog order', 'סדר הקטלוג'],
    ['title', 'Title', 'כותרת'],
    ['duration', 'Duration', 'אורך'],
    ['part', 'Part order', 'סדר החלקים'],
  ];
  const nFilters = $derived(chips.length + (shown.local.years ? 1 : 0));
</script>

<svelte:window onscroll={measure} onresize={measure} onkeydown={(e) => railOpen && e.key === 'Escape' && (railOpen = false)} />

<div class="bx" data-testid="browse">
  <h1 class="bx-title"><T en="Browse" he="עיון" /></h1>

  <div class="bx-top">
    <input
      class="bx-q"
      type="search"
      value={bs.text}
      placeholder={tr('Filter titles', 'סינון כותרות')}
      aria-label={tr('Filter titles', 'סינון כותרות')}
      oninput={(e) => router.updateQuery({ q: (e.currentTarget as HTMLInputElement).value || null })}
      data-testid="browse-q"
    />
    <button class="bx-btn bx-filters" onclick={() => (railOpen = true)} aria-expanded={railOpen} aria-controls="bx-rail">
      <T en="Filters" he="סינון" />{#if nFilters}&nbsp;<span class="bx-badge">{nFilters}</span>{/if}
    </button>
  </div>

  {#if chips.length || shown.local.years}
    <ul class="bx-chips" aria-label={tr('Active filters', 'מסננים פעילים')}>
      {#each chips as c (c.g + ':' + c.v)}
        <li>
          <button class="bx-chip" onclick={() => unchip(c)} aria-label={tr(`Remove ${c.label}`, `הסר ${c.label}`)}>
            <bdi dir="auto">{c.label}</bdi> <span aria-hidden="true">×</span>
          </button>
        </li>
      {/each}
      {#if shown.local.years}
        <li>
          <button class="bx-chip" onclick={() => setYears(null)} aria-label={tr('Remove the year range', 'הסר טווח שנים')}>
            <bdi dir="ltr">{shown.local.years[0]}–{shown.local.years[1]}</bdi> <span aria-hidden="true">×</span>
          </button>
        </li>
      {/if}
      <li><button class="bx-link" onclick={clearAll}>{tr('Clear all', 'נקה הכל')}</button></li>
    </ul>
  {/if}

  {#if single && single.href}
    <p class="bx-banner" data-testid="browse-entity">
      <T en="This is the page for" he="זה הדף של" />
      <a href={archiveUrl(single.href)}><bdi dir="auto">{single.label}</bdi> <Icon name="external" /></a>
      <T en="in the archive." he="בארכיון." />
    </p>
  {/if}

  <div class="bx-body">
    <aside
      id="bx-rail"
      class="bx-rail"
      class:open={railOpen}
      aria-label={tr('Filters', 'סינון')}
    >
      <div class="bx-rail-head">
        <strong><T en="Filters" he="סינון" /></strong>
        <button class="bx-btn" bind:this={closeBtn} onclick={() => (railOpen = false)}>
          {tr(`Show ${formatCount(res?.total ?? 0, 'en')}`, `הצג ${formatCount(res?.total ?? 0, 'he')}`)}
        </button>
      </div>
      {#if data.subjects}
        <Rail filter={shown.filter} local={shown.local} {years} {count} ontoggle={toggle} onrange={setYears} bind:open />
      {/if}
    </aside>

    <section class="bx-res" aria-labelledby="bx-total">
      <div class="bx-bar">
        <p id="bx-total" class="bx-total" role="status" data-testid="browse-total" data-total={res?.total ?? ''} data-ms={res?.ms.toFixed(1)} data-seq={seq}>
          {#if failed}
            {tr('The search could not run.', 'החיפוש נכשל.')}
          {:else if res === null}
            {tr('Loading…', 'טוען…')}
          {:else}
            {tr(`${formatCount(res.total, 'en')} recordings`, `${formatCount(res.total, 'he')} הקלטות`)}
            {#if hours !== null}<span class="bx-q2">· {formatHours(hours, ui.lang)} {tr('hours', 'שעות')}</span>{/if}
          {/if}
        </p>
        <label class="bx-ctl">
          <span><T en="Sort" he="מיון" /></span>
          <select value={sort} onchange={(e) => router.updateQuery({ sort: (e.currentTarget as HTMLSelectElement).value }, { replace: false })} data-testid="browse-sort">
            {#each SORTS as [k, en, he] (k)}
              {#if k !== 'relevance' || bs.text}<option value={k}>{pick({ en, he })}</option>{/if}
            {/each}
          </select>
        </label>
        <button
          class="bx-btn"
          onclick={() => router.updateQuery({ desc: bs.desc ? null : '1' }, { replace: false })}
          aria-pressed={bs.desc}
          title={tr('Reverse the order', 'הפוך את הסדר')}
          aria-label={tr('Reverse the order', 'הפוך את הסדר')}>{bs.desc ? '↑' : '↓'}</button
        >
        <label class="bx-ctl">
          <span><T en="Group" he="קיבוץ" /></span>
          <select value={live.local.group ?? ''} onchange={(e) => router.updateQuery({ group: (e.currentTarget as HTMLSelectElement).value || null }, { replace: false })} data-testid="browse-group">
            <option value="">{tr('None', 'ללא')}</option>
            <option value="speaker">{tr('Speaker', 'מגיד שיעור')}</option>
            <option value="work">{tr('Work', 'ספר')}</option>
            <option value="series">{tr('Series', 'סדרה')}</option>
          </select>
        </label>
        <label class="bx-ctl">
          <input type="checkbox" checked={bs.copies} onchange={() => router.updateQuery({ copies: bs.copies ? null : '1' }, { replace: false })} />
          <span><T en="Show copies" he="הצג עותקים" /></span>
        </label>
        {#if res && res.total}
          <button class="bx-btn" onclick={queueAll} data-testid="queue-all">
            <Icon name="queue" />
            {res.total > 500 ? tr('Queue the first 500', 'הוסף 500 ראשונות לתור') : tr('Queue all', 'הוסף הכל לתור')}
          </button>
        {/if}
      </div>

      {#if heads.length > 1}
        {@const cur = heads.findLast((h) => h.at * H <= scrollY - top) ?? null}
        <div class="bx-jump">
          <label class="bx-ctl">
            <span><T en="Jump to group" he="קפיצה לקבוצה" /></span>
            <select onchange={(e) => jump(Number((e.currentTarget as HTMLSelectElement).value))} data-testid="browse-jump">
              {#each heads as h (h.at)}<option value={h.at} selected={cur?.at === h.at}>{h.h} ({formatCount(h.n, ui.lang)})</option>{/each}
            </select>
          </label>
          {#if cur}<span class="bx-q2" dir="auto">{cur.h} · {formatCount(cur.n, ui.lang)}</span>{/if}
        </div>
      {:else if !shown.local.group && res && res.total > 400}
        <p class="bx-q2 bx-hint">
          {tr(`${formatCount(res.total, 'en')} recordings. Group them by`, `${formatCount(res.total, 'he')} הקלטות. קבצו לפי`)}
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'speaker' }, { replace: false })}>{tr('speaker', 'מגיד שיעור')}</button> ·
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'work' }, { replace: false })}>{tr('work', 'ספר')}</button> ·
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'series' }, { replace: false })}>{tr('series', 'סדרה')}</button>
        </p>
      {/if}

      <div class="bx-list" bind:this={listEl} style:height={`${length * H}px`} data-testid="browse-rows">
        {#each visible as { it, at } (typeof it === 'number' ? it : 'h' + at)}
          <div class="bx-it" style:top={`${at * H}px`}>
            {#if it === null}
              <div class="bx-ph"></div>
            {:else if typeof it === 'number'}
              <RecordingRow o={it} showSpeaker={shown.local.group !== 'speaker'} />
            {:else}
              <div class="bx-gh">
                {#if it.g && it.v !== null}
                  {@const g = it.g}
                  {@const v = it.v}
                  <button class="bx-link" dir="auto" onclick={() => toggle(g, v)} title={tr('Filter to this', 'סנן לפי זה')}>{it.h}</button>
                {:else}<span>{it.h}</span>{/if}
                <span class="bx-q2">{formatCount(it.n, ui.lang)}</span>
              </div>
            {/if}
          </div>
        {/each}
      </div>
      {#if res && res.total === 0}
        <p class="bx-q2"><T en="No recordings match. Remove a filter to see more." he="אין הקלטות מתאימות. הסירו מסנן כדי לראות עוד." /></p>
      {/if}
    </section>
  </div>
</div>

<style>
  .bx-title {
    margin: 0 0 var(--wa-space-s);
    font-size: var(--wa-font-size-2xl);
  }
  .bx-top {
    display: flex;
    gap: var(--wa-space-s);
  }
  .bx-q {
    flex: 1;
    min-width: 0;
    height: auto;
    margin: 0;
    padding: var(--wa-space-xs) var(--wa-space-s);
    color: inherit;
    font: inherit;
    background: var(--wa-color-surface-lowered);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  .bx-btn,
  .bx-chip,
  .bx-btn,
  .bx-chip,
  select {
    display: inline-flex;
    gap: var(--wa-space-2xs);
    align-items: center;
    width: auto;
    height: auto;
    min-height: 2.25rem;
    margin: 0;
    padding: 0 var(--wa-space-s);
    color: inherit;
    font: inherit;
    font-size: var(--wa-font-size-s);
    background-color: var(--wa-color-surface-raised);
    box-shadow: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    cursor: pointer;
  }
  select {
    padding-inline-end: 2.75rem;
  }
  .bx-btn[aria-pressed='true'] {
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
  }
  .bx-filters {
    display: none;
  }
  .bx-badge {
    min-width: 1.25rem;
    padding: 0 0.35rem;
    color: var(--wa-color-brand-on-loud);
    font-size: var(--wa-font-size-xs);
    text-align: center;
    background: var(--wa-color-brand-fill-loud);
    border-radius: var(--wa-border-radius-pill);
  }
  .bx-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs);
    align-items: center;
    margin: var(--wa-space-s) 0 0;
    padding: 0;
    list-style: none;
  }
  .bx-chip {
    min-height: 1.75rem;
    background: var(--wa-color-brand-fill-quiet);
    border-color: var(--wa-color-brand-border-quiet);
  }
  .bx-link {
    height: auto;
    margin: 0;
    padding: 0;
    box-shadow: none;
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    text-align: start;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .bx-banner {
    margin: var(--wa-space-s) 0 0;
    padding: var(--wa-space-xs) var(--wa-space-s);
    background: var(--wa-color-neutral-fill-quiet);
    border-radius: var(--wa-border-radius-m);
  }
  .bx-body {
    display: grid;
    grid-template-columns: 17rem minmax(0, 1fr);
    gap: var(--wa-space-l);
    align-items: start;
    margin-block-start: var(--wa-space-m);
  }
  .bx-rail {
    position: sticky;
    inset-block-start: 6rem;
    max-height: calc(100dvh - 12rem);
    overflow-y: auto;
    padding-inline-end: var(--wa-space-xs);
    overscroll-behavior: contain;
  }
  .bx-rail-head {
    display: none;
  }
  .bx-jump {
    position: sticky;
    inset-block-start: 4.5rem;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-s);
    padding: var(--wa-space-2xs) 0;
    background: var(--wa-color-surface-default);
  }
  .bx-hint {
    margin: 0 0 var(--wa-space-s);
  }
  .bx-bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs) var(--wa-space-s);
    align-items: center;
    margin-block-end: var(--wa-space-s);
  }
  .bx-total {
    flex: 1 1 100%;
    margin: 0;
    font-weight: var(--wa-font-weight-semibold);
  }
  .bx-q2 {
    color: var(--wa-color-text-quiet);
    font-weight: normal;
    font-size: var(--wa-font-size-s);
  }
  .bx-ctl {
    display: inline-flex;
    width: auto;
    gap: var(--wa-space-2xs);
    align-items: center;
    font-size: var(--wa-font-size-s);
  }
  .bx-ctl input {
    margin: 0;
    accent-color: var(--wa-color-brand-fill-loud);
  }
  .bx-list {
    position: relative;
  }
  .bx-it {
    position: absolute;
    inset-inline: 0;
    height: 60px;
    overflow: hidden;
  }
  .bx-it :global(.xp-row-meta) {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .bx-ph {
    height: 44px;
    margin: 8px;
    background: var(--wa-color-neutral-fill-quiet);
    border-radius: var(--wa-border-radius-m);
    opacity: 0.4;
  }
  .bx-gh {
    display: flex;
    gap: var(--wa-space-s);
    align-items: flex-end;
    height: 100%;
    padding: 0 var(--wa-space-s) var(--wa-space-xs);
    font-weight: var(--wa-font-weight-semibold);
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .bx-gh .bx-link {
    text-align: match-parent;
    overflow: hidden;
    font-size: inherit;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  @media (max-width: 52rem) {
    .bx-filters {
      display: inline-flex;
    }
    .bx-body {
      display: block;
    }
    .bx-rail {
      position: fixed;
      inset: 0;
      z-index: 40;
      display: none;
      max-height: none;
      padding: 0 var(--wa-space-m) var(--wa-space-xl);
      background: var(--wa-color-surface-default);
    }
    .bx-rail.open {
      display: block;
    }
    .bx-rail-head {
      position: sticky;
      inset-block-start: 0;
      z-index: 1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block: var(--wa-space-s);
      background: var(--wa-color-surface-default);
    }
  }
</style>
