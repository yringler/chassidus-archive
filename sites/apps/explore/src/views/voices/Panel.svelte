<!--
  One section or piece with its Voices: title, counts, links (the archive page, Browse, the
  map or this panel on its own page), previous / next sibling keeping the chosen teacher, and
  the Voices list. On a Tanya chapter, the daily Tanya portions inside it (Portions.svelte; none
  elsewhere: only sections in `tanya-yomi.json` `by_sid` have any). Used by /voices/<slug> (standalone) and as the Seforim view's panel.
-->
<svelte:options css="injected" />

<script lang="ts">
  import type { Route } from '../../lib/router.svelte';
  import { applyPatch, href, router } from '../../lib/router.svelte';
  import { archiveUrl } from '../../lib/config';
  import { labelOf, nameOf, tr, ui } from '../../lib/i18n.svelte';
  import { data } from '../../lib/data.svelte';
  import { place } from '../../lib/place.svelte';
  import { formatCount } from '../../lib/format';
  import Icon from '../../lib/Icon.svelte';
  import { hoursText, pathTo, type TNode } from '../seforim/tree';
  import Voices from './Voices.svelte';
  import Portions from './Portions.svelte';

  let { node, route, standalone = false }: { node: TNode; route: Route; standalone?: boolean } = $props();

  const label = (x: TNode) => (x.s ? labelOf(x.s) || x.s.slug : tr('Other maamarim and sichos', 'מאמרים ושיחות נוספים'));
  const crumbs = $derived(pathTo(node).slice(1, -1));
  const sibs = $derived(node.parent?.children ?? []);
  const at = $derived(sibs.indexOf(node));
  const prev = $derived(at > 0 ? sibs[at - 1] : undefined);
  const next = $derived(at >= 0 && at < sibs.length - 1 ? sibs[at + 1] : undefined);
  const keep = $derived(new URLSearchParams([...route.query].filter(([k]) => k === 'sp' || k === 'table')));
  const voicesHref = (x: TNode) => href(`/voices/${x.s!.slug}`, keep);
  const mapOf = (x: TNode) => {
    const p = x.parent;
    return p?.s ? `/seforim/${p.s.slug}` : '/seforim';
  };
  const sibHref = (x: TNode) => (standalone ? voicesHref(x) : href(route.path, applyPatch(new URLSearchParams(route.query), { v: x.s!.slug })));
  const browseHref = (x: TNode) => `/browse?${new URLSearchParams([[x.s!.facet, x.s!.slug]])}`;
  const asTable = $derived(route.query.get('table') === '1');
  // In the Seforim view on a narrow screen the panel sits under the map: bring it into view when it opens there.
  let el = $state<HTMLElement | null>(null);
  $effect(() => {
    if (!standalone && el && route.query.get('v') && el.getBoundingClientRect().top > innerHeight * 0.6) el.scrollIntoView({ block: 'start' });
  });

  // Breadcrumb: Seforim › rebbe › work … › this node, and › the teacher when one is open.
  $effect(() => {
    if (!standalone) return;
    const trail = [{ href: '/seforim', label: tr('Seforim', 'ספרים') }, ...crumbs.filter((c) => c.s).map((c) => ({ href: `/seforim/${c.s!.slug}`, label: label(c) }))];
    const sp = route.query.get('sp');
    if (sp && node.s) {
      trail.push({ href: `/voices/${node.s.slug}`, label: label(node) });
      place.set({ trail, current: sp === 'none' ? tr('No speaker named', 'ללא שם מגיד שיעור') : nameOf(data.speaker(Number(sp))) || `#${sp}` });
    } else place.set({ trail, current: label(node) });
  });
  const close = () => href(route.path, applyPatch(new URLSearchParams(route.query), { v: null, sp: null }));
</script>

