<!--
  The speakers (concept-interactive.md §5): a field of circles sized by hours, grouped by each
  speaker's main language, with a name filter. The Rebbe is not one of the circles (owner decision 23):
  he and the collections of his sichos stand on their own above them. Speakers with five or more recordings by
  default (`all=1` shows the rest), `q` filters names, `tbl=1` shows the table.
-->
<script lang="ts">
  import { hierarchy, pack } from 'd3-hierarchy';
  import { isRebbe, type LangCode, type Speaker, type SpeakerId } from '@tlt/data/types';
  import { formatHours, formatCount } from '../../lib/format';
  import { nameOf, tr, ui } from '../../lib/i18n.svelte';
  import { router, type Route } from '../../lib/router.svelte';
  import { data } from '../../lib/data.svelte';
  import T from '../../lib/T.svelte';
  import { foldedHere } from './model';

  let { route }: { route: Route } = $props();

  const q = $derived(route.query.get('q') ?? '');
  const all = $derived(route.query.get('all') === '1');
  const asTable = $derived(route.query.get('tbl') === '1');

  type Lang = LangCode | 'x';
  const LANGS: Lang[] = ['yi', 'en', 'he', 'x'];
  const langName = (l: Lang) =>
    l === 'he' ? tr('Hebrew', 'עברית') : l === 'yi' ? tr('Yiddish', 'יידיש') : l === 'en' ? tr('English', 'אנגלית') : tr('Language not given', 'שפה לא צוינה');

  /** Each speaker's most common language over his canonical rows (one pass over the index). */
  const mainLang = $derived.by(() => {
    const x = data.index;
    const m = new Map<SpeakerId, Lang>();
    if (!x) return m;
    const counts = new Map<SpeakerId, Record<string, number>>();
    for (let o = 0; o < x.n; o++) {
      const s = x.sp[o];
      if (s == null || x.c[o] != null || x.dup?.[o]) continue;
      if (foldedHere(x, o, s)) continue; // a zichronos piece of the same speaker's full recording
      let c = counts.get(s);
      if (!c) counts.set(s, (c = {}));
      const l = x.l[o] ?? 'x';
      c[l] = (c[l] ?? 0) + 1;
    }
    for (const [s, c] of counts) m.set(s, (Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'x') as Lang);
    return m;
  });

  const norm = (s: string) => s.toLocaleLowerCase().replace(/[֑-ׇ"'׳״.]/g, '');
  const rebbe = $derived((data.speakers ?? []).find((s) => s.role === 'rebbe'));
  const collections = $derived((data.speakers ?? []).filter((s) => s.role === 'rebbe_collection'));
  const teachers = $derived((data.speakers ?? []).filter((s) => !isRebbe(s)));
  const list = $derived.by(() => {
    const n = norm(q.trim());
    return teachers
      .filter((s) => (all || s.recordings >= 5) && (!n || norm(`${s.name_en ?? ''} ${s.name_he ?? ''}`).includes(n)))
      .sort((a, b) => b.hours - a.hours || a.id - b.id);
  });
  const hidden = $derived(teachers.filter((s) => s.recordings < 5).length);

  let w = $state(800);
  const H = $derived(Math.round(Math.min(w, 620)));
  interface N {
    lang?: Lang;
    s?: Speaker;
    children?: N[];
  }
  const nodes = $derived.by(() => {
    const groups = LANGS.map((lang) => ({ lang, children: list.filter((s) => (mainLang.get(s.id) ?? 'x') === lang).map((s) => ({ s })) })).filter((g) => g.children.length);
    const root = hierarchy<N>({ children: groups })
      .sum((d) => (d.s ? Math.max(d.s.hours, 0.5) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    pack<N>().size([w, H]).padding((d) => (d.depth === 0 ? 6 : d.depth === 1 ? Math.max(3, w / 60) : 1))(root);
    const ps = root.descendants() as Array<(typeof root) & { x: number; y: number; r: number }>;
    return {
      groups: ps.filter((d) => d.depth === 1).map((d) => ({ lang: d.data.lang!, x: d.x, y: d.y, r: d.r, n: d.children?.length ?? 0 })),
      leaves: ps.filter((d) => d.depth === 2).map((d) => ({ s: d.data.s!, x: d.x, y: d.y, r: d.r })),
    };
  });
  const fill: Record<Lang, string> = {
    yi: 'var(--wa-color-blue-60)',
    en: 'var(--wa-color-green-60)',
    he: 'var(--wa-color-orange-60)',
    x: 'var(--wa-color-gray-60)',
  };
  let focus = $state<Speaker | null>(null);
  const cut = (s: string, r: number) => {
    const m = Math.floor((r * 2 - 6) / 6.5);
    return s.length > m ? (m > 4 ? s.slice(0, m - 1) + '…' : '') : s;
  };
  function go(e: MouseEvent, id: SpeakerId) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.navigate(`/speakers/${id}`);
  }
</script>

<h1><T en="Speakers" he="מגידי שיעור" /></h1>
{#if rebbe}
  <section class="rebbe" data-testid="rebbe">
    <h2><a href="/speakers/{rebbe.id}"><bdi dir="auto">{nameOf(rebbe)}</bdi></a></h2>
    <p><T en="Sichos, maamarim and farbrengens in the Rebbe’s own voice" he="שיחות, מאמרים והתוועדויות בקולו של הרבי" /></p>
    {#each collections as s (s.id)}
      <p><a href="/speakers/{s.id}"><bdi dir="auto">{nameOf(s)}</bdi></a>: <T en="a short sicha of the Rebbe for each day" he="שיחה קצרה של הרבי לכל יום" /></p>
    {/each}
  </section>
{/if}

<p class="quiet"><T en="Circle size is hours of recordings; circles are grouped by each speaker's main language." he="גודל העיגול הוא שעות ההקלטות; העיגולים מקובצים לפי השפה העיקרית של כל מגיד שיעור." /></p>

<div class="bar">
  <input
    type="search"
    value={q}
    placeholder={tr('Filter by name', 'סינון לפי שם')}
    aria-label={tr('Filter by name', 'סינון לפי שם')}
    oninput={(e) => router.updateQuery({ q: e.currentTarget.value || null })}
  />
  <label><input type="checkbox" checked={all} onchange={(e) => router.updateQuery({ all: e.currentTarget.checked }, { replace: false })} /> <T en={`Include ${hidden} with fewer than five recordings`} he={`כולל ${hidden} עם פחות מחמש הקלטות`} /></label>
  <button class="link" aria-pressed={asTable} onclick={() => router.updateQuery({ tbl: !asTable }, { replace: false })}>{asTable ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}</button>
</div>

{#if !data.speakers || !data.index}
  <p class="quiet"><T en="Loading…" he="טוען…" /></p>
{:else if !list.length}
  <p class="quiet"><T en="No speaker matches." he="אין מגיד שיעור מתאים." /></p>
{:else if asTable}
  <div class="tw">
    <table>
      <thead><tr><th><T en="Speaker" he="מגיד שיעור" /></th><th><T en="Main language" he="שפה עיקרית" /></th><th><T en="Recordings" he="הקלטות" /></th><th><T en="Hours" he="שעות" /></th></tr></thead>
      <tbody>
        {#each list as s (s.id)}
          <tr><td><a href="/speakers/{s.id}"><bdi dir="auto">{nameOf(s)}</bdi></a></td><td>{langName(mainLang.get(s.id) ?? 'x')}</td><td>{formatCount(s.total?.recordings ?? s.canonical, ui.lang)}</td><td>{formatHours(s.total?.hours ?? s.hours, ui.lang)}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="pack" bind:clientWidth={w}>
    <svg viewBox="0 0 {w} {H}" width={w} height={H} role="group" aria-label={tr('Speakers by hours', 'מגידי שיעור לפי שעות')}>
      {#each nodes.groups as g (g.lang)}
        <circle class="grp" cx={g.x} cy={g.y} r={g.r} />
      {/each}
      {#each nodes.leaves as l (l.s.id)}
        <a
          href="/speakers/{l.s.id}"
          aria-label={`${nameOf(l.s)}: ${formatHours(l.s.total?.hours ?? l.s.hours, ui.lang)} ${tr('hours', 'שעות')}, ${l.s.total?.recordings ?? l.s.canonical} ${tr('recordings', 'הקלטות')}`}
          onclick={(e) => go(e, l.s.id)}
          onfocus={() => (focus = l.s)}
          onblur={() => (focus = null)}
          onpointerenter={() => (focus = l.s)}
          onpointerleave={() => (focus = null)}
        >
          <circle cx={l.x} cy={l.y} r={l.r} fill={fill[mainLang.get(l.s.id) ?? 'x']} />
          {#if l.r > 20}
            <text x={l.x} y={l.y + 4} text-anchor="middle">{cut(nameOf(l.s), l.r)}</text>
          {/if}
        </a>
      {/each}
      {#each nodes.groups as g (g.lang)}
        <text class="gl" x={g.x} y={g.y - g.r + 16} text-anchor="middle">{langName(g.lang)} ({g.n})</text>
      {/each}
    </svg>
    <p class="out" aria-live="polite">
      {#if focus}<bdi dir="auto">{nameOf(focus)}</bdi>: {formatHours(focus.total?.hours ?? focus.hours, ui.lang)} <T en="hours" he="שעות" />, {formatCount(focus.total?.recordings ?? focus.canonical, ui.lang)} <T en="recordings" he="הקלטות" />{:else}&nbsp;{/if}
    </p>
  </div>
{/if}

<style>
  .quiet {
    color: var(--wa-color-text-quiet);
  }
  .rebbe {
    margin: var(--wa-space-m) 0 var(--wa-space-l);
    padding: var(--wa-space-s) var(--wa-space-m);
    border-inline-start: 4px solid var(--wa-color-brand-border-loud);
    background: var(--wa-color-surface-raised);
  }
  .rebbe :is(h2, p) {
    margin: 0;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-s) var(--wa-space-m);
    align-items: center;
    margin: var(--wa-space-m) 0;
  }
  input[type='search'] {
    font: inherit;
    padding: 0.35em 0.7em;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    background: var(--wa-color-surface-default);
    color: inherit;
    width: min(100%, 22rem);
    height: auto;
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
    cursor: pointer;
    text-decoration: underline;
  }
  svg {
    display: block;
    direction: ltr;
  }
  .grp {
    fill: var(--wa-color-surface-raised);
    stroke: var(--wa-color-surface-border);
  }
  svg a {
    outline: none;
    text-decoration: none;
  }
  svg a:hover circle,
  svg a:focus-visible circle {
    stroke: var(--wa-color-text-normal);
    stroke-width: 2.5;
  }
  svg a text {
    text-decoration: none;
    fill: var(--wa-color-gray-05);
    font-size: 11px;
    pointer-events: none;
  }
  .gl {
    fill: var(--wa-color-text-normal);
    paint-order: stroke;
    stroke: var(--wa-color-surface-default);
    stroke-width: 4px;
    font-size: 13px;
    font-weight: 600;
  }
  .out {
    min-height: 1.4em;
    color: var(--wa-color-text-quiet);
  }
  .tw {
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th,
  td {
    text-align: start;
    padding: 0.25em 0.5em;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  td + td + td,
  th + th + th {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
</style>
