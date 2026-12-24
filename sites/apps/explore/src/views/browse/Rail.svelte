<!--
  The facet rail (concept-interactive.md, Browse): one collapsible group per facet with live
  counts. Works are a tree under their rebbe; sections appear once a work is chosen, and a
  month's days once the month is chosen. A closed group draws nothing.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { isRebbe, type Facet, type Subject } from '@tlt/data/types';
  import type { FacetGroup, FacetValue, Filter } from '@tlt/data-client';
  import { data } from '../../lib/data.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import T from '../../lib/T.svelte';
  import FacetList, { type Item } from './FacetList.svelte';
  import YearRange from './YearRange.svelte';
  import { DURS, LANGS, SRCS, isOpen as openOf, type Local, type OpenState } from './model';

  let {
    filter,
    local,
    years,
    count,
    ontoggle,
    onrange,
    open = $bindable(),
  }: {
    filter: Filter;
    local: Local;
    years: { i: number; y: number }[];
    count: (g: FacetGroup, v: FacetValue) => number;
    ontoggle: (g: FacetGroup, v: FacetValue) => void;
    onrange: (r: [number, number] | null) => void;
    open: OpenState;
  } = $props();

  type GroupDef = { g: FacetGroup; en: string; he: string; search?: boolean; limit?: number; items: () => Item[] };

  const subjects = $derived(data.subjects ?? []);
  const byFacet = $derived.by(() => {
    const m = new Map<Facet, Subject[]>();
    for (const s of subjects) if (s.recordings > 0) (m.get(s.facet) ?? m.set(s.facet, []).get(s.facet)!).push(s);
    return m;
  });
  const sel = (g: FacetGroup) => new Set<FacetValue>(filter[g] ?? []);
  const subItem = (s: Subject, depth = 0): Item => ({
    v: s.i,
    label: labelOf(s) || s.slug,
    alt: [s.label_en, s.label_he, ...s.aliases].join(' '),
    depth,
  });
  const kids = (i: number, facet: Facet) => data.childrenOf(i).filter((c) => c.facet === facet && c.recordings > 0);

  /** Flattens a tree: children are shown under a value that is chosen or has a chosen descendant. */
  function tree(roots: Subject[], facet: Facet, out: Item[], depth: number, open: (s: Subject) => boolean): Item[] {
    for (const s of roots) {
      out.push(subItem(s, depth));
      if (open(s)) tree(kids(s.i, facet), facet, out, depth + 1, open);
    }
    return out;
  }
  function openIn(g: Facet): (s: Subject) => boolean {
    const chosen = sel(g);
    const anc = new Set<number>();
    for (const v of chosen) for (let p = subjects[v as number]?.parent ?? null; p !== null; p = subjects[p]?.parent ?? null) anc.add(p);
    return (s) => chosen.has(s.i) || anc.has(s.i);
  }

  const works = (): Item[] => {
    const out: Item[] = [];
    const open = openIn('work');
    const all = byFacet.get('work') ?? [];
    for (const r of (byFacet.get('rebbe') ?? []).toSorted((a, b) => a.ord - b.ord)) {
      const roots = kids(r.i, 'work');
      if (!roots.length) continue;
      out.push({ v: 'r' + r.i, label: labelOf(r), head: true });
      for (const w of roots) {
        out.push(subItem(w, 0));
        // Sub-works (Tanya's parts) are always listed: there are few.
        tree(kids(w.i, 'work'), 'work', out, 1, open);
      }
    }
    const loose = all.filter((w) => w.parent === null);
    if (loose.length) {
      out.push({ v: 'other', label: tr('Other', 'אחר'), head: true });
      for (const w of loose) out.push(subItem(w), ...tree(kids(w.i, 'work'), 'work', [], 1, open));
    }
    return out;
  };
  const sections = (): Item[] => {
    const open = openIn('section');
    const out: Item[] = [];
    for (const w of filter.work ?? []) {
      const roots = kids(w as number, 'section');
      if (!roots.length) continue;
      if ((filter.work?.length ?? 0) > 1) out.push({ v: 'w' + w, label: labelOf(subjects[w as number]), head: true });
      tree(roots, 'section', out, 0, open);
    }
    return out;
  };
  const parshiyos = (): Item[] => {
    const out: Item[] = [];
    for (const c of subjects.filter((s) => s.facet === 'chumash').toSorted((a, b) => a.ord - b.ord)) {
      const ps = kids(c.i, 'parsha');
      if (ps.length) out.push({ v: 'c' + c.i, label: labelOf(c), head: true }, ...ps.map((p) => subItem(p)));
    }
    return out;
  };
  const calendar = (): Item[] =>
    tree(
      (byFacet.get('calendar') ?? []).filter((s) => s.parent === null).toSorted((a, b) => a.ord - b.ord || a.i - b.i),
      'calendar',
      [],
      0,
      openIn('calendar'),
    );
  const flat = (f: Facet) => (): Item[] => (byFacet.get(f) ?? []).map((s) => subItem(s));
  const ordered = (f: Facet) => (): Item[] => (byFacet.get(f) ?? []).toSorted((a, b) => a.ord - b.ord).map((s) => subItem(s));
  const speakers = (): Item[] =>
    (data.speakers ?? []).map((s) => ({ v: s.id, label: nameOf(s) || String(s.id), alt: `${s.name_en ?? ''} ${s.name_he ?? ''}`, first: isRebbe(s) }));
  const series = (): Item[] =>
    (data.series ?? []).map((s) => ({ v: s.id, label: s.name || s.label, alt: s.label }));
  const fixed = (m: Record<string, [string, string]>) => (): Item[] => Object.entries(m).map(([v, [en, he]]) => ({ v, label: pick({ en, he }) }));

  const GROUPS: GroupDef[] = [
    { g: 'sp', en: 'Speaker', he: 'מגיד שיעור', search: true, items: speakers },
    { g: 'rebbe', en: 'Rebbe', he: 'רבי', items: ordered('rebbe') },
    { g: 'work', en: 'Work', he: 'ספר', items: works },
    { g: 'section', en: 'Section', he: 'פרק', items: sections },
    { g: 'genre', en: 'Genre', he: 'סוג', items: ordered('genre') },
    { g: 'parsha', en: 'Parsha', he: 'פרשה', items: parshiyos },
    { g: 'calendar', en: 'Calendar', he: 'לוח השנה', items: calendar },
    { g: 'year', en: 'Year of the text', he: 'שנת המקור', items: () => [] },
    { g: 'topic', en: 'Topic', he: 'נושא', search: true, items: flat('topic') },
    { g: 'person', en: 'Person', he: 'אישיות', search: true, items: flat('person') },
    { g: 'tag', en: 'Tag', he: 'תגית', search: true, items: flat('tag') },
    { g: 'piece', en: 'Maamar or sicha', he: 'מאמר או שיחה', search: true, items: flat('piece') },
    { g: 'se', en: 'Series', he: 'סדרה', search: true, items: series },
    { g: 'l', en: 'Language', he: 'שפה', items: fixed(LANGS) },
    { g: 'dur', en: 'Duration', he: 'אורך', items: () => DURS.map(([en, he], v) => ({ v, label: pick({ en, he }) })) },
    { g: 'src', en: 'Source', he: 'מקור', items: fixed(SRCS) },
  ];
  // A group's values are rebuilt only when what they depend on changes (not on every count).
  const cache = new Map<FacetGroup, { k: string; items: Item[] }>();
  function cached(d: GroupDef): Item[] {
    const k = [ui.lang, subjects.length, data.speakers?.length, data.series?.length, filter[d.g], d.g === 'section' ? filter.work : 0].map((x) => JSON.stringify(x ?? null)).join('|');
    const c = cache.get(d.g);
    if (c?.k === k) return c.items;
    const items = d.items();
    cache.set(d.g, { k, items });
    return items;
  }
  const isOpen = (g: FacetGroup) => openOf(open, g, filter, local);
  const nSel = (g: FacetGroup) => (g === 'year' && local.years ? 1 : 0) + (filter[g]?.length ?? 0);
