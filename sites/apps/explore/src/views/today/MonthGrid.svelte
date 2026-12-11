<!--
  /day/MM: one Hebrew month (design C4), the level between Today and a day. A grid of its 30 days,
  ten to a row, each with its count of recordings and a link to the day; today's date is marked.
  Order follows the page direction, so day 1 is at the right in Hebrew.
-->
<script lang="ts">
  import { data, todayIso } from '../../lib/data.svelte';
  import { labelOf, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { formatCount } from '../../lib/format';
  import { place } from '../../lib/place.svelte';
  import { dayIndex, dayTotal, mmdd } from './ring';

  let { mm }: { mm: string } = $props();

  const m = $derived(data.subjectBySid(`cal:${mm}`));
  const months = $derived((data.subjects ?? []).filter((s) => s.facet === 'calendar' && /^\d\d$/.test(s.slug)).sort((a, b) => a.slug.localeCompare(b.slug)));
  const cells = $derived(
    Array.from({ length: 30 }, (_, k) => {
      const dd = String(k + 1).padStart(2, '0');
      const sid = `cal:${mm}-${dd}`;
      const s = data.subjectBySid(sid);
      return { d: k + 1, dd, s, n: s ? dayTotal(data.counts, sid).all : 0 };
    }).filter((c) => c.d < 30 || c.s),
  );
  const total = $derived(cells.reduce((a, c) => a + c.n, 0));
  const max = $derived(Math.max(1, ...cells.map((c) => c.n)));
  const today = $derived.by(() => {
    const days = data.luach?.days ?? [];
    const k = dayIndex(days, todayIso());
    return k >= 0 ? mmdd(days[k]!.cal) : null;
  });
  /** Days with a name of their own ("Chanuka"), not just a date: `cal_kind` `named_date`. */
  const named = $derived(cells.filter((c) => c.s?.cal_kind === 'named_date'));
  /** 1–30 in Hebrew letters (15 and 16 as ט״ו, ט״ז). */
  const heb = (d: number) => (d === 15 ? 'טו' : d === 16 ? 'טז' : ' יכל'[Math.floor(d / 10)]!.trim() + ' אבגדהוזחט'[d % 10]!.trim());
  const num = (d: number) => (ui.lang === 'he' ? heb(d) : String(d));
  const label = (c: (typeof cells)[number]) => `${labelOf(c.s) || num(c.d)}, ${formatCount(c.n, ui.lang)} ${tr('recordings', 'הקלטות')}`;

  $effect(() => {
    const k = months.findIndex((x) => x.slug === mm);
    const link = (x: (typeof months)[number] | undefined) => (x ? { href: `/day/${x.slug}`, label: labelOf(x) } : null);
    place.set({ trail: [{ href: '/', label: tr('Today', 'היום') }], current: labelOf(m) || mm, prev: link(months[k - 1]), next: link(months[k + 1]), sibs: tr('Months', 'חודשים') });
  });
</script>

<section class="mg">
  <h1>{labelOf(m) || mm}</h1>
  <p class="q">
    {formatCount(total, ui.lang)} {tr('recordings for its days', 'הקלטות לימי החודש')}
    {#if m}· <a href={archiveUrl(m.path)}>{tr('Calendar page', 'דף בלוח')}</a>{/if}
  </p>
  <nav data-sec-index data-grid="month" aria-label={`${labelOf(m) || mm}, ${tr('by day', 'לפי יום')}`}>
    <ol>
      {#each cells as c (c.d)}
        <li class:today={today === `${mm}-${c.dd}`} style:--t={c.n / max}>
          {#if c.n}
            <a href="/day/{mm}-{c.dd}" aria-label={label(c)} aria-current={today === `${mm}-${c.dd}` ? 'date' : undefined}>{num(c.d)}<span class="n">{formatCount(c.n, ui.lang)}</span></a>
          {:else}
            <span aria-label={label(c)}>{num(c.d)}</span>
          {/if}
        </li>
      {/each}
    </ol>
  </nav>
  {#if named.length}
    <h2>{tr('Named days', 'ימים מיוחדים')}</h2>
    <ul class="nd">
      {#each named as c (c.d)}<li><a href="/day/{mm}-{c.dd}"><bdi dir="auto">{labelOf(c.s)}</bdi></a> <span class="q">{formatCount(c.n, ui.lang)}</span></li>{/each}
    </ul>
  {/if}
</section>

<style>
  .q {
    color: var(--wa-color-text-quiet);
  }
  ol {
    display: grid;
    grid-template-columns: repeat(10, minmax(2.75rem, 1fr));
    gap: var(--wa-space-2xs);
    margin: var(--wa-space-m) 0;
    padding: 0;
    list-style: none;
    max-width: 48rem;
  }
  ol > li > * {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 3.25rem;
    padding: var(--wa-space-2xs);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    color: var(--wa-color-text-quiet);
    text-decoration: none;
  }
  ol > li > a {
    color: var(--wa-color-text-normal);
    background: color-mix(in oklab, var(--wa-color-brand-fill-loud) calc(var(--t) * 45%), transparent);
  }
  .today > * {
    outline: 2px solid var(--wa-color-warning-fill-loud);
  }
  .n {
    font-size: var(--wa-font-size-xs);
  }
  .nd {
    padding: 0;
    list-style: none;
    columns: 16rem;
  }
</style>
