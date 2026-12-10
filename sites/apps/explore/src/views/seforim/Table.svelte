<!--
  "Show as table" for the map: the zoomed node's children with the same hours, recordings and
  teachers the chart shows, the node's own remainder, any double counting, and the total.
  Children + "as a whole" − "in two at once" = total, in the hours shown.
-->
<svelte:options css="injected" />

<script lang="ts">
  import { archiveUrl } from '../../lib/config';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import { hoursText, type TNode } from './tree';

  let { zoom, openHref }: { zoom: TNode; openHref: (x: TNode) => string } = $props();

  const label = (x: TNode) => (x.s ? labelOf(x.s) || x.s.slug : tr('Other maamarim and sichos', 'מאמרים ושיחות נוספים'));
  const overlapT = $derived(zoom.children.reduce((a, c) => a + c.t, 0) + zoom.restT - zoom.t);
</script>

<div class="xt-scroll">
  <table class="xt" data-testid="seforim-table">
    <caption><bdi dir="auto">{label(zoom)}</bdi></caption>
    <thead>
      <tr>
        <th scope="col">{tr('Part', 'חלק')}</th>
        <th scope="col">{tr('Hours', 'שעות')}</th>
        <th scope="col">{tr('Recordings', 'הקלטות')}</th>
        <th scope="col">{tr('Teachers', 'מגידי שיעור')}</th>
        <th scope="col"><span class="vh">{tr('Archive page', 'דף בארכיון')}</span></th>
      </tr>
    </thead>
    <tbody>
      {#each zoom.children as c (c.key)}
        <tr data-key={c.key} data-slug={c.s?.slug}>
          <th scope="row"><a href={openHref(c)}><bdi dir="auto">{label(c)}</bdi></a></th>
          <td data-tenths={c.t}>{hoursText(c.t, ui.lang)}</td>
          <td>{formatCount(c.n, ui.lang)}</td>
          <td>{formatCount(c.sp, ui.lang)}</td>
          <td>{#if c.s}<a href={archiveUrl(c.s.path)} data-archive>{tr('Open page', 'פתח דף')}</a>{/if}</td>
        </tr>
      {/each}
      {#if zoom.restT > 0 && zoom.children.length}
        <tr class="xt-rest" data-row="rest">
          <th scope="row">{tr('As a whole (no part named)', 'בכללותו (ללא חלק מסוים)')}</th>
          <td data-tenths={zoom.restT}>{hoursText(zoom.restT, ui.lang)}</td>
          <td></td><td></td><td></td>
        </tr>
      {/if}
      {#if overlapT > 0}
        <tr class="xt-rest" data-row="overlap">
          <th scope="row">{tr('Counted in two parts at once', 'נספר בשני חלקים')}</th>
          <td data-tenths={-overlapT}>−{hoursText(overlapT, ui.lang)}</td>
          <td></td><td></td><td></td>
        </tr>
      {/if}
    </tbody>
    <tfoot>
      <tr data-row="total">
        <th scope="row">{tr('Total', 'סך הכל')}</th>
        <td data-tenths={zoom.t}>{hoursText(zoom.t, ui.lang)}</td>
        <td>{formatCount(zoom.n, ui.lang)}</td>
        <td>{formatCount(zoom.sp, ui.lang)}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>
</div>

<style>
  .xt-scroll {
    overflow-x: auto;
  }
  .xt {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--wa-font-size-s);
  }
  caption {
    text-align: start;
    font-weight: var(--wa-font-weight-semibold);
    padding-block-end: var(--wa-space-xs);
  }
  .xt :is(th, td) {
    padding: var(--wa-space-2xs) var(--wa-space-xs);
    text-align: start;
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .xt td:nth-child(2),
  .xt td:nth-child(3),
  .xt td:nth-child(4) {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  .xt-rest th {
    font-weight: normal;
    font-style: italic;
  }
  tfoot th,
  tfoot td {
    font-weight: var(--wa-font-weight-semibold);
  }
  .vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
