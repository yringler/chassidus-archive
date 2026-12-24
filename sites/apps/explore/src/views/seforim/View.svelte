<!--
  /seforim and /seforim/<slug>: the map of rebbe → work → part → section → piece
  (concept-interactive.md §3). The path is the zoomed node (any tree slug; `other-pieces` for
  the pieces with no rebbe or work), `?v=<slug>` the section or piece whose Voices panel is
  open, `?sp=` the teacher chosen in it, `?table=1` the table instead of the chart.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { ViewProps } from '../../lib/view';
  import { data } from '../../lib/data.svelte';
  import { applyPatch, href, router } from '../../lib/router.svelte';
  import { archiveUrl } from '../../lib/config';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import { rebbeColor, UNOWNED, getTree, hoursText, pathTo, type TNode } from './tree';
  import Icicle from './Icicle.svelte';
  import Strip from './Strip.svelte';
  import Table from './Table.svelte';
  import Panel from '../voices/Panel.svelte';
  import { place } from '../../lib/place.svelte';

  let { route }: ViewProps = $props();

  $effect(() => {
    data.load('index', 'subjects', 'speakers').catch(() => {});
  });

  const OTHER = 'other-pieces';
  const tree = $derived(data.index && data.subjects && data.speakers ? getTree(data.index, data.subjects, data.speakers) : null);
  const target = $derived.by(() => {
    if (!tree) return undefined;
    const p = route.params['path'];
    if (!p) return tree.root;
    if (p === OTHER) return tree.byKey.get(UNOWNED);
    return tree.bySlug.get(p);
  });
  // A leaf in the path zooms to its parent with the leaf's Voices open.
  const zoom = $derived(target && !target.children.length && target.parent ? target.parent : target);
  const selected = $derived.by(() => {
    const v = route.query.get('v');
    if (v && tree) return tree.bySlug.get(v);
    return target && target !== zoom ? target : undefined;
  });
  const asTable = $derived(route.query.get('table') === '1');
  const crumbs = $derived(zoom ? pathTo(zoom).slice(1, -1) : []);
  const rebbes = $derived(tree ? tree.root.children.filter((c) => c.s?.facet === 'rebbe') : []);
  const numbered = $derived(zoom ? zoom.children.filter((c) => c.num != null).length : 0);

  const keep = $derived(route.query.get('table') === '1' ? { table: '1' } : {});
  const zoomPath = (x: TNode) => (x.key === UNOWNED ? `/seforim/${OTHER}` : x.s ? `/seforim/${x.s.slug}` : '/seforim');
  const label = (x: TNode) => (x.s ? labelOf(x.s) || x.s.slug : x.key === UNOWNED ? tr('Other maamarim and sichos', 'מאמרים ושיחות נוספים') : tr('Seforim', 'ספרים'));
  const selectHref = (x: TNode) => href(route.path, applyPatch(new URLSearchParams(route.query), { v: x.s?.slug ?? null, sp: null }));

  function openHref(x: TNode): string {
    if (x === zoom) return x.parent ? href(zoomPath(x.parent), keep) : href('/seforim', keep);
    if (x.children.length && x.s?.facet !== 'piece')
      return href(zoomPath(x), { ...keep, v: x.s?.facet === 'section' ? x.s.slug : null });
    if (x.children.length) return href(zoomPath(x), keep);
    return selectHref(x);
  }

  // Breadcrumb: Seforim › … › this level, and › the open section when the panel shows one.
  $effect(() => {
    if (!tree || !zoom || zoom === tree.root) return;
    const trail = [{ href: href('/seforim', keep), label: tr('Seforim', 'ספרים') }, ...crumbs.map((c) => ({ href: href(zoomPath(c), keep), label: label(c) }))];
    if (selected) place.set({ trail: [...trail, { href: href(zoomPath(zoom), keep), label: label(zoom) }], current: label(selected) });
    else place.set({ trail, current: label(zoom) });
  });

  function open(x: TNode) {
    router.navigate(openHref(x));
  }
</script>

