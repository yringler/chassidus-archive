<!--
  Browse (X3, concept-interactive.md §2): narrow all recordings by any combination of facets.
  The whole state is the query string (lib/browse.ts plus model.ts's local keys); every change
  asks the worker for the matching rows and every group's live counts in one round trip.
  The result list is windowed over the page scroll (fixed row height), sortable, groupable.
-->
<svelte:options css="injected" />
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { FacetGroup, FacetValue, Filter } from '@tlt/data-client';
  import type { Series, Subject } from '@tlt/data/types';
  import type { ViewProps } from '../../lib/view';
  import type { QueryResult, Sort } from '../../lib/engine-protocol';
  import { data } from '../../lib/data.svelte';
  import { engine } from '../../lib/engine.svelte';
  import { applyPatch, href as hrefOf, router, type QueryPatch } from '../../lib/router.svelte';
  import { readBrowse, slugMap } from '../../lib/browse';
  import { player } from '../../lib/player.svelte';
  import { labelOf, nameOf, pick, tr, ui } from '../../lib/i18n.svelte';
  import { archiveUrl } from '../../lib/config';
  import { num as formatCount, hrs as formatHours } from './model';
  import T from '../../lib/T.svelte';
  import Icon from '../../lib/Icon.svelte';
  import RecordingRow from '../../lib/components/RecordingRow.svelte';
  import Rail from './Rail.svelte';
  import { foldParts, type Parts } from './parts';
  import { FOLD_OVER, seriesRuns, type Run } from './sections';
  import { formatDuration } from '../../lib/format';
  import { place } from '../../lib/place.svelte';
  import { DURS, LANGS, SRCS, RAIL, fullFilter, isOpen, keyOf, readLocal, tokenOf, yearList, type Grouping, type OpenState } from './model';

  let { route }: ViewProps = $props();

  void data.load('index', 'subjects', 'speakers', 'series', 'units').catch(() => {});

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
  const sort = $derived<Sort>(bs.sort ?? (bs.text ? 'relevance' : 'series'));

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
  const INLINE = 400;
  const base = $derived({ filter: live.filter, text: bs.text, canonical: !bs.copies, sort, desc: bs.desc });
  let pages = $state.raw(new Map<number, readonly number[]>());
  let pending = new Set<number>();

  $effect(() => {
    if (!look) return;
    const q = base;
    const now = live;
    // Series order splits the list into series (sections.ts), which needs every row too.
    const all = now.local.group !== null || q.sort === 'series';
    let stale = false;
    pending = new Set();
    engine.query({ ...q, limit: all ? 1e7 : PAGE, counts: countGroups }).then(
      (r) => {
        if (stale) return;
        // The page height changes with the results: the scroll that follows is not the reader's.
        quietly();
        res = r;
        snap = now;
        pages = new Map([[0, r.rows]]);
        failed = false;
        seq++;
        // A short list comes whole, so its parts can fold (see `items`).
        if (!all && r.total > r.rows.length && r.total <= INLINE)
          engine.query({ ...q, limit: INLINE }).then((w) => {
            if (!stale) pages = new Map([[0, w.rows]]);
          });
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
    if (shown.local.group || base.sort === 'series' || pages.has(p) || pending.has(p)) return;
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

  /** True when subject `i` lies under subject `v`. */
  function under(i: number, v: FacetValue): boolean {
    const subjects = data.subjects ?? [];
    for (let p = subjects[i]?.parent ?? null; p !== null; p = subjects[p]?.parent ?? null) if (p === v) return true;
    return false;
  }
  function toggle(g: FacetGroup, v: FacetValue) {
    const subjects = data.subjects ?? [];
    const key = keyOf(g);
    const tok = tokenOf(g, v, subjects);
    const cur = route.query.getAll(key);
    const on = cur.includes(tok);
    const patch: Record<string, string[]> = { [key]: on ? cur.filter((x) => x !== tok) : [...cur, tok] };
    if (on && g === 'work') {
      // Dropping a work drops its sections.
      patch['section'] = (bs.filter.section ?? []).filter((s) => !under(s as number, v)).map((s) => tokenOf('section', s, subjects));
    }
    router.updateQuery(patch, { replace: false });
  }
  /**
   * Shows one group of the grouped list: its value becomes the only one of its facet (`null`
   * clears the facet: "All groups"). A work keeps only the sections under it.
   */
  function groupPatch(g: FacetGroup, v: FacetValue | null): QueryPatch {
    const subjects = data.subjects ?? [];
    const patch: QueryPatch = { [keyOf(g)]: v === null ? null : [tokenOf(g, v, subjects)] };
    if (g === 'work') patch['section'] = v === null ? null : (bs.filter.section ?? []).filter((s) => under(s as number, v)).map((s) => tokenOf('section', s, subjects));
    return patch;
  }
  /** The address of one group's rows (an outline entry is a real link: new tab, copy). */
  const groupHref = (g: FacetGroup, v: FacetValue) => hrefOf('/browse', applyPatch(new URLSearchParams(route.query), groupPatch(g, v)));
  function pickGroup(g: FacetGroup, v: FacetValue | null) {
    quietly();
    router.updateQuery(groupPatch(g, v), { replace: false });
    // Land at the start of the results when the pick was made further down.
    const r = resEl?.getBoundingClientRect();
    if (r && r.top < over()) window.scrollTo({ top: window.scrollY + r.top - over() });
  }
  /** A plain click on a group link picks it in place (quiet scroll); others go to the browser. */
  function onEntry(e: MouseEvent, g: FacetGroup, v: FacetValue) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    pickGroup(g, v);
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
      label = se ? se.name || se.label : label;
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

  // Grouped, the list becomes an outline of the groups (owner decisions #10–13, the archive's
  // outline rule): one entry per group with its count, which shows only that group's rows. Small
  // groups (under SMALL rows) and rows no filter can select are listed below it under headings;
  // when those come to more than INLINE rows, the small groups join the outline (in their own
  // section) and the unselectable rows are paged, PAGE_ROWS a page.
  /** `link`: the heading opens its group alone (a series heading in Series order); `sub`: who it is by. */
  type Head = { h: string; n: number; g: FacetGroup | null; v: FacetValue | null; link?: boolean; sub?: string };
  /** A set of parts of one shiur, folded (parts.ts), and one of its rows when it is open. */
  type Fold = { fold: Parts; open: boolean; inner?: boolean };
  type Nested = { nest: number };
  /** In Series order, a series of more than FOLD_OVER rows, collapsed under its heading until opened. */
  type Sec = { sec: Run; open: boolean };
  type Item = number | Head | Fold | Nested | Sec;
  type Group = Head & { rows: number[]; sub: string };
  const SMALL = 10;
  // (INLINE is declared with the query, which uses it too.)
  const PAGE_ROWS = 200;
  const groupFacet = (by: Grouping): FacetGroup => (by === 'speaker' ? 'sp' : by === 'series' ? 'se' : 'work');
  function noneLabel(by: Grouping, narrower: boolean): string {
    if (by === 'speaker') return tr('No speaker', 'ללא מגיד שיעור');
    if (by === 'series') return tr('No series', 'ללא סדרה');
    return narrower ? tr('No narrower work', 'ללא חלק מסוים') : tr('No work', 'ללא ספר');
  }
  /**
   * The groups of the result, largest first, the unselectable one last. Works group one level
   * down: the top-level works, or the works directly under the chosen ones (a row is in every
   * such work it carries, so each count is exactly what that work's filter returns).
   */
  const groups = $derived.by((): Group[] | null => {
    const by = shown.local.group;
    const ix = data.index;
    const subjects = data.subjects;
    if (!by || !ix || !subjects || !res) return null;
    void ui.lang;
    const g = groupFacet(by);
    const within = new Set<FacetValue>(by === 'work' ? (shown.bs.filter.work ?? []) : []);
    const m = new Map<FacetValue | null, number[]>();
    const add = (k: FacetValue | null, o: number) => {
      const l = m.get(k);
      if (l) l.push(o);
      else m.set(k, [o]);
    };
    /** The groups a row is in (works: every work of the level it carries). */
    const keysOf = (o: number): (FacetValue | null)[] => {
      if (by !== 'work') return [(by === 'speaker' ? ix.sp[o] : ix.se[o]) ?? null];
      const ks: FacetValue[] = [];
      for (const s of ix.f[o] ?? []) {
        const subj = subjects[s];
        if (subj?.facet !== 'work') continue;
        const p = subj.parent;
        if (within.size ? p !== null && within.has(p) : p === null || subjects[p]?.facet !== 'work') ks.push(s);
      }
      return ks.length ? ks : [null];
    };
    for (const o of res.rows) for (const k of keysOf(o)) add(k, o);
    // A zichronos piece folded into its full recording is listed in a group its full recording is not
    // in (a clip of the Rebbe's voice inside one of Rabbi Seligson's recordings, by speaker), as that
    // group's filter shows it; a group always lists what its link opens.
    for (const o of res.folded ?? []) {
      const full = keysOf(ix.pc?.[o] ?? o);
      for (const k of keysOf(o)) if (k !== null && !full.includes(k)) add(k, o);
    }
    const out: Group[] = [];
    for (const [k, rows] of m) {
      if (k === null) out.push({ h: noneLabel(by, within.size > 0), n: rows.length, g: null, v: null, rows, sub: '' });
      else {
        const sub = by === 'series' ? nameOf(data.speaker(data.seriesOf(String(k))?.speaker_id)) || tr('No speaker', 'ללא מגיד שיעור') : '';
        out.push({ h: describe(g, k).label, n: rows.length, g, v: k, rows, sub });
      }
    }
    return out.sort((a, b) => (a.v === null ? 1 : b.v === null ? -1 : (by === 'speaker' ? data.rebbeFirst(Number(a.v), Number(b.v)) : 0) || b.n - a.n));
  });
  const headOf = (x: Group): Head => ({ h: x.h, n: x.n, g: x.g, v: x.v });
  /** Page of the unselectable rows when they are paged (back to the first when the rows change). */
  let restPage = $state(0);
  const pageKey = $derived(snap ? JSON.stringify([snap.filter, snap.bs.text, snap.bs.copies, snap.local.group, snap.bs.sort]) : '');
  /** The folds the reader opened (closed again when the rows change). */
  let opened = $state.raw(new Set<string>());
  $effect(() => {
    void pageKey;
    restPage = 0;
    opened = new Set();
  });
  function toggleFold(k: string) {
    const next = new Set(opened);
    if (!next.delete(k)) next.add(k);
    opened = next;
  }
  /** Units (classes) by uid: the fold's title and its page in the archive. */
  const unitBy = $derived(new Map((data.units ?? []).map((u) => [u.uid, u])));
  /** One group's rows with its parts folded; an open fold is followed by its rows. */
  function fold(rows: readonly number[], prefix: string): Item[] {
    const ix = data.index;
    if (!ix) return [...rows];
    const out: Item[] = [];
    for (const x of foldParts(rows, (o) => ix.u[o], prefix)) {
      if (typeof x === 'number') out.push(x);
      else {
        const open = opened.has(x.key);
        out.push({ fold: x, open });
        if (open) for (const o of x.rows) out.push({ nest: o });
      }
    }
    return out;
  }
  /** The list in Series order (not grouped by series, where each group is one series already). */
  const sectioned = $derived(
    (shown.bs.sort ?? (shown.bs.text ? 'relevance' : 'series')) === 'series' && shown.local.group !== 'series',
  );
  /**
   * Rows in Series order, a section per series (sections.ts): a heading and its rows, or, for a
   * series of more than FOLD_OVER rows, one collapsed row that opens to show them. A list of one
   * series is not collapsed: its heading already names it.
   */
  function sections(rows: readonly number[], prefix: string): Item[] {
    const ix = data.index;
    if (!ix) return [...rows];
    const runs = seriesRuns(rows, (o) => ix.se[o], prefix);
    const out: Item[] = [];
    for (const r of runs) {
      if (runs.length > 1 && r.rows.length > FOLD_OVER) {
        const open = opened.has(r.key);
        out.push({ sec: r, open });
        // Its rows indented under it, so the reader sees where the series ends.
        if (open) for (const x of fold(r.rows, r.key)) out.push(typeof x === 'number' ? { nest: x } : 'fold' in x ? { ...x, inner: true } : x);
      } else {
        const sub = oneSpeaker ? '' : nameOf(data.speaker(ix.sp[r.rows[0]!]));
        out.push({ h: runLabel(r), n: r.rows.length, g: r.se === null ? null : 'se', v: r.se, link: r.se !== null, sub }, ...fold(r.rows, r.key));
      }
    }
    return out;
  }
  /** One speaker in the list (chosen, or grouped by): series need not name them. */
  const oneSpeaker = $derived(shown.local.group === 'speaker' || shown.bs.filter.sp?.length === 1);
  /** Where a series runs in its work (`Series.start_section`–`end_section`, pipeline d1-9), or ''. */
  type Span = { one: string } | { count: number; from: string; to: string };
  /**
   * What a series covers in its work (pipeline d1-9): one section by its label; several as their
   * number (`sections_covered`) and the range, each end by its number (`Subject.n`) when it is a
   * numbered section of the work itself, else by its label (front matter: `הקדמת המלקט`).
   */
  function spanOf(se: Series | undefined): Span | null {
    if (!se?.start_section) return null;
    const a = data.subjectBySid(se.start_section);
    if (!se.end_section || se.end_section === se.start_section) return { one: sectionLabel(a) };
    return { count: se.sections_covered ?? 0, from: endLabel(a), to: endLabel(data.subjectBySid(se.end_section)) };
  }
  function endLabel(s: Subject | undefined): string {
    if (!s) return '';
    const inSection = s.parent !== null && data.subjects?.[s.parent]?.facet === 'section';
    return s.n != null && !inSection ? String(s.n) : sectionLabel(s);
  }
  /** A section's label, under its parent section's when it has one (`הקדמה-פרק 1`), as the chips show it. */
  function sectionLabel(s: Subject | undefined): string {
    if (!s) return '';
    const parent = s.parent !== null ? data.subjects?.[s.parent] : undefined;
    return (parent?.facet === 'section' ? labelOf(parent) + ' ' : '') + labelOf(s);
  }
  function runLabel(r: Run): string {
    if (r.se === null) return tr('No series', 'ללא סדרה');
    const se = data.seriesOf(r.se);
    return se ? se.name || se.label : r.se;
  }
  /** A group's (or the whole list's) rows: in sections in Series order, else with their parts folded. */
  const body = (rows: readonly number[], prefix: string): Item[] => (sectioned ? sections(rows, prefix) : fold(rows, prefix));
  const rowsOf = (x: Group): Item[] => [headOf(x), ...body(x.rows, String(x.v))];
  const layout = $derived.by(() => {
    const gs = groups;
    if (!gs) return null;
    // One group (say, one speaker chosen while grouping by speaker): its rows, as before.
    if (gs.length <= 1) return { outline: [] as Group[], smaller: [] as Group[], items: gs.flatMap(rowsOf), rest: null, pages: 0 };
    const outline = gs.filter((x) => x.v !== null && x.n >= SMALL);
    const small = gs.filter((x) => x.v !== null && x.n < SMALL);
    const rest = gs.find((x) => x.v === null) ?? null;
    const inline = small.reduce((s, x) => s + x.n, 0) + (rest?.n ?? 0);
    if (inline <= INLINE) return { outline, smaller: [] as Group[], items: [...small, ...(rest ? [rest] : [])].flatMap(rowsOf), rest: null, pages: 0 };
    const pages = rest && rest.n > INLINE ? Math.ceil(rest.n / PAGE_ROWS) : 0;
    const p = Math.min(restPage, Math.max(0, pages - 1));
    const rows = rest ? (pages ? rest.rows.slice(p * PAGE_ROWS, (p + 1) * PAGE_ROWS) : rest.rows) : [];
    return { outline, smaller: small, items: rest ? [headOf(rest), ...body(rows, `null:${p}`)] : [], rest, pages };
  });
  /** Groups under subheadings: series by speaker (largest first), the others in one list. */
  function bySub(xs: readonly Group[]): [string, Group[], number][] {
    const m = new Map<string, Group[]>();
    for (const x of xs) (m.get(x.sub) ?? m.set(x.sub, []).get(x.sub)!).push(x);
    return [...m].map(([k, l]): [string, Group[], number] => [k, l, l.reduce((s, x) => s + x.n, 0)]).sort((a, b) => b[2] - a[2]);
  }
  const outlineBy = $derived(bySub(layout?.outline ?? []));
  const smallerBy = $derived(bySub(layout?.smaller ?? []));
  /** Ungrouped, a list that came whole (INLINE rows at most) folds its parts too. */
  const flat = $derived.by((): Item[] | null => {
    if (shown.local.group || !res || (res.total > INLINE && !sectioned)) return null;
    const all = pages.get(0);
    return all && all.length === res.total ? body(all, '') : null;
  });
  const items = $derived(layout ? layout.items : flat);
  /** The "Group:" menu: every group that a filter can select, and the one chosen now. */
  const pickable = $derived(groups && groups.length > 1 ? groups.filter((x) => x.v !== null) : []);
  const picked = $derived.by((): Head | null => {
    const by = shown.local.group;
    if (!by) return null;
    const g = groupFacet(by);
    const cur = shown.bs.filter[g];
    if (cur?.length !== 1) return null;
    void ui.lang;
    return { h: describe(g, cur[0]!).label, n: res?.total ?? 0, g, v: cur[0]! };
  });
  const pickOpts = $derived<(Head & { sub?: string })[]>([...(picked && !pickable.some((x) => x.v === picked.v) ? [picked] : []), ...pickable]);
  /** The menu's options by speaker when grouping by series (labels repeat across speakers). */
  const pickBy = $derived.by(() => {
    const m = new Map<string, number[]>();
    pickOpts.forEach((x, i) => {
      const k = x.sub ?? '';
      (m.get(k) ?? m.set(k, []).get(k)!).push(i);
    });
    return [...m];
  });
  function onPick(e: Event) {
    const by = shown.local.group;
    if (!by) return;
    const i = (e.currentTarget as HTMLSelectElement).value;
    pickGroup(groupFacet(by), i === '' ? null : (pickOpts[Number(i)]?.v ?? null));
  }
  let pagerEl = $state<HTMLElement | null>(null);
  function toPage(p: number) {
    restPage = p;
    quietly();
    // Back to the top pager (it names the page), wherever the click was.
    const r = pagerEl?.getBoundingClientRect();
    if (r && r.top < over()) window.scrollTo({ top: window.scrollY + r.top - over() });
  }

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
    void layout;
    void flat;
    if (listEl) tick().then(measure);
  });
  const length = $derived(items ? items.length : (res?.total ?? 0));
  const first = $derived(Math.max(0, Math.floor((scrollY - top) / H) - 4));
  const last = $derived(Math.min(length, Math.ceil((scrollY - top + vh) / H) + 4));
  const visible = $derived.by(() => {
    const out: { it: Item | null; at: number }[] = [];
    for (let at = first; at < last; at++) out.push({ it: items ? items[at]! : (rowAt(at) ?? null), at });
    return out;
  });
  $effect(() => {
    if (items) return;
    for (let p = Math.floor(first / PAGE); p * PAGE < last; p++) need(p);
  });

  async function queueAll() {
    const r = await engine.query({ ...base, limit: 500 });
    player.enqueue(r.rows);
  }

  // ---- phone: the rail as a drawer --------------------------------------------------------
  let railOpen = $state(false);
  let closeBtn = $state<HTMLButtonElement | null>(null);
  /** What opened the drawer (the Filters button or the floating button, which is redrawn when the drawer closes): focus returns there. */
  let railOpener: HTMLElement | 'fab' | null = null;
  $effect(() => {
    if (railOpen) closeBtn?.focus();
  });
  function openRail(from: HTMLElement | 'fab' | null) {
    railOpener = from;
    fabOpen = false;
    railOpen = true;
  }
  function closeRail() {
    railOpen = false;
    const back = railOpener;
    railOpener = null;
    if (back) tick().then(() => (back === 'fab' ? fabBtn : back)?.focus({ preventScroll: true }));
  }

  // ---- the dock: search, chips and Top reachable from anywhere in a long list ----------------
  // Roomy screens pin it under the header once its slot scrolls away; compact ones bring it
  // back on a scroll up and add a floating button (Filters, Search, Back to top). The slot keeps
  // the dock's height, so pinning never moves the list.
  type Dock = 'off' | 'in' | 'out';
  let dock = $state<Dock>('off');
  /** in ↔ out animates; leaving or entering `off` does not. */
  let anim = $state(false);
  function setDock(d: Dock) {
    if (d === dock) return;
    anim = dock !== 'off' && d !== 'off';
    dock = d;
  }
  let roomy = $state(false);
  /** The slot is partly under the header (roomy pins then) / wholly gone (compact). */
  let touching = $state(false);
  let gone = $state(false);
  let headH = $state(0);
  /** What the header and the pinned dock cover at the top of the screen. */
  const over = () => headH + (dock === 'in' ? dockH : 0);
  let slotH = $state(0);
  /** The search row's height at the top (off), and a hidden copy of the chips that gives their height there while the dock is pinned. */
  let topH = $state(0);
  let topEl = $state<HTMLElement | null>(null);
  let measureEl = $state<HTMLElement | null>(null);
  let dockH = $state(0);
  let slotEl = $state<HTMLElement | null>(null);
  let dockEl = $state<HTMLElement | null>(null);
  let qEl = $state<HTMLInputElement | null>(null);
  let resEl = $state<HTMLElement | null>(null);
  let fabEl = $state<HTMLElement | null>(null);
  let fabBtn = $state<HTMLButtonElement | null>(null);
  let fabMenu = $state<HTMLElement | null>(null);
  let fabOpen = $state(false);
  let hovered = false;
  let composing = false;

  function settle() {
    if (roomy) setDock(touching ? 'in' : 'off');
    // Pinned, it stays until the slot is wholly in view again (else it drops into place with a jump).
    else if (!gone) {
      if (!(dock === 'in' && touching)) setDock('off');
    } else if (dock === 'off') setDock('out');
  }
  $effect(() => {
    const mq = matchMedia('(min-width: 52.01rem) and (min-height: 40rem)');
    const set = () => {
      roomy = mq.matches;
      settle();
    };
    untrack(set);
    mq.addEventListener('change', set);
    return () => mq.removeEventListener('change', set);
  });
  $effect(() => {
    const h = document.querySelector<HTMLElement>('.xp-head');
    if (!h) return;
    const ro = new ResizeObserver(() => (headH = h.offsetHeight));
    ro.observe(h);
    return () => ro.disconnect();
  });
  $effect(() => {
    if (!slotEl) return;
    const io = new IntersectionObserver(
      (es) => {
        const e = es.at(-1);
        if (!e) return;
        const above = e.boundingClientRect.top < (e.rootBounds?.top ?? headH) + 0.5;
        touching = above && e.intersectionRatio < 1;
        gone = above && !e.isIntersecting;
        settle();
      },
      { rootMargin: `-${headH}px 0px 0px 0px`, threshold: [0, 1] },
    );
    io.observe(slotEl);
    return () => io.disconnect();
  });
  $effect(() => {
    if (!dockEl) return;
    const el = dockEl;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      if (el.dataset['dock'] === 'off') {
        slotH = h;
        if (topEl) topH = topEl.offsetHeight;
      } else dockH = h;
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
  // Chips that change while the dock is pinned (a rail click, a pick, Clear all) change the
  // slot's height at once, not when the dock next drops into place.
  $effect(() => {
    if (dock === 'off' || !topH) return;
    const el = measureEl;
    const t = topH;
    if (!el) {
      slotH = t;
      return;
    }
    const ro = new ResizeObserver(() => (slotH = t + el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });

  // Scroll direction (compact): movement adds up per direction and resets when it turns.
  // Programmatic scrolls (Top, a pick, a filter change that resizes the page) are "quiet".
  let quiet = false;
  let quietTimer: ReturnType<typeof setTimeout> | undefined;
  let lastY = 0;
  let acc = 0;
  let accDir = 0;
  let raf = 0;
  function unquiet() {
    quiet = false;
    clearTimeout(quietTimer);
    lastY = window.scrollY;
    acc = 0;
  }
  function quietly() {
    quiet = true;
    acc = 0;
    clearTimeout(quietTimer);
    quietTimer = setTimeout(unquiet, 500);
  }
  const holding = () => railOpen || hovered || composing || !!dockEl?.contains(document.activeElement);
  function sample() {
    raf = 0;
    const y = window.scrollY;
    if (y < 0 || y > document.documentElement.scrollHeight - window.innerHeight) return;
    const d = y - lastY;
    lastY = y;
    if (quiet || roomy || !d) return;
    const dir = Math.sign(d);
    if (dir !== accDir) {
      accDir = dir;
      acc = 0;
    }
    acc += Math.abs(d);
    if (dir < 0 && acc >= 48 && gone && dock !== 'in') setDock('in');
    else if (dir > 0 && acc >= 32 && gone && dock === 'in' && !holding()) setDock('out');
  }
  function onScroll() {
    measure();
    if (quiet) {
      clearTimeout(quietTimer);
      quietTimer = setTimeout(unquiet, 500);
    }
    if (!raf) raf = requestAnimationFrame(sample);
  }
  $effect(() => () => {
    cancelAnimationFrame(raf);
    clearTimeout(quietTimer);
  });

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function toTop() {
    fabOpen = false;
    quietly();
    window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' });
    qEl?.focus({ preventScroll: true });
  }
  function fabSearch() {
    fabOpen = false;
    setDock('in');
    qEl?.focus({ preventScroll: true });
  }
  const fabShown = $derived(!roomy && gone && !railOpen);
  $effect(() => {
    if (!fabShown) fabOpen = false;
  });
  function toggleFab() {
    fabOpen = !fabOpen;
    if (fabOpen) tick().then(() => fabMenu?.querySelector('button')?.focus());
  }
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (railOpen) closeRail();
    else if (fabOpen) {
      fabOpen = false;
      fabBtn?.focus();
    }
  }
  function onDown(e: PointerEvent) {
    if (fabOpen && fabEl && !fabEl.contains(e.target as Node)) fabOpen = false;
  }

  const SORTS: [Sort, string, string][] = [
    ['relevance', 'Best match', 'התאמה'],
    ['series', 'Series order', 'סדר הסדרות'],
    ['title', 'Title', 'כותרת'],
    ['duration', 'Duration', 'אורך'],
  ];
  const nFilters = $derived(chips.length + (shown.local.years ? 1 : 0));
</script>

{#snippet chipList()}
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
{/snippet}

{#snippet pager(p: number, n: number, first: boolean)}
  <nav class="bx-pager" aria-label={first ? tr('Pages', 'דפים') : tr('Pages (end of the list)', 'דפים (סוף הרשימה)')}>
    <button class="bx-btn" disabled={p === 0} onclick={() => toPage(p - 1)}>{tr('Previous', 'הקודם')}</button>
    <span class="bx-q2" data-testid={first ? 'browse-page' : 'browse-page-end'}>{tr(`Page ${p + 1} of ${n}`, `דף ${p + 1} מתוך ${n}`)}</span>
    <button class="bx-btn" disabled={p >= n - 1} onclick={() => toPage(p + 1)}>{tr('Next', 'הבא')}</button>
  </nav>
{/snippet}

{#snippet secRow(it: Sec)}
  {@const r = it.sec}
  {@const secs = r.rows.reduce((s, o) => s + (data.index?.d[o] ?? 0), 0)}
  {@const se = r.se === null ? undefined : data.seriesOf(r.se)}
  {@const sp = oneSpeaker ? '' : nameOf(data.speaker(data.index?.sp[r.rows[0]!]))}
  {@const span = spanOf(se)}
  <div class="bx-fold bx-sec" class:open={it.open} data-testid="browse-series" data-n={r.rows.length}>
    <button
      class="bx-fold-btn"
      aria-expanded={it.open}
      onclick={() => toggleFold(r.key)}
      title={it.open ? tr('Hide this series', 'הסתר סדרה זו') : tr('Show this series', 'הצג סדרה זו')}
    >
      <span class="bx-fold-chev"><Icon name="chevronDown" /></span>
      <span class="bx-fold-main">
        <span class="bx-fold-title" dir="auto">{runLabel(r)}</span>
        <span class="bx-fold-meta">
          {#if span && 'one' in span}<bdi dir="auto">{span.one}</bdi>{' · '}{:else if span}{tr(`${formatCount(span.count, 'en')} sections`, `${formatCount(span.count, 'he')} סעיפים`)}
          (<bdi dir="auto">{span.from}</bdi>–<bdi dir="auto">{span.to}</bdi>){' · '}{/if}{tr(`${formatCount(r.rows.length, 'en')} recordings`, `${formatCount(r.rows.length, 'he')} הקלטות`)}{#if sp}{' · '}<bdi>{sp}</bdi>{/if}{#if secs}{' · '}{formatDuration(secs, ui.lang)}{/if}
        </span>
      </span>
    </button>
    <button class="bx-fold-q" onclick={() => player.enqueue(r.rows)} aria-label={tr('Queue the series', 'הוסף את הסדרה לתור')} title={tr('Queue the series', 'הוסף את הסדרה לתור')}>
      <Icon name="queue" />
    </button>
    {#if r.se !== null}
      {@const v = r.se}
      <a class="bx-link bx-sec-only" href={groupHref('se', v)} onclick={(e) => onEntry(e, 'se', v)} title={tr('Show only this series', 'הצג רק סדרה זו')}>{tr('Only this', 'רק זו')}</a>
    {/if}
    {#if se}
      <a class="bx-fold-q" href={archiveUrl(se.path)} aria-label={tr('Open the series page', 'פתח את דף הסדרה')} title={tr('Open the series page', 'פתח את דף הסדרה')}>
        <Icon name="external" />
      </a>
    {/if}
  </div>
{/snippet}

{#snippet foldRow(it: Fold)}
  {@const f = it.fold}
  {@const secs = f.rows.reduce((s, o) => s + (data.index?.d[o] ?? 0), 0)}
  {@const unit = unitBy.get(f.uid)}
  {@const sp = shown.local.group !== 'speaker' ? nameOf(data.speaker(data.index?.sp[f.rows[0]!])) : ''}
  <div class="bx-fold" class:open={it.open} data-testid="browse-fold" data-n={f.rows.length}>
    <button
      class="bx-fold-btn"
      aria-expanded={it.open}
      onclick={() => toggleFold(f.key)}
      title={it.open ? tr('Hide the parts', 'הסתר את החלקים') : tr('Show the parts', 'הצג את החלקים')}
    >
      <span class="bx-fold-chev"><Icon name="chevronDown" /></span>
      <span class="bx-fold-main">
        <span class="bx-fold-title" dir="auto">{unit?.title ?? data.index?.t[f.rows[0]!] ?? ''}</span>
        <span class="bx-fold-meta">
          {tr(`${formatCount(f.rows.length, 'en')} parts`, `${formatCount(f.rows.length, 'he')} חלקים`)}{#if sp}{' · '}<bdi>{sp}</bdi>{/if}{#if secs}{' · '}{formatDuration(secs, ui.lang)}{/if}
        </span>
      </span>
    </button>
    <button class="bx-fold-q" onclick={() => player.enqueue(f.rows)} aria-label={tr('Queue all parts', 'הוסף את כל החלקים לתור')} title={tr('Queue all parts', 'הוסף את כל החלקים לתור')}>
      <Icon name="queue" />
    </button>
    {#if unit}
      <a class="bx-fold-q" href={archiveUrl(unit.path)} aria-label={tr('Open the class page', 'פתח את דף השיעור')} title={tr('Open the class page', 'פתח את דף השיעור')}>
        <Icon name="external" />
      </a>
    {/if}
  </div>
{/snippet}

{#snippet entry(x: Group, tid: boolean)}
  {@const g = x.g!}
  {@const v = x.v!}
  <li>
    <a
      class="bx-entry"
      href={groupHref(g, v)}
      onclick={(e) => onEntry(e, g, v)}
      data-testid={tid ? 'browse-outline-entry' : undefined}
      data-n={x.n}
      aria-label={tr(`${x.h}, ${formatCount(x.n, 'en')} recordings`, `${x.h}, ${formatCount(x.n, 'he')} הקלטות`)}
    >
      <bdi dir="auto" class="bx-el">{x.h}</bdi><span class="bx-en">{formatCount(x.n, ui.lang)}</span>
    </a>
  </li>
{/snippet}

<svelte:window onscroll={onScroll} onscrollend={() => quiet && unquiet()} onresize={measure} onkeydown={onKey} onpointerdown={onDown} />

<div class="bx" data-testid="browse" style:--bx-dock-h={dock === 'in' ? `${dockH}px` : '0px'}>
  <h1 class="bx-title"><T en="Browse" he="עיון" /></h1>

  <div class="bx-slot" bind:this={slotEl} style:min-block-size={slotH ? `${slotH}px` : null}>
    <div
      class="bx-dock"
      data-dock={dock}
      data-anim={anim ? '' : undefined}
      data-testid="browse-dock"
      role="search"
      aria-label={tr('Filter the recordings', 'סינון ההקלטות')}
      bind:this={dockEl}
      onfocusin={() => dock === 'out' && setDock('in')}
      onpointerenter={(e) => (hovered = e.pointerType === 'mouse')}
      onpointerleave={() => (hovered = false)}
    >
      <div class="bx-dock-in">
        <div class="bx-top" bind:this={topEl}>
          <input
            class="bx-q"
            type="search"
            value={bs.text}
            placeholder={tr('Filter titles', 'סינון כותרות')}
            aria-label={tr('Filter titles', 'סינון כותרות')}
            oninput={(e) => router.updateQuery({ q: (e.currentTarget as HTMLInputElement).value || null })}
            oncompositionstart={() => (composing = true)}
            oncompositionend={() => (composing = false)}
            bind:this={qEl}
            data-testid="browse-q"
          />
          <button class="bx-btn bx-filters" onclick={(e) => openRail(e.currentTarget)} aria-expanded={railOpen} aria-controls="bx-rail">
            <T en="Filters" he="סינון" />{#if nFilters}&nbsp;<span class="bx-badge">{nFilters}</span>{/if}
          </button>
          <span class="bx-q2 bx-docked bx-count" aria-hidden="true">{formatCount(res?.total ?? 0, ui.lang)}</span>
          <button class="bx-btn bx-docked bx-up" onclick={toTop} aria-label={tr('Back to top', 'לראש הדף')} title={tr('Back to top', 'לראש הדף')} data-testid="browse-top">↑</button>
        </div>

        {#if chips.length || shown.local.years}{@render chipList()}{/if}
      </div>
    </div>
    {#if dock !== 'off' && (chips.length || shown.local.years)}
      <div class="bx-measure" aria-hidden="true" inert bind:this={measureEl}>{@render chipList()}</div>
    {/if}
  </div>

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
        <button class="bx-btn" bind:this={closeBtn} onclick={closeRail}>
          {tr(`Show ${formatCount(res?.total ?? 0, 'en')}`, `הצג ${formatCount(res?.total ?? 0, 'he')}`)}
        </button>
      </div>
      {#if data.subjects}
        <Rail filter={shown.filter} local={shown.local} {years} {count} ontoggle={toggle} onrange={setYears} bind:open />
      {/if}
    </aside>

    <section class="bx-res" aria-labelledby="bx-total" bind:this={resEl}>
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
        {#if shown.local.group && pickOpts.length}
          {@const at = picked ? pickOpts.findIndex((x) => x.v === picked.v) : -1}
          <label class="bx-ctl bx-pick">
            <span>{shown.local.group === 'speaker' ? tr('Speaker', 'מגיד שיעור') : shown.local.group === 'work' ? tr('Work', 'ספר') : tr('Series', 'סדרה')}</span>
            <select value={at < 0 ? '' : String(at)} onchange={onPick} data-testid="browse-group-pick">
              <option value="">{tr('All groups', 'כל הקבוצות')}</option>
              {#if pickBy.length > 1}
                {#each pickBy as [sub, is] (sub)}
                  <optgroup label={sub || tr('Other', 'אחר')}>
                    {#each is as i (i)}<option value={String(i)}>{pickOpts[i]!.h} ({formatCount(pickOpts[i]!.n, ui.lang)})</option>{/each}
                  </optgroup>
                {/each}
              {:else}
                {#each pickOpts as x, i (String(x.v))}<option value={String(i)}>{x.h} ({formatCount(x.n, ui.lang)})</option>{/each}
              {/if}
            </select>
          </label>
        {/if}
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

      {#if !shown.local.group && res && res.total > 400}
        <p class="bx-q2 bx-hint">
          {tr(`${formatCount(res.total, 'en')} recordings. Group them by`, `${formatCount(res.total, 'he')} הקלטות. קבצו לפי`)}
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'speaker' }, { replace: false })}>{tr('speaker', 'מגיד שיעור')}</button> ·
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'work' }, { replace: false })}>{tr('work', 'ספר')}</button> ·
          <button class="bx-link" onclick={() => router.updateQuery({ group: 'series' }, { replace: false })}>{tr('series', 'סדרה')}</button>
        </p>
      {/if}

      {#if layout && (layout.outline.length || layout.smaller.length || layout.pages)}
        <nav class="bx-outline" aria-labelledby="bx-oh" data-testid="browse-outline">
          <h2 id="bx-oh" class="bx-oh">
            {shown.local.group === 'speaker' ? tr('Speakers', 'מגידי שיעור') : shown.local.group === 'work' ? tr('Works', 'ספרים') : tr('Series', 'סדרות')}
            <span class="bx-q2">{tr('Choose one to see only its recordings', 'בחרו אחד כדי לראות רק את ההקלטות שלו')}</span>
          </h2>
          {#if outlineBy.length > 1 || (outlineBy.length === 1 && outlineBy[0]![0])}
            <!-- Series by speaker: a grid of speakers, each opening its series (labels repeat across speakers). -->
            <div class="bx-spks">
              {#each outlineBy as [sub, xs, n] (sub)}
                <details class="bx-spk" open={outlineBy.length === 1}>
                  <summary>
                    <bdi dir="auto" class="bx-el">{sub}</bdi>
                    <span class="bx-en">{tr(`${formatCount(xs.length, 'en')} series · ${formatCount(n, 'en')}`, `${formatCount(xs.length, 'he')} סדרות · ${formatCount(n, 'he')}`)}</span>
                  </summary>
                  <ul class="bx-grid">
                    {#each xs as x (String(x.v))}{@render entry(x, true)}{/each}
                  </ul>
                </details>
              {/each}
            </div>
          {:else if outlineBy.length}
            <ul class="bx-grid">
              {#each outlineBy[0]![1] as x (String(x.v))}{@render entry(x, true)}{/each}
            </ul>
          {/if}
          {#if layout.smaller.length}
            <details class="bx-smaller" data-testid="browse-smaller" open={!layout.outline.length}>
              <summary>
                {tr(
                  `Smaller groups (under ${SMALL} recordings each): ${formatCount(layout.smaller.length, 'en')}`,
                  `קבוצות קטנות (פחות מ־${SMALL} הקלטות כל אחת): ${formatCount(layout.smaller.length, 'he')}`,
                )}
              </summary>
              {#each smallerBy as [sub, xs] (sub)}
                {#if sub}<h3 class="bx-sub" dir="auto">{sub}</h3>{/if}
                <ul class="bx-grid">
                  {#each xs as x (String(x.v))}{@render entry(x, false)}{/each}
                </ul>
              {/each}
            </details>
          {/if}
        </nav>
        {#if layout.items.length}
          <h2 class="bx-oh"><T en="Not in the groups above" he="לא בקבוצות שלמעלה" /></h2>
        {/if}
        {#if layout.rest && layout.pages}
          {@const p = Math.min(restPage, layout.pages - 1)}
          <p class="bx-q2 bx-hint" data-testid="browse-paged">
            {tr(
              `No filter can narrow the ${formatCount(layout.rest.n, 'en')} recordings under “${layout.rest.h}”, so they are listed ${PAGE_ROWS} a page.`,
              `אין מסנן שיכול לצמצם את ${formatCount(layout.rest.n, 'he')} ההקלטות תחת „${layout.rest.h}”, ולכן הן מוצגות ${PAGE_ROWS} בכל דף.`,
            )}
          </p>
          <div bind:this={pagerEl}>{@render pager(p, layout.pages, true)}</div>
        {/if}
      {/if}

      <div class="bx-list" bind:this={listEl} style:height={`${length * H}px`} data-testid="browse-rows">
        <!-- A row can sit under two small groups (a recording of two works), so keys carry the position. -->
        {#each visible as { it, at } (typeof it === 'number' ? it + ':' + at : it && 'sec' in it ? 'S' + it.sec.key : it && 'fold' in it ? 'f' + it.fold.key : it && 'nest' in it ? 'n' + it.nest + ':' + at : 'h' + at)}
          <div class="bx-it" style:top={`${at * H}px`} data-at={at}>
            {#if it === null}
              <div class="bx-ph"></div>
            {:else if typeof it === 'number'}
              <RecordingRow o={it} showSpeaker={shown.local.group !== 'speaker'} />
            {:else if 'nest' in it}
              <div class="bx-nest"><RecordingRow o={it.nest} showSpeaker={shown.local.group !== 'speaker'} /></div>
            {:else if 'sec' in it}
              {@render secRow(it)}
            {:else if 'fold' in it}
              {#if it.inner}<div class="bx-nest">{@render foldRow(it)}</div>{:else}{@render foldRow(it)}{/if}
            {:else}
              <div class="bx-gh">
                {#if it.g && it.v !== null && (it.link || layout?.outline.length || layout?.smaller.length)}
                  {@const g = it.g}
                  {@const v = it.v}
                  <a class="bx-link" dir="auto" href={groupHref(g, v)} onclick={(e) => onEntry(e, g, v)} title={tr('Show only this group', 'הצג רק קבוצה זו')}>{it.h}</a>
                {:else}<span dir="auto">{it.h}</span>{/if}
                <span class="bx-q2">{formatCount(it.n, ui.lang)}{#if it.sub}{' · '}<bdi>{it.sub}</bdi>{/if}</span>
              </div>
            {/if}
          </div>
        {/each}
      </div>
      {#if layout && layout.rest && layout.pages}
        {@render pager(Math.min(restPage, layout.pages - 1), layout.pages, false)}
      {/if}
      {#if res && res.total === 0}
        <p class="bx-q2"><T en="No recordings match. Remove a filter to see more." he="אין הקלטות מתאימות. הסירו מסנן כדי לראות עוד." /></p>
      {/if}
    </section>
  </div>

  {#if fabShown}
    <div class="bx-fab-wrap" bind:this={fabEl}>
      <ul id="bx-fab-menu" class="bx-fab-menu" hidden={!fabOpen} bind:this={fabMenu} data-testid="browse-fab-menu">
        <li>
          <button class="bx-btn" onclick={() => openRail('fab')}>
            <T en="Filters" he="סינון" />{#if nFilters}&nbsp;<span class="bx-badge">{nFilters}</span>{/if}
          </button>
        </li>
        <li><button class="bx-btn" onclick={fabSearch}><T en="Search" he="חיפוש" /></button></li>
        <li><button class="bx-btn" onclick={toTop}><T en="Back to top" he="לראש הדף" /></button></li>
      </ul>
      <button
        class="bx-fab"
        bind:this={fabBtn}
        onclick={toggleFab}
        aria-expanded={fabOpen}
        aria-controls="bx-fab-menu"
        aria-label={tr('Filters and search', 'סינון וחיפוש')}
        data-testid="browse-fab"
      >
        <svg viewBox="0 0 24 24" width="1.4em" height="1.4em" aria-hidden="true" focusable="false"
          ><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg
        >
        {#if nFilters}<span class="bx-badge bx-fab-badge">{nFilters}</span>{/if}
      </button>
    </div>
  {/if}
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
    inset-block-start: calc(var(--xp-head-h, 3.85rem) + var(--bx-dock-h, 0px) + var(--wa-space-m));
    max-height: calc(100dvh - var(--xp-head-h, 3.85rem) - var(--bx-dock-h, 0px) - 6rem);
    overflow-y: auto;
    padding-inline-end: var(--wa-space-xs);
    overscroll-behavior: contain;
  }
  .bx-rail-head {
    display: none;
  }
  /* The dock. At the top (off) it is the page's own search row and chips, as before; pinned
     (in) or hidden above the header (out) it is one fixed row. */
  .bx-docked {
    display: none;
  }
  .bx-dock:not([data-dock='off']) {
    position: fixed;
    inset-block-start: var(--xp-head-h, 3.85rem);
    inset-inline: 0;
    z-index: 9;
    background: var(--wa-color-surface-default);
    border-block-end: 1px solid var(--wa-color-surface-border);
    box-shadow: var(--wa-shadow-s, 0 2px 6px rgb(0 0 0 / 0.15));
  }
  .bx-dock[data-dock='out'] {
    transform: translateY(calc(-100% - var(--xp-head-h, 3.85rem) - 1px));
  }
  .bx-dock[data-anim][data-dock='in'] {
    transition: transform 180ms cubic-bezier(0.2, 0.7, 0.3, 1);
  }
  .bx-dock[data-anim][data-dock='out'] {
    transition: transform 150ms cubic-bezier(0.2, 0.7, 0.3, 1);
  }
  .bx-dock:not([data-dock='off']) .bx-dock-in {
    display: flex;
    gap: var(--wa-space-s);
    align-items: center;
    box-sizing: border-box;
    max-inline-size: 72rem;
    min-block-size: 3.25rem;
    margin-inline: auto;
    padding: 0.5rem var(--wa-space-l);
  }
  .bx-dock:not([data-dock='off']) .bx-top {
    display: contents;
  }
  .bx-dock:not([data-dock='off']) .bx-q {
    flex: 0 1 18rem;
  }
  .bx-dock:not([data-dock='off']) .bx-docked {
    display: inline-flex;
    order: 2;
  }
  .bx-dock:not([data-dock='off']) .bx-chips {
    flex: 1;
    flex-wrap: nowrap;
    order: 1;
    min-width: 0;
    margin: 0;
    overflow-x: auto;
    scrollbar-width: thin;
    mask-image: linear-gradient(to right, #000 calc(100% - 1.5rem), transparent);
  }
  .bx-dock:not([data-dock='off']) .bx-chips:dir(rtl) {
    mask-image: linear-gradient(to left, #000 calc(100% - 1.5rem), transparent);
  }
  .bx-dock:not([data-dock='off']) .bx-chips li {
    flex: none;
  }
  .bx-count {
    margin-inline-start: auto;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .bx-up {
    justify-content: center;
    min-width: 2.25rem;
    padding: 0;
  }

  /* The floating button (compact screens, once the dock's slot has scrolled away). */
  .bx-fab-wrap {
    position: fixed;
    inset-inline-end: var(--wa-space-m);
    inset-block-end: calc(var(--xp-player-h, 0px) + var(--wa-space-m));
    z-index: 15;
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-xs);
    align-items: flex-end;
  }
  .bx-fab {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 3.25rem;
    height: 3.25rem;
    margin: 0;
    padding: 0;
    color: var(--wa-color-brand-on-loud);
    background: var(--wa-color-brand-fill-loud);
    border: 0;
    border-radius: 50%;
    box-shadow: var(--wa-shadow-m, 0 4px 12px rgb(0 0 0 / 0.3));
    cursor: pointer;
  }
  .bx-fab-badge {
    position: absolute;
    inset-block-start: -0.2rem;
    inset-inline-end: -0.2rem;
    color: var(--wa-color-warning-on-loud);
    background: var(--wa-color-warning-fill-loud);
  }
  .bx-fab-menu {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-xs);
    align-items: flex-end;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bx-fab-menu[hidden] {
    display: none;
  }
  .bx-fab-menu .bx-btn {
    min-height: 2.75rem;
    background: var(--wa-color-surface-raised);
    box-shadow: var(--wa-shadow-s, 0 2px 6px rgb(0 0 0 / 0.2));
  }

  /* The group outline. */
  .bx-outline {
    margin-block-end: var(--wa-space-m);
  }
  .bx-oh {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-2xs) var(--wa-space-s);
    align-items: baseline;
    margin: var(--wa-space-s) 0;
    font-size: var(--wa-font-size-l);
  }
  .bx-sub {
    margin: var(--wa-space-s) 0 var(--wa-space-2xs);
    font-size: var(--wa-font-size-m);
  }
  .bx-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--wa-space-2xs) var(--wa-space-s);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bx-slot {
    position: relative;
  }
  .bx-measure {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
    display: flow-root;
    visibility: hidden;
    pointer-events: none;
  }
  .bx-spks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    gap: var(--wa-space-2xs) var(--wa-space-s);
  }
  .bx-spk[open] {
    grid-column: 1 / -1;
    padding-block-end: var(--wa-space-s);
  }
  .bx-spk > summary {
    display: flex;
    gap: var(--wa-space-s);
    align-items: center;
    min-height: 2.25rem;
    padding: var(--wa-space-2xs) var(--wa-space-s);
    font-size: var(--wa-font-size-s);
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    cursor: pointer;
  }
  .bx-spk > summary .bx-en {
    margin-inline-start: auto;
  }
  .bx-spk[open] > summary {
    margin-block-end: var(--wa-space-2xs);
    font-weight: var(--wa-font-weight-semibold);
  }
  .bx-entry {
    display: flex;
    box-sizing: border-box;
    gap: var(--wa-space-s);
    align-items: center;
    text-decoration: none;
    justify-content: space-between;
    width: 100%;
    height: auto;
    min-height: 2.25rem;
    margin: 0;
    padding: var(--wa-space-2xs) var(--wa-space-s);
    color: var(--wa-color-text-link);
    font: inherit;
    font-size: var(--wa-font-size-s);
    text-align: start;
    background: none;
    border: 1px solid var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: none;
    cursor: pointer;
  }
  .bx-entry:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .bx-el {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .bx-en {
    flex: none;
    color: var(--wa-color-text-quiet);
    font-variant-numeric: tabular-nums;
  }
  .bx-smaller {
    margin-block-start: var(--wa-space-s);
  }
  .bx-smaller summary {
    cursor: pointer;
    font-size: var(--wa-font-size-s);
  }
  .bx-pager {
    display: flex;
    gap: var(--wa-space-s);
    align-items: center;
    margin-block-end: var(--wa-space-s);
  }
  .bx-pager .bx-btn:disabled {
    opacity: 0.4;
    cursor: default;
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
  .bx-pick {
    min-width: 0;
    max-width: 100%;
  }
  .bx-pick select {
    min-width: 0;
    max-width: 16rem;
    text-overflow: ellipsis;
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
  /* Series order: a series collapsed under its heading (title, count, speaker; queue, only it, its page). */
  .bx-fold.bx-sec {
    grid-template-columns: 1fr auto auto auto;
    border-block-end: 1px solid var(--wa-color-surface-border);
  }
  .bx-sec-only {
    font-size: var(--wa-font-size-s);
    white-space: nowrap;
  }
  .bx-sec .bx-fold-title {
    font-weight: var(--wa-font-weight-semibold);
  }
  /* A folded set of parts: a row of the same height that opens to show them, indented. */
  .bx-fold {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: var(--wa-space-s);
    height: 100%;
    padding: var(--wa-space-xs) var(--wa-space-s);
    border-radius: var(--wa-border-radius-m);
  }
  .bx-fold:hover {
    background: color-mix(in oklab, var(--wa-color-brand-fill-quiet) 60%, transparent);
  }
  .bx-fold button {
    margin: 0;
    color: var(--wa-color-text-normal);
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  .bx-fold-btn {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--wa-space-s);
    min-width: 0;
    padding: 0;
    text-align: start;
    cursor: pointer;
  }
  .bx-fold-chev {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: var(--wa-color-brand-on-quiet);
    background: var(--wa-color-brand-fill-quiet);
    border-radius: var(--wa-border-radius-pill);
    transition: transform 0.15s;
  }
  .bx-fold:not(.open) .bx-fold-chev {
    transform: rotate(-90deg);
  }
  :global([dir='rtl']) .bx-fold:not(.open) .bx-fold-chev {
    transform: rotate(90deg);
  }
  .bx-fold-main {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .bx-fold-title {
    font-weight: var(--wa-font-weight-semibold);
    text-align: match-parent;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bx-fold-meta {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .bx-fold-q {
    color: var(--wa-color-text-normal);
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border-radius: var(--wa-border-radius-pill);
  }
  .bx-fold-q:hover {
    background: var(--wa-color-neutral-fill-quiet);
  }
  .bx-nest {
    height: 100%;
    margin-inline-start: 1.5rem;
    border-inline-start: 2px solid var(--wa-color-brand-fill-quiet);
  }
  @media (prefers-reduced-motion: reduce) {
    .bx-fold-chev {
      transition: none;
    }
  }
  .bx-gh .bx-link {
    text-align: match-parent;
    overflow: hidden;
    font-size: inherit;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  /* Narrow or short screens: the rail is a drawer (the same screens get the floating button). */
  @media (max-width: 52rem), (max-height: 40rem) {
    .bx-filters {
      display: inline-flex;
    }
    .bx-dock:not([data-dock='off']) .bx-filters {
      order: 0;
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
  @media (max-width: 40rem) {
    .bx-dock:not([data-dock='off']) .bx-q {
      flex: 1;
    }
    .bx-dock:not([data-dock='off']) .bx-chips,
    .bx-dock:not([data-dock='off']) .bx-count {
      display: none;
    }
    .bx-dock:not([data-dock='off']) .bx-q,
    .bx-dock:not([data-dock='off']) .bx-btn {
      min-height: 2.75rem;
    }
    .bx-up {
      min-width: 2.75rem;
    }
    .bx-entry,
    .bx-pager .bx-btn,
    .bx-spk > summary {
      min-height: 2.75rem;
    }
    .bx-gh .bx-link {
      line-height: 2.75rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bx-dock[data-anim][data-dock='in'],
    .bx-dock[data-anim][data-dock='out'] {
      transition: none;
    }
  }
</style>
