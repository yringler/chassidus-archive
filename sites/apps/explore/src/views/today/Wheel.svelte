<!--
  The calendar wheel (concept-interactive.md, Today): one Hebrew year of luach days as a ring,
  the anchor day (today) first. Each tick is a day; its length is the canonical recordings
  for that date (sqrt scale), split into "about the day" (inner) and "said on the day"
  (outer). Shabbosim carry a dot sized by their parsha's recordings. The selected day turns
  to the top. Keyboard: arrows a day, Page Up/Down a month, Home today. Drag turns it; a
  click picks a day. "Show as table" gives the same numbers as rows.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Tween, prefersReducedMotion } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { pick, tr, ui } from '../../lib/i18n.svelte';
  import { formatCount } from '../../lib/format';
  import type { Ring, RingDay } from './ring';

  let {
    ring,
    sel,
    onselect,
    table,
    center,
  }: {
    ring: Ring;
    /** Ring index of the selected day, or -1 when it is outside the ring. */
    sel: number;
    onselect: (k: number) => void;
    table: boolean;
    center: Snippet;
  } = $props();

  const R0 = 122; // inner edge of the ticks
  const LEN = 64; // longest tick
  const RS = R0 + LEN + 10; // Shabbos dots
  const RL = 222; // month labels
  const TAU = Math.PI * 2;

  const N = $derived(ring.days.length || 1);
  // Square-root scales written out (d3-scale's scaleSqrt would add 9 KB gzip to the chunk).
  const len = $derived((n: number) => (Math.sqrt(n) / Math.sqrt(Math.max(1, ring.max))) * LEN);
  const dot = $derived((n: number) => 1.4 + (Math.sqrt(n) / Math.sqrt(Math.max(1, ring.maxParsha))) * 2.8);
  /** A month's band: an annular sector between two angles, with a small gap at each end. */
  function band(a0: number, a1: number): string {
    const r1 = R0 - 11;
    const r2 = R0 - 6;
    const g = 0.006 * (R0 / r1);
    const [b0, b1] = [a0 + g, Math.max(a0 + g, a1 - g)];
    const large = b1 - b0 > Math.PI ? 1 : 0;
    const p = (r: number, a: number) => xy(r, a).map((v) => v.toFixed(2)).join(' ');
    return `M${p(r2, b0)}A${r2} ${r2} 0 ${large} 1 ${p(r2, b1)}L${p(r1, b1)}A${r1} ${r1} 0 ${large} 0 ${p(r1, b0)}Z`;
  }

  const xy = (r: number, a: number) => [r * Math.sin(a), -r * Math.cos(a)] as const;
  const ang = (k: number) => (k / N) * TAU;

  interface Tick {
    k: number;
    a: readonly [number, number, number, number] | null;
    s: readonly [number, number, number, number] | null;
    z: readonly [number, number, number, number] | null;
    d: readonly [number, number, number] | null;
  }
  const ticks: Tick[] = $derived(
    ring.days.map((x) => {
      const a = ang(x.k);
      const t = x.about + x.said;
      const L = len(t);
      const la = t ? (L * x.about) / t : 0;
      const seg = (r1: number, r2: number) => [...xy(r1, a), ...xy(r2, a)] as const;
      const gap = x.about && x.said ? 1.2 : 0;
      return {
        k: x.k,
        a: x.about ? seg(R0, R0 + Math.max(1.5, la)) : null,
        s: x.said ? seg(R0 + la + gap, R0 + Math.max(la + gap + 1.5, L)) : null,
        z: t ? null : seg(R0, R0 + 1.5),
        d: x.parsha !== null ? [...xy(RS, a), dot(x.parsha)] as const : null,
      };
    }),
  );
  const months = $derived(
    ring.months.map((m) => ({ ...m, path: band(ang(m.from), ang(m.to + 1)), mid: ang((m.from + m.to + 1) / 2) })),
  );

  // Rotation, in days, kept continuous so the ring takes the short way round.
  const turn = new Tween(0, { duration: 420, easing: cubicOut });
  let last = -1;
  let drag = $state<{ x0: number; a0: number; k0: number; moved: boolean; k: number } | null>(null);
  const shown = $derived(drag ? drag.k : sel);
  $effect(() => {
    const k = shown;
    if (k < 0) return;
    const opts = { duration: prefersReducedMotion.current || drag ? 0 : 420 };
    if (last < 0) {
      void turn.set(k, { duration: 0 });
    } else {
      let d = k - last;
      d = ((((d + N / 2) % N) + N) % N) - N / 2;
      void turn.set(turn.target + d, opts);
    }
    last = k;
  });
  const rotDeg = $derived((-turn.current / N) * 360);

  let svg = $state<SVGSVGElement | null>(null);
  let tip = $state<{ x: number; y: number; d: RingDay } | null>(null);

  function local(e: PointerEvent): { a: number; r: number; x: number; y: number } | null {
    if (!svg) return null;
    const b = svg.getBoundingClientRect();
    const s = 490 / b.width;
    const x = (e.clientX - b.left) * s - 245;
    const y = (e.clientY - b.top) * s - 245;
    return { a: Math.atan2(x, -y), r: Math.hypot(x, y), x: e.clientX - b.left, y: e.clientY - b.top };
  }
  const mod = (k: number) => ((k % N) + N) % N;
  const dayAt = (a: number) => mod(Math.round(((a + (turn.current / N) * TAU) / TAU) * N));

  function down(e: PointerEvent) {
    const p = local(e);
    if (!p || p.r < R0 - 24 || sel < 0) return;
    drag = { x0: p.a, a0: p.a, k0: sel, moved: false, k: sel };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const p = local(e);
    if (!p) return;
    if (drag) {
      let d = p.a - drag.a0;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 0.03) drag.moved = true;
      if (drag.moved) drag.k = mod(drag.k0 - Math.round((d / TAU) * N));
      tip = null;
      return;
    }
    tip = p.r > R0 - 14 && p.r < RL - 6 ? { x: p.x, y: p.y, d: ring.days[dayAt(p.a)]! } : null;
  }
  function up(e: PointerEvent) {
    const p = local(e);
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.moved) onselect(d.k);
    else if (p) onselect(dayAt(p.a));
  }

  function key(e: KeyboardEvent) {
    if (sel < 0) return;
    const fwd = ui.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = ui.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const monthStep = (dir: 1 | -1) => {
      const m = ring.months.findIndex((x) => sel >= x.from && sel <= x.to);
      const t = ring.months[m + dir];
      return t ? t.from : dir > 0 ? N - 1 : 0;
    };
    let k: number | null = null;
    if (e.key === fwd || e.key === 'ArrowDown') k = sel + 1;
    else if (e.key === back || e.key === 'ArrowUp') k = sel - 1;
    else if (e.key === 'PageDown') k = monthStep(1);
    else if (e.key === 'PageUp') k = sel > (ring.months.find((x) => sel >= x.from && sel <= x.to)?.from ?? 0) ? (ring.months.find((x) => sel >= x.from && sel <= x.to)?.from ?? 0) : monthStep(-1);
    else if (e.key === 'Home') k = 0;
    else if (e.key === 'End') k = N - 1;
    if (k === null) return;
    e.preventDefault();
    onselect(mod(k));
  }

  const fmt = (n: number) => formatCount(n, ui.lang);
  const civil = $derived(new Intl.DateTimeFormat(ui.lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' }));
  const civilOf = (d: string) => civil.format(new Date(`${d}T00:00:00Z`));
  const selDay = $derived(sel >= 0 ? ring.days[sel] : undefined);
  const valueText = $derived(
    selDay ? `${pick(selDay.day.hd)}: ${fmt(selDay.about + selDay.said)} ${tr('recordings', 'הקלטות')}` : '',
  );

  let tableBox = $state<HTMLDivElement | null>(null);
  $effect(() => {
    if (!table || !tableBox || sel < 0) return;
    const r = tableBox.querySelector<HTMLElement>(`[data-k="${sel}"]`);
    if (r) tableBox.scrollTop = r.offsetTop - tableBox.clientHeight / 2 + r.clientHeight / 2;
  });
</script>

{#if !table}
  <div class="td-wheel" data-testid="wheel">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <svg
      bind:this={svg}
      viewBox="-245 -245 490 490"
      role="slider"
      tabindex="0"
      aria-label={tr('Calendar wheel: choose a day', 'גלגל הלוח: בחירת יום')}
      aria-valuemin={0}
      aria-valuemax={N - 1}
      aria-valuenow={Math.max(0, sel)}
      aria-valuetext={valueText}
      class:dragging={drag?.moved}
      onkeydown={key}
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={() => (drag = null)}
      onpointerleave={() => (tip = null)}
    >
      <circle class="td-hit" r={RL} />
      <circle class="td-disc" r={R0 - 18} />
      <g transform="rotate({rotDeg})">
        {#each months as m (m.from)}
          <path class="td-band" class:odd={months.indexOf(m) % 2} d={m.path} />
        {/each}
        {#each ticks as t (t.k)}
          {#if t.z}<line class="td-zero" x1={t.z[0]} y1={t.z[1]} x2={t.z[2]} y2={t.z[3]} />{/if}
          {#if t.a}<line class="td-about" data-k={t.k} data-n={ring.days[t.k]!.about} x1={t.a[0]} y1={t.a[1]} x2={t.a[2]} y2={t.a[3]} />{/if}
          {#if t.s}<line class="td-said" data-k={t.k} data-n={ring.days[t.k]!.said} x1={t.s[0]} y1={t.s[1]} x2={t.s[2]} y2={t.s[3]} />{/if}
          {#if t.d}<circle class="td-shab" data-k={t.k} data-n={ring.days[t.k]!.parsha} cx={t.d[0]} cy={t.d[1]} r={t.d[2]} />{/if}
        {/each}
        <circle class="td-now" cx={xy(R0 - 17, 0)[0]} cy={xy(R0 - 17, 0)[1]} r="3.2" />
      </g>
      {#each months.filter((m) => m.to - m.from >= 5) as m (m.from)}
        {@const a = m.mid + (rotDeg * Math.PI) / 180}
        {@const p = xy(RL, a)}
        <text class="td-mlabel" x={p[0]} y={p[1]} dy="0.35em" text-anchor="middle">{ui.lang === 'he' ? m.he : m.en}</text>
      {/each}
      <path class="td-pointer" class:away={sel !== 0} d="M0 {-R0 - LEN - 20} l-6 -9 h12 z" />
      <line class="td-sel" x1="0" y1={-R0 + 2} x2="0" y2={-R0 - LEN - 4} />
    </svg>
    <div class="td-center">{@render center()}</div>
    {#if tip}
      <div class="td-tip" style:left="{tip.x}px" style:top="{tip.y}px" role="presentation">
        <strong>{pick(tip.d.day.hd)}</strong>
        <span>{civilOf(tip.d.day.d)}</span>
        <span><i class="sw about"></i>{tr('About the day', 'על היום')}: {fmt(tip.d.about)}</span>
        <span><i class="sw said"></i>{tr('Said on the day', 'נאמרו ביום')}: {fmt(tip.d.said)}</span>
        {#if tip.d.parsha !== null}<span><i class="sw shab"></i>{tr('Shabbos parsha', 'פרשת השבוע')}: {fmt(tip.d.parsha)}</span>{/if}
      </div>
    {/if}
  </div>
{:else}
  <div class="td-table" bind:this={tableBox} data-testid="wheel-table" tabindex="-1">
    <table>
      <caption class="td-vh">{tr('Recordings per day of the year', 'הקלטות לכל יום בשנה')}</caption>
      <thead>
        <tr>
          <th scope="col">{tr('Date', 'תאריך')}</th>
          <th scope="col" class="n"><i class="sw about"></i>{tr('About', 'על היום')}</th>
          <th scope="col" class="n"><i class="sw said"></i>{tr('Said on', 'נאמרו בו')}</th>
          <th scope="col" class="n">{tr('Total', 'סה״כ')}</th>
          <th scope="col" class="n"><i class="sw shab"></i>{tr('Parsha', 'פרשה')}</th>
        </tr>
      </thead>
      <tbody>
        {#each ring.days as x (x.k)}
          <tr data-k={x.k} data-cal={x.day.cal} aria-current={x.k === sel ? 'date' : undefined} class:sel={x.k === sel}>
            <th scope="row"><button onclick={() => onselect(x.k)}>{pick(x.day.hd)}</button><small>{civilOf(x.day.d)}</small></th>
            <td class="n" data-col="about">{fmt(x.about)}</td>
            <td class="n" data-col="said">{fmt(x.said)}</td>
            <td class="n" data-col="total">{fmt(x.about + x.said)}</td>
            <td class="n" data-col="parsha">{x.parsha === null ? '' : fmt(x.parsha)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .td-wheel {
    position: relative;
    width: 100%;
    max-width: 34rem;
    margin-inline: auto;
    aspect-ratio: 1;
  }
  svg {
    direction: ltr;
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
    cursor: grab;
    touch-action: pan-y;
    border-radius: 50%;
    outline-offset: -0.5rem;
  }
  svg.dragging {
    cursor: grabbing;
  }
  svg:focus-visible {
    outline: var(--wa-focus-ring);
  }
  .td-hit {
    fill: transparent;
  }
  .td-disc {
    fill: color-mix(in oklab, var(--wa-color-brand-fill-quiet) 35%, transparent);
    stroke: var(--wa-color-surface-border);
    stroke-width: 1;
  }
  .td-band {
    fill: var(--wa-color-neutral-fill-normal);
  }
  .td-band.odd {
    fill: var(--wa-color-neutral-fill-loud);
    opacity: 0.55;
  }
  line {
    stroke-width: 2;
    stroke-linecap: round;
  }
  .td-about {
    stroke: var(--td-c-about);
  }
  .td-said {
    stroke: var(--td-c-said);
  }
  .td-zero {
    stroke: var(--wa-color-neutral-fill-normal);
  }
  .td-shab {
    fill: var(--td-c-shab);
  }
  .td-now {
    fill: var(--wa-color-warning-fill-loud);
  }
  .td-mlabel {
    fill: var(--wa-color-text-quiet);
    font-size: 12.5px;
    font-family: var(--wa-font-family-body);
    pointer-events: none;
  }
  @container (max-width: 30rem) {
    .td-mlabel {
      font-size: 17px;
    }
  }
  .td-pointer {
    fill: var(--wa-color-warning-fill-loud);
  }
  .td-pointer.away {
    fill: var(--wa-color-pink-60, #c576db);
  }
  .td-sel {
    stroke: var(--wa-color-text-normal);
    stroke-width: 1;
    stroke-dasharray: 2 3;
    opacity: 0.5;
  }
  .td-center {
    position: absolute;
    inset: 27%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    pointer-events: none;
  }
  .td-center :global(:is(a, button)) {
    pointer-events: auto;
  }
  .td-tip {
    position: absolute;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: var(--wa-space-xs) var(--wa-space-s);
    font-size: var(--wa-font-size-xs);
    white-space: nowrap;
    background: var(--wa-color-surface-raised);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: var(--wa-shadow-m);
    transform: translate(-50%, calc(-100% - 12px));
    pointer-events: none;
  }
  .td-table {
    max-height: 32rem;
    overflow: auto;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
  }
  table {
    width: 100%;
    font-size: var(--wa-font-size-s);
    border-collapse: collapse;
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--wa-color-surface-raised);
  }
  th,
  td {
    padding: 0.25rem 0.5rem;
    text-align: start;
    white-space: nowrap;
    border-bottom: 1px solid var(--wa-color-surface-border);
  }
  .n {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  tbody th {
    font-weight: normal;
  }
  tbody small {
    display: block;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
  }
  tbody button {
    height: auto;
    min-height: 0;
    padding: 0;
    box-shadow: none;
    border-radius: 0;
    color: var(--wa-color-text-link);
    font: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }
  tr.sel {
    background: color-mix(in oklab, var(--wa-color-warning-fill-quiet) 70%, transparent);
  }
  .td-vh {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