<section class="xs" data-testid="seforim">
  {#if !tree}
    <h1>{tr('Seforim', 'ספרים')}</h1>
    <p aria-busy="true">{tr('Loading the catalog…', 'טוען את הקטלוג…')}</p>
  {:else if !zoom}
    <h1>{tr('Seforim', 'ספרים')}</h1>
    <p data-testid="seforim-missing">{tr('No recordings of this text were found.', 'לא נמצאו הקלטות של טקסט זה.')} <a href="/seforim">{tr('All seforim', 'כל הספרים')}</a></p>
  {:else}
    {@const tot = zoom.s?.total}
    <header class="xs-head">
      <h1><bdi dir="auto">{label(zoom)}</bdi></h1>
      <p class="xs-stats" data-testid="seforim-stats" data-tenths={zoom.t}>
        {hoursText(tot ? Math.round(tot.hours * 10) : zoom.t, ui.lang)} {tr('hours', 'שעות')} · {formatCount(tot?.recordings ?? zoom.n, ui.lang)} {tr('recordings', 'הקלטות')} ·
        {formatCount(tot?.speakers ?? zoom.sp, ui.lang)} {tr('teachers', 'מגידי שיעור')}
      </p>
      <p class="xs-links">
        {#if zoom.s || zoom === tree.root}
          <a href={archiveUrl(zoom.s ? zoom.s.path : '/seforim')} data-archive>{tr('Open page', 'פתח דף')} <Icon name="external" /></a>
        {/if}
        {#if zoom.s}<a href={`/browse?${new URLSearchParams([[zoom.s.facet, zoom.s.slug]])}`}>{tr('Open in Browse', 'פתח בעיון')}</a>{/if}
        <button class="xs-toggle" aria-pressed={asTable} onclick={() => router.updateQuery({ table: asTable ? null : '1' })} data-testid="table-toggle">
          {asTable ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}
        </button>
      </p>
    </header>

    <div class="xs-body" class:split={!!selected}>
    <div class="xs-map">
    {#if asTable}
      <Table {zoom} {openHref} />
    {:else}
      <p class="xs-key">
        {#if zoom === tree.root}
          {#each rebbes as r (r.key)}
            <span class="xs-sw" style:--c={rebbeColor(r.hue)}></span><bdi dir="auto">{label(r)}</bdi>
          {/each}
          <span class="xs-sw" style:--c="var(--wa-color-gray-60)"></span>{tr('no rebbe', 'ללא רבי')}.
        {/if}
        {tr('Height is hours; a darker shade means more teachers. Click to open; the first column goes back up.', 'הגובה הוא שעות; גוון כהה יותר הוא יותר מגידי שיעור. לחיצה פותחת; העמודה הראשונה חוזרת למעלה.')}
      </p>
      <Icicle {zoom} {selected} onopen={open} />
    {/if}

    {#if numbered >= 5}
      <Strip {zoom} {selected} cellHref={selectHref} />
    {/if}
    </div>

    {#if selected}
      {#key selected.key}
        <Panel node={selected} {route} />
      {/key}
    {/if}
    </div>
  {/if}
</section>

<style>
  /* From 1100 px the open panel sits beside the map, so both are on the first screen. */
  @media (min-width: 1100px) {
    .xs-body.split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: var(--wa-space-l);
      align-items: start;
    }
    .xs-body.split :global(.xvp) {
      margin-block-start: 0;
    }
  }
  .xs-head h1 {
    margin: var(--wa-space-2xs) 0;
  }
  .xs-stats {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .xs-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-xs) var(--wa-space-m);
    margin: var(--wa-space-s) 0;
    font-size: var(--wa-font-size-s);
  }
  .xs-toggle {
    margin-inline-start: auto;
    padding: var(--wa-space-2xs) var(--wa-space-s);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    color: var(--wa-color-text-normal);
    background: var(--wa-color-surface-raised);
    font: inherit;
    cursor: pointer;
  }
  .xs-key {
    margin: 0 0 var(--wa-space-xs);
    font-size: var(--wa-font-size-xs);
    color: var(--wa-color-text-quiet);
  }
  .xs-sw {
    display: inline-block;
    width: 0.8em;
    height: 0.8em;
    margin-inline: var(--wa-space-xs) var(--wa-space-2xs);
    border-radius: 2px;
    background: var(--c);
    vertical-align: -0.05em;
  }
</style>