</script>

{#each GROUPS as d (d.g)}
  {#if d.g !== 'section' || (filter.work?.length ?? 0) > 0}
    <details class="bx-g" open={isOpen(d.g)} ontoggle={(e) => (open[d.g] = (e.currentTarget as HTMLDetailsElement).open)} data-group={d.g}>
      <summary>
        <T en={d.en} he={d.he} />
        {#if nSel(d.g)}<span class="bx-badge">{nSel(d.g)}</span>{/if}
      </summary>
      {#if isOpen(d.g)}
        {#if d.g === 'year'}
          <YearRange {years} count={(v) => count('year', v)} range={local.years} {onrange} />
        {:else}
          <FacetList
            g={d.g}
            items={cached(d)}
            count={(v) => count(d.g, v)}
            selected={sel(d.g)}
            ontoggle={(v) => ontoggle(d.g, v)}
            search={d.search ?? false}
            label={pick({ en: d.en, he: d.he })}
          />
        {/if}
      {/if}
    </details>
  {/if}
{/each}
<details class="bx-g" open data-group="more">
  <summary><T en="More" he="עוד" /></summary>
  <FacetList
    g="copy"
    items={[{ v: 1, label: tr('Also on the other site', 'גם באתר השני') }]}
    count={(v) => count('copy', v)}
    selected={sel('copy')}
    ontoggle={(v) => ontoggle('copy', v)}
    label=""
  />
  <FacetList
    g="pl"
    items={[{ v: 1, label: tr('Plays here', 'ניתן להשמעה כאן') }]}
    count={(v) => count('pl', v)}
    selected={sel('pl')}
    ontoggle={(v) => ontoggle('pl', v)}
    label=""
  />
</details>

<style>
  .bx-g {
    margin: 0;
    padding: var(--wa-space-xs) 0;
    background: none;
    border: 0;
    border-block-end: 1px solid var(--wa-color-surface-border);
    border-radius: 0;
  }
  .bx-g::details-content {
    padding-block-start: var(--wa-space-2xs);
  }
  summary {
    display: flex;
    gap: var(--wa-space-xs);
    align-items: center;
    padding-block: var(--wa-space-2xs);
    font-weight: var(--wa-font-weight-semibold);
    cursor: pointer;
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
</style>