<section class="xvp" bind:this={el} class:standalone aria-labelledby="xvp-h" data-testid="voices-panel" data-slug={node.s?.slug}>
  <header class="xvp-head">
    {#if standalone}
      <h1 id="xvp-h"><bdi dir="auto">{label(node)}</bdi> <small>· {tr('Voices', 'קולות')}</small></h1>
    {:else}
      <h2 id="xvp-h"><bdi dir="auto">{label(node)}</bdi> <small>· {tr('Voices', 'קולות')}</small></h2>
      <a class="xvp-close" href={close()} aria-label={tr('Close', 'סגור')} title={tr('Close', 'סגור')}><Icon name="close" /></a>
    {/if}
  </header>
  <p class="xvp-stats" data-testid="panel-stats">
    <span data-tenths={node.t}>{hoursText(node.t, ui.lang)} {tr('hours', 'שעות')}</span> ·
    {formatCount(node.n, ui.lang)}
    {tr('recordings', 'הקלטות')} ·
    {formatCount(node.sp, ui.lang)}
    {tr('teachers', 'מגידי שיעור')}
  </p>
  {#if node.s}
    <p class="xvp-links">
      <a href={archiveUrl(node.s.path)} data-archive>{tr('Open page', 'פתח דף')} <Icon name="external" /></a>
      <a href={browseHref(node)}>{tr('Open in Browse', 'פתח בעיון')}</a>
      {#if standalone}
        <a href={href(mapOf(node), { v: node.s.slug })}>{tr('Show on the map', 'הצג במפה')}</a>
        <button class="xvp-toggle" aria-pressed={asTable} onclick={() => router.updateQuery({ table: asTable ? null : '1' })} data-testid="table-toggle">
          {asTable ? tr('Show as chart', 'הצג כתרשים') : tr('Show as table', 'הצג כטבלה')}
        </button>
      {:else}
        <a href={voicesHref(node)}>{tr('Open on its own', 'פתח בנפרד')}</a>
      {/if}
    </p>
  {/if}
  {#if prev?.s || next?.s}
    <nav class="xvp-pn" aria-label={tr('Previous and next', 'הקודם והבא')}>
      {#if prev?.s}<a rel="prev" href={sibHref(prev)}>{ui.dir === 'rtl' ? '→' : '←'} <bdi dir="auto">{label(prev)}</bdi></a>{:else}<span></span>{/if}
      {#if next?.s}<a rel="next" href={sibHref(next)}><bdi dir="auto">{label(next)}</bdi> {ui.dir === 'rtl' ? '←' : '→'}</a>{/if}
    </nav>
  {/if}
  <Voices {node} {route} top={standalone ? 12 : 4} />
  {#if node.s?.facet === 'section'}<Portions sid={node.s.sid} />{/if}
</section>

<style>
  .xvp:not(.standalone) {
    scroll-margin-block-start: 5rem;
    margin-block-start: var(--wa-space-l);
    padding: var(--wa-space-m);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-l);
    background: var(--wa-color-surface-raised);
  }
  @media (max-width: 40rem) {
    .xvp:not(.standalone) {
      padding: var(--wa-space-s);
    }
  }
  .xvp-head {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--wa-space-s);
  }
  .xvp-head :is(h1, h2) {
    margin: var(--wa-space-xs) 0;
  }
  .xvp-head small {
    color: var(--wa-color-text-quiet);
    font-weight: normal;
  }
  .xvp-close {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--wa-border-radius-pill);
    color: var(--wa-color-text-normal);
  }
  .xvp-stats {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  .xvp-links,
  .xvp-pn {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs) var(--wa-space-m);
    margin: var(--wa-space-s) 0;
    font-size: var(--wa-font-size-s);
  }
  .xvp-toggle {
    margin-inline-start: auto;
    padding: var(--wa-space-2xs) var(--wa-space-s);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-pill);
    color: var(--wa-color-text-normal);
    background: var(--wa-color-surface-raised);
    font: inherit;
    cursor: pointer;
  }
  .xvp-pn {
    justify-content: space-between;
  }
</style>
